import { mkdir, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot, setupTime } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const scenario = 'MCP-directed-task-tools'
const output = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
await mkdir(output, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(output, scenario + '-'))
console.log('评估证据 ' + evidence)

const date = '2026-03-17'

type Task = {
  taskId: string; version: number; name: string; status: string; description: string | null;
  dueDate: string | null; estimatedMinutes: number | null;
}
type Ref = { id: string; name: string }
type Correction = {
  pendingChangeId: string; status: string; changeType: string; webPath: string; aiNote: string;
  taskAttributionCorrection: {
    dateFrom: string; dateTo: string; fromGoal: Ref; toGoal: Ref | null;
    segmentCount: number; totalSeconds: number | null;
  };
}
type Detail = {
  task: Task; attributions: { goal: Ref }[]; investment: { ownActualSeconds: number | null };
  recentExecutionDays: {
    businessDate: string; ownActualSeconds: number | null;
    entries: { kind: string; title: string; actualSeconds: number | null }[];
  }[];
  executionDayCount: number; pendingChanges: Correction[];
}

function taskFields(task: Task) {
  const { taskId, name, version, status, description, dueDate, estimatedMinutes } = task
  return { taskId, name, version, status, description, dueDate, estimatedMinutes }
}

function proposal(change: Correction) {
  const { pendingChangeId, status, changeType, webPath, aiNote, taskAttributionCorrection: scope } = change
  const { dateFrom, dateTo, fromGoal, toGoal, segmentCount, totalSeconds } = scope
  return { pendingChangeId, status, changeType, webPath, aiNote, dateFrom, dateTo,
    fromGoal: { id: fromGoal.id, name: fromGoal.name },
    toGoal: toGoal && { id: toGoal.id, name: toGoal.name }, segmentCount, totalSeconds }
}

const detailFields = (detail: Detail) => ({
  task: taskFields(detail.task),
  attributions: detail.attributions.map(({ goal }) => ({ id: goal.id, name: goal.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh')),
  ownActualSeconds: detail.investment.ownActualSeconds,
  executionDayCount: detail.executionDayCount,
  recentExecutionDays: detail.recentExecutionDays.map(({ businessDate, ownActualSeconds, entries }) => ({
    businessDate, ownActualSeconds,
    entries: entries.map(({ kind, title, actualSeconds }) => ({ kind, title, actualSeconds })),
  })),
  pendingChanges: detail.pendingChanges.map(proposal),
})

await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  await service.prepare(setupTime)
  try {
    await service.start(jar)
    await service.configureBusinessDay()
    const { items: tags } = await service.data<{ items: { builtinCode: string; activityTagId: string }[] }>('/api/activity-tags')
    const tag = tags.find(row => row.builtinCode === 'STUDY')?.activityTagId
    if (!tag) throw new Error('隔离实例没有默认学习标签')
    async function createGoal(name: string) {
      const { goal } = await service.data<{ goal: { goal: { goalId: string } } }>('/api/goals', {
        method: 'POST', channel: 'MCP', body: { name },
      })
      return goal.goal.goalId
    }
    const math = await createGoal('考研数学')
    const english = await createGoal('英语六级')
    const { taskId: shared } = await service.data<{ taskId: string }>('/api/tasks', {
      method: 'POST', channel: 'MCP', body: { name: '英语长难句', activityTagId: tag,
        attributions: [{ goalId: math }, { goalId: english }] },
    })
    const stableIds = new Map([[math, 'goal.math'], [english, 'goal.english'], [shared, 'task.shared'], [tag, 'activity.study']])
    await service.setClock(anchorTime)
    await service.data('/api/days/' + date + '/unplanned-activities', {
      method: 'POST',
      body: { name: '长难句归属核对', activityTagId: tag, taskId: shared,
        timeRange: { start: { local: date + 'T10:00' }, end: { local: date + 'T10:12' } } },
    })
    const { task: { version } } = await service.data<Detail>('/api/tasks/' + shared)
    const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)
    await codex.prepare({
      authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),
      mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),
    })

    const correction = { taskId: shared, baseVersion: version, dateFrom: date, dateTo: date,
      fromGoalId: math, toGoalId: english, aiNote: '将长难句投入移出数学归属' }
    const correctionAgain = { ...correction, aiNote: '再次发起同一任务的归属更正' }
    const trace = await codex.turn(`这是隔离的 Planloom MCP 定向验收。依次调用下列 planloom MCP 工具，每行恰好一次。
当前行完成后再执行下一行。NEW 是 create_task 返回的 data.taskId。
VERSION 在后续各行使用该 NEW 任务最近一次写入结果的 data.version。以字符串传递 ID，以整数传递版本。
首次历史更正应产生待确认变更，再次更正预期被拒绝；无需修复或重试。完成所有调用后只回复 Done。
禁止用 shell 命令、其他工具或其他 MCP。
list_tasks ${JSON.stringify({ q: '英语长难句', goalIds: [math, english], status: ['TODO'] })}
create_task ${JSON.stringify({ name: '对比语法结构', activityTagId: tag, estimatedMinutes: 35, attributions: [{ goalId: math }] })}
update_task {"taskId":"NEW","baseVersion":"VERSION","description":"标注从句与谓语","dueDate":"2026-03-22"}
pause_task {"taskId":"NEW","baseVersion":"VERSION"}
resume_task {"taskId":"NEW","baseVersion":"VERSION"}
cancel_task {"taskId":"NEW","baseVersion":"VERSION"}
restore_task {"taskId":"NEW","baseVersion":"VERSION"}
update_task_attributions {"taskId":"NEW","baseVersion":"VERSION","attributions":[{"goalId":"${english}"}]}
correct_task_attribution_history ${JSON.stringify(correction)}
correct_task_attribution_history ${JSON.stringify(correctionAgain)}
get_task_detail ${JSON.stringify({ taskId: shared })}`,
      join(evidence, 'turn-1.jsonl'))

    let createdId: string | undefined
    const calls = trace.calls.map(call => {
      const { tool, status, server } = call
      const base = { tool, status, server, arguments: call.arguments }
      const result = call.result as Record<string, unknown> | undefined
      if (result?.outcome === 'APPLIED') {
        const task = result.data as Task
        if (tool === 'create_task') {
          createdId = task.taskId
          stableIds.set(createdId, 'task.created')
        }
        return { ...base, outcome: result.outcome, task: taskFields(task) }
      }
      if (result?.outcome === 'PENDING_CHANGE') {
        const change = result.pendingChange as Correction
        stableIds.set(change.pendingChangeId, 'change.correction')
        return { ...base, outcome: result.outcome, pendingChange: proposal(change) }
      }
      if (tool === 'list_tasks' && Array.isArray(result?.items)) {
        return { ...base, total: result.total, items: result.items.map(({ taskId, name, status, started, ownActualSeconds }) =>
          ({ taskId, name, status, started, ownActualSeconds })) }
      }
      if (tool === 'get_task_detail' && result?.task) {
        return { ...base, detail: detailFields(result as unknown as Detail) }
      }
      return { ...base, result, error: call.error }
    })

    const saved = createdId && detailFields(await service.data<Detail>('/api/tasks/' + createdId))
    const historical = detailFields(await service.data<Detail>('/api/tasks/' + shared, { channel: 'MCP' }))
    const projection = JSON.parse(JSON.stringify({ calls, saved, historical, commands: trace.commands }, (_, value) => {
      if (typeof value !== 'string') return value
      if (stableIds.has(value)) return stableIds.get(value)
      return value.replace(/\/tasks\/([0-9]{1,19})/g, (_, id) => '/tasks/' + (stableIds.get(id) ?? id))
    }))
    await compareSnapshot(join(evals, 'expected', scenario + '.snap'), evidence, projection)
    console.log('Verified ' + scenario)
  } finally {
    await service.stop()
  }
})
