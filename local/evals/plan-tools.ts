import { mkdir, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot, setupTime } from './instance.ts'
import { compareSnapshot, orderedJson } from './snapshots.ts'
import { buildWorld, copyWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
const mode = process.argv[2] ?? 'plan'
if (!['plan', 'schedule-default', 'schedule-off', 'schedule-on'].includes(mode)) throw new Error('未知场景 ' + mode)
const blank = mode === 'schedule-default'
const world = blank ? 'blank-world' : 'full-world'
const name = 'MCP-directed-' + mode
const outputRoot = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(outputRoot, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(outputRoot, name + '-'))
console.log('评估证据 ' + evidence)

await isolatedRoot(async root => {
  const instance = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  const overrideTemplate = process.env.PLANLOOM_EVAL_TEMPLATE
  if (overrideTemplate) {
    await copyWorld(instance, absoluteSetting('PLANLOOM_EVAL_TEMPLATE'))
  } else if (blank) {
    await instance.prepare(setupTime)
  } else {
    const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', resolve(evals, '.cache'))
    const { template } = await buildWorld({
      definition: resolve(evals, 'seeds', world + '.yaml'),
      reference: resolve(evals, 'expected', world + '.snap'),
      cache,
      jar,
      log: join(cache, world + '.log'),
    })
    await copyWorld(instance, template)
  }
  try {
    await instance.start(jar)
    if (blank && !overrideTemplate) {
      await instance.configureBusinessDay()
      await instance.setClock(anchorTime)
    }
    const codex = new CodexSession(instance, working, process.env.PLANLOOM_EVAL_CODEX)
    await codex.prepare({
      mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),
      authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),
    })
    const projection = mode === 'plan' ? await runPlan(instance, codex) : await runSchedule(instance, codex)
    await compareSnapshot(join(evals, 'expected', name + '.snap'), evidence, projection)
    console.log('Verified ' + name)
  } finally {
    await instance.stop()
  }
})

type FormalItem = { planItemId: string; execution: { version: number; disposition?: { kind: string } } }
type Activity = { unplannedActivityId: string; version: number; disposition?: { kind: string } }
type Draft = { draftId: string; draftVersion: number; items: unknown[] }

async function runPlan(instance: IsolatedInstance, codex: CodexSession) {
  const date = '2026-03-19'
  const todayPath = '/api/days/2026-03-18'
  const priorPath = '/api/days/2026-03-17'
  const draftPath = '/api/days/' + date + '/draft'
  const first = await instance.data<{ items: FormalItem[] }>(todayPath)
  const { planItemId, execution } = first.items[0]
  const prior = await instance.data<{ unplannedActivities: Activity[] }>(priorPath)
  const { unplannedActivityId, version } = prior.unplannedActivities[0]
  const draft = await instance.data<Draft>(draftPath)
  const commands = [
    ['get_business_day_settings', {}],
    ['get_day_plan', { businessDate: '2026-03-18' }],
    ['get_draft', { businessDate: date }],
    ['list_draft_revisions', { businessDate: date }],
    ['list_activity_tags', { category: 'TASK' }],
    ['replace_draft', {
      businessDate: date, draftId: draft.draftId, baseDraftVersion: draft.draftVersion,
      items: [], unscheduledTasks: [], aiSummary: '按验收指令保留空草稿',
    }],
    ['update_plan_item_disposition', {
      planItemId, baseVersion: execution.version, disposition: { kind: 'CONTINUE' },
    }],
    ['update_unplanned_activity_disposition', {
      unplannedActivityId, baseVersion: version, disposition: { kind: 'CONTINUE' },
    }],
  ]
  const turn = await codex.turn('这是定向工具验收。按下列顺序对每对 [工具名, 参数] 准确调用一次 planloom MCP，包含三个已授权的写入。请勿额外读写或重试：' +
    JSON.stringify(commands) + '。结束后只回复各工具是否成功。', join(evidence, 'turn-1.jsonl'))
  const normalizeId = (value: unknown) => JSON.parse(JSON.stringify(value ?? null, (_, entry) =>
    entry === planItemId ? 'today.plan-item' : entry === unplannedActivityId ? 'previous.activity' :
      entry === draft.draftId ? 'tomorrow.draft' : entry))
  const readback = await instance.data<Draft>(draftPath)
  const today = await instance.data<{ items: FormalItem[] }>(todayPath)
  const previous = await instance.data<{ unplannedActivities: Activity[] }>(priorPath)
  return {
    trace: turn.calls.map(call => {
      const response = call.result as { outcome?: string; code?: string } | undefined
      return [call.tool, call.status,
        ...(response?.outcome || response?.code ? [normalizeId(call.arguments), response.outcome ?? response.code] : []),
      ]
    }),
    fact: {
      items: readback.items.length, version: readback.draftVersion, sameDraft: readback.draftId === draft.draftId,
      planDisposition: today.items[0].execution.disposition?.kind,
      activityDisposition: previous.unplannedActivities[0].disposition?.kind,
    },
  }
}

async function runSchedule(instance: IsolatedInstance, codex: CodexSession) {
  if (!blank) {
    await instance.data('/api/schedule/settings', {
      method: 'PATCH', body: { baseVersion: 0, focusMinutes: 35, restMinutes: 15, researchAdviceEnabled: mode === 'schedule-on' },
    })
  }
  const args = { from: '2026-03-19', to: '2026-03-20' }
  const turn = await codex.turn('请只调用一次 planloom MCP 的 get_effective_schedule，用这些参数：' +
    JSON.stringify(args) + '。只汇报专注、休息、研究建议开关以及每日来源和预算。', join(evidence, 'turn-1.jsonl'))
  type Schedule = {
    focusMinutes: number; restMinutes: number; researchAdviceEnabled: boolean;
    days: Array<{ businessDate: string; configured: boolean; startAt: string; endAt: string; source: string;
      slots: Array<{ allocatable: boolean; fixedOccupied: boolean }>; budget: { allocatableMinutes: number | null } }>;
  }
  const direct = await instance.data<Schedule>('/api/schedule/effective?' + new URLSearchParams(args))
  return turn.calls.map(call => {
    const result = call.result as Schedule
    return {
      tool: call.tool, status: call.status, args: call.arguments,
      matchesReadback: orderedJson(result) === orderedJson(direct),
      result: {
        focusMinutes: result.focusMinutes, restMinutes: result.restMinutes, researchAdviceEnabled: result.researchAdviceEnabled,
        days: result.days?.map(day => ({
          date: day.businessDate, start: day.startAt, end: day.endAt, configured: day.configured, source: day.source,
          allocatableMinutes: day.budget.allocatableMinutes,
          slots: day.slots.map(({ allocatable, fixedOccupied }) => ({ allocatable, fixedOccupied })),
        })),
      },
    }
  })
}
