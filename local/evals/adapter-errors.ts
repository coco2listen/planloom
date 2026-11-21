import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot } from './instance.ts'
import { compareSnapshot, orderedJson } from './snapshots.ts'
import { buildWorld, copyWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js'))
const authFile = absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json'))
const output = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', join(evals, '.cache'))
const webEditTime = '2026-03-18T13:20:00Z'

type Goal = {
  goal: { version: number; description: string | null }
  pendingChanges: unknown[]
}
type GoalHistory = { items: Array<{ channel: string; occurredAt: string; operationType: string }>; nextCursor: string | null }
type Draft = { draftId: string; draftVersion: number; items: Array<{ title: string }> }
type DraftHistory = { items: Array<{ revisions: Array<{ revisionNo: number; kind: string }> }> }
type Arguments = Record<string, unknown>
type Invoke = (tool: string, args: Arguments) => Promise<unknown>
type Case = (service: IsolatedInstance, stableIds: ReadonlyMap<string, string>, invoke: Invoke) => Promise<unknown>

const cases: Record<string, Case> = {
  'invalid-argument': (service, ids, invoke) => goalFailure(service, ids, invoke, baseVersion => ({
    baseVersion: String(baseVersion),
  })),
  'extra-field': (service, ids, invoke) => goalFailure(service, ids, invoke, () => ({ unexpectedField: 'must be rejected' })),
  'invalid-token': async (service, ids, invoke) => {
    await writeFile(join(service.app, 'mcp-token'), 's4-10-invalid-token\n')
    return { environment: { mcpToken: 'INVALID' }, ...await goalFailure(service, ids, invoke, () => ({})) }
  },
  'draft-changed': draftChanged,
  'version-conflict': (service, ids, invoke) => goalFailure(service, ids, invoke, () => ({}), async (path, version) => {
    await service.data(path, { method: 'PATCH', body: { baseVersion: version, description: '网页编辑后的当前描述' } })
    await service.setClock(anchorTime)
  }),
}

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(cases)
for (const name of names) {
  if (!Object.hasOwn(cases, name)) throw new Error('未知场景 ' + name)
}
const template = process.env.PLANLOOM_EVAL_TEMPLATE
  ? absoluteSetting('PLANLOOM_EVAL_TEMPLATE')
  : (await buildWorld({
    definition: join(evals, 'seeds/full-world.yaml'), reference: join(evals, 'expected/full-world.snap'),
    cache, jar, log: join(cache, 'full-world.log'),
  })).template
await mkdir(output, { mode: 0o700, recursive: true })
const outcomes = await Promise.allSettled(names.map(name => runCase(name, cases[name])))
for (const outcome of outcomes) {
  if (outcome.status === 'rejected') {
    console.error(outcome.reason)
    process.exitCode = 1
  }
}

async function runCase(name: string, run: Case) {
  const scenario = 'MCP-error-' + name
  const evidence = await mkdtemp(join(output, scenario + '-'))
  console.log('评估证据 ' + evidence)
  await isolatedRoot(async root => {
    const service = new IsolatedInstance(root, join(evidence, 'server.log'))
    const { ids } = await copyWorld(service, template, name === 'version-conflict' ? webEditTime : anchorTime)
    const working = join(root, 'conversation')
    await mkdir(working, { mode: 0o700 })
    try {
      await service.start(jar)
      const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)
      await codex.prepare({ authFile, mcpEntry })
      const projection = await run(service, ids, async (tool, args) => {
        const turn = await codex.turn(
          `这是针对隔离 Planloom 的错误验收。请实际调用一次 planloom MCP 的 ${tool}，参数必须逐字符遵循这段 JSON 中的字段、类型和值：` +
          JSON.stringify(args) + '。测试有意包含错误。保留每个参数，不补充、不删除、不转换类型。即便失败也不修正或重试。只调用这一个工具，结束后简短回复实际错误。',
          join(evidence, 'turn-1.jsonl'),
        )
        return {
          calls: turn.calls.map(call => stableIds(call, ids)),
          shellCalls: turn.commands.length,
        }
      })
      await compareSnapshot(join(evals, 'expected', scenario + '.snap'), evidence, projection)
      console.log('Verified ' + scenario)
    } finally {
      await service.stop()
    }
  })
}

function stableIds(value: unknown, ids: ReadonlyMap<string, string>): unknown {
  return JSON.parse(JSON.stringify(value, (_, item) => typeof item === 'string' ? ids.get(item) ?? item : item))
}

async function goalFailure(service: IsolatedInstance, ids: ReadonlyMap<string, string>, invoke: Invoke,
  invalidArgs: (baseVersion: number) => Arguments, overlay?: (path: string, version: number) => Promise<void>) {
  const goalId = [...ids].find(([, name]) => name === 'goal.english')?.[0]
  if (!goalId) throw new Error('完整世界缺少 goal.english')
  const path = '/api/goals/' + goalId
  const read = () => Promise.all([
    service.data<Goal>(path), service.data<GoalHistory>(`/api/history/GOAL/${goalId}`),
  ])
  const original = await read()
  const [{ goal: { version: baseVersion } }] = original
  await overlay?.(path, baseVersion)
  const before = overlay ? await read() : original
  const [{ goal: updated }, { items: [latest] }] = before
  const trace = await invoke('update_goal', {
    goalId, baseVersion, description: 'Codex 拟写的新描述', ...invalidArgs(baseVersion),
  })
  const after = await read()
  const [{ goal, pendingChanges }, history] = after
  return {
    ...(overlay && latest ? { overlay: {
      channel: latest.channel, occurredAt: latest.occurredAt, operationType: latest.operationType,
      baseVersion, version: updated.version, description: updated.description,
    } } : {}),
    trace,
    readback: {
      version: goal.version, description: goal.description,
      historyCount: history.items.length, nextHistoryPage: history.nextCursor !== null,
      pendingCount: pendingChanges.length,
      matchesBaseline: orderedJson(before) === orderedJson(after),
    },
  }
}

async function draftChanged(service: IsolatedInstance, _ids: ReadonlyMap<string, string>, invoke: Invoke) {
  const businessDate = '2026-03-19'
  const path = '/api/days/' + businessDate
  const read = () => Promise.all([
    service.data<Draft>(path + '/draft'), service.data<DraftHistory>(path + '/draft-revisions'),
  ])
  const baseline = await read()
  const trace = await invoke('replace_draft', {
    businessDate, draftId: baseline[0].draftId, baseDraftVersion: 0,
    items: [], unscheduledTasks: [], aiSummary: '过期请求试图清空草稿',
  })
  const after = await read()
  const [draft, history] = after
  return {
    trace,
    readback: {
      version: draft.draftVersion, titles: draft.items.map(item => item.title),
      revisions: history.items[0].revisions.map(revision => [revision.revisionNo, revision.kind]),
      matchesBaseline: orderedJson(baseline) === orderedJson(after),
    },
  }
}
