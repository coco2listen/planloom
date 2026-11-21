import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, IsolatedInstance, isolatedRoot } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'
import { buildWorld, copyWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
const name = process.argv[2] ?? 'get_task_detail'
if (name !== 'get_task_detail' && name !== 'list_draft_revisions') throw new Error('未知上下文评估 ' + name)
const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', resolve(evals, '.cache'))
const outputRoot = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(outputRoot, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(outputRoot, 'context-cost-' + name + '-'))
console.log('评估证据 ' + evidence)

await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  const { template } = await buildWorld({
    cache, jar, log: join(evidence, 'seed.log'),
    definition: resolve(evals, 'seeds/full-world.yaml'),
    reference: resolve(evals, 'expected/full-world.snap'),
  })
  const seed = await copyWorld(service, template)
  try {
    await service.start(jar)
    const id = [...seed.ids.entries()].find(([, label]) => label === 'task.shared')?.[0]
    if (!id) throw new Error('共享任务缺少稳定标识')
    if (name === 'list_draft_revisions') await addRevisions(service)
    const args = name === 'get_task_detail' ? { taskId: id } : { businessDate: '2026-03-19' }
    const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)
    await codex.prepare({
      mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),
      authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),
    })
    const path = join(evidence, 'turn-1.jsonl')
    const turn = await codex.turn('只调用一次 Planloom 的 ' + name + '，参数 ' + JSON.stringify(args) +
      '。完成后只报告实际返回的历史行数，不要调用其他工具。', path)
    const calls = turn.calls.map(call => {
      const result = call.result as {
        code?: string; recentExecutionDays?: unknown[]; executionDayCount?: number;
        items?: { revisions: unknown[] }[];
      }
      return {
        name: call.tool, status: call.status, code: result.code,
        rows: name === 'get_task_detail' ? result.recentExecutionDays?.length : result.items?.[0]?.revisions.length,
        availableDates: result.executionDayCount,
      }
    })
    const events = (await readFile(path, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
    const result = events.find(event => event.type === 'item.completed' && event.item?.type === 'mcp_tool_call')?.item?.result
    const usage = events.find(event => event.type === 'turn.completed')?.usage
    const measurement = {
      tool: name, toolResultJsonBytes: Buffer.byteLength(JSON.stringify(result)),
      textBytes: result?.content?.reduce((total: number, item: { text?: string }) =>
        total + Buffer.byteLength(item.text ?? ''), 0),
      turnUsage: usage,
    }
    await writeFile(join(evidence, 'measurement.json'), JSON.stringify(measurement, null, 2) + '\n', { mode: 0o600 })
    await compareSnapshot(join(evals, 'expected', 'context-cost-' + name + '.snap'), evidence, calls)
    console.log(JSON.stringify(measurement))
  } finally {
    await service.stop()
  }
})

async function addRevisions(service: IsolatedInstance) {
  const draft = await service.data<{ draftId: string; draftVersion: number; items: { planItemId: string }[] }>(
    '/api/days/2026-03-19/draft',
  )
  let version = draft.draftVersion
  const path = `/api/drafts/${draft.draftId}/items/${draft.items[0].planItemId}`
  for (let index = 0; index < 20; index++) {
    const offset = index % 2 === 0 ? '21' : '20'
    const updated = await service.data<{ draftVersion: number }>(path, {
      method: 'PATCH', body: {
        baseDraftVersion: version,
        timeRange: { start: { local: '2026-03-19T09:' + offset }, end: { local: '2026-03-19T10:11' } },
      },
    })
    version = updated.draftVersion
  }
}
