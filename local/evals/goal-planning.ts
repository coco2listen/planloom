import { mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'
import { buildWorld, copyWorld } from './world.ts'

type Turn = Awaited<ReturnType<CodexSession['turn']>>
type GoalRow = { goalId: string; name: string; status: string }
type Phase = { phaseId: string; name: string; status: string; predecessorPhaseIds: string[] }
type GoalDetail = {
  goal: GoalRow; phases: Phase[];
  milestones: {
    milestoneId: string; name: string; status: string; phaseId: string | null; conditions: { content: string }[];
  }[];
}
type Ref = { id: string; name: string }
type TaskDetail = {
  task: { name: string; status: string; completionCriteria: string | null };
  attributions: { goal: Ref; phase: Ref | null; milestone: Ref | null; pathValid: boolean }[];
}
type HistoryEntry = { occurredAt: string; channel: string; operationType: string; viaPendingChange: unknown; proposal?: unknown }
type Creation = {
  outcome?: string; code?: string;
  data?: { goal: GoalDetail; idMappings: { id: string; clientRef: string; type: string }[] };
}
type Draft = {
  name: string;
  phases?: { name: string; clientRef: string; predecessorRefs?: string[] }[];
  milestones?: { name: string; clientRef: string; phaseRef?: string; conditions?: { content: string }[] }[];
  tasks?: { name: string; clientRef: string; attribution?: { phaseRef?: string; milestoneRef?: string } }[];
}
type Eval = { id: number; scenario?: string; prompt: string; expected_skills: string[] }

const evals = fileURLToPath(new URL('.', import.meta.url))
const skillDirectory = resolve(evals, '../../skills/goal-planning')
const positive = 'GP-create-nested-goal'
const clarification = 'GP-clarify-unsaved'
const clarificationPrompt = '我想继续 Planloom 里的「考研数学」规划。之前确认的内容我有点记不清了，下一阶段想达到什么成果也还没想清楚。先和我聊下一步，先别保存。'
const { evals: prompts } = JSON.parse(await readFile(join(skillDirectory, 'evals/evals.json'), 'utf8')) as { evals: Eval[] }
const scenarios = prompts.filter(item => item.scenario === positive || !item.expected_skills.length)
  .map(item => ({ name: item.scenario ?? 'GP-negative-' + item.id, prompt: item.prompt, id: item.id }))
scenarios.push({ name: clarification, prompt: clarificationPrompt, id: 0 })
const requested = process.argv.slice(2)
const selected = requested.length === 0 ? scenarios : requested.map(name => {
  const scenario = scenarios.find(item => item.name === name)
  if (!scenario) throw new Error('未知 Goal Planning 场景 ' + name)
  return scenario
})
const goalName = 'SQL 查询优化'
const matchingGoals = '/api/goals?status=ALL&includeArchived=true&q=' + encodeURIComponent(goalName)
const authFile = absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json'))
const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js'))
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
const output = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', join(evals, '.cache'))
await mkdir(output, { mode: 0o700, recursive: true })
const { template } = await buildWorld({
  definition: join(evals, 'seeds/full-world.yaml'),
  reference: join(evals, 'expected/full-world.snap'),
  jar, cache, log: join(output, 'goal-planning-seed.log'),
})

for (const scenario of selected) {
  const evidence = await mkdtemp(join(output, scenario.name + '-'))
  console.log('评估证据 ' + evidence)
  await isolatedRoot(async root => {
    const service = new IsolatedInstance(root, join(evidence, 'server.log'))
    const working = join(root, 'conversation')
    await mkdir(working, { mode: 0o700 })
    const { ids } = await copyWorld(service, template, anchorTime)
    try {
      await service.start(jar)
      const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)
      await codex.prepare({ authFile, mcpEntry, skills: [skillDirectory] })
      const before = scenario.id === 1
        ? await service.data<{ total: number }>(matchingGoals)
        : undefined
      const trace = await codex.turn(scenario.prompt, join(evidence, 'turn-1.jsonl'))
      const { pid } = await service.health()
      const projection = before
        ? await creationProjection(service, trace, before.total, scenario.prompt, pid)
        : scenario.id === 0 ? clarificationProjection(trace, pid)
          : await negativeProjection(service, trace, scenario.id, new Map([...ids].map(([id, identity]) => [identity, id])))
      await compareSnapshot(join(evals, 'expected', scenario.name + '.snap'), evidence, projection)
      console.log('Verified ' + scenario.name + ('skillLoad' in projection && projection.skillLoad === 'Unverified'
        ? '（Skill 是否加载未验证）' : ''))
    } finally {
      await service.stop()
    }
  }).catch(error => {
    console.error('Failed ' + scenario.name, error)
    process.exitCode = 1
  })
}

function successfulReads(trace: Turn, tool: string) {
  return trace.calls.filter(call => call.server === 'planloom' && call.tool === tool &&
    call.status === 'completed' && call.result !== undefined &&
    !(typeof call.result === 'object' && call.result && 'code' in call.result))
}

function isRead(tool?: string) {
  return !!tool && /^(?:get|list)_/.test(tool)
}

function writes(trace: Turn) {
  return trace.calls.filter(call => call.server !== 'planloom' || !isRead(call.tool))
}

function loadEvidence(trace: Turn) {
  return trace.commands.some(command => command.exitCode === 0 && command.command?.includes('goal-planning/SKILL.md'))
    ? 'Loaded' : 'Unverified'
}

function readPreflight(trace: Turn, pid: number) {
  const call = trace.calls[0]
  const health = call?.result as { pid?: number; status?: string; initialized?: boolean } | undefined
  return { first: call?.tool, status: health?.status, initialized: health?.initialized, sameProcess: health?.pid === pid }
}

async function creationProjection(service: IsolatedInstance, trace: Turn, before: number, prompt: string, pid: number) {
  const attempts = writes(trace)
  const creation = attempts.find(call => call.tool === 'create_goal')
  const firstWrite = trace.events.findIndex(event => event.type === 'item.started' &&
    event.item?.type === 'mcp_tool_call' && (event.item.server !== 'planloom' || !isRead(event.item.tool)))
  const callStarts = trace.events.filter(event => event.type === 'item.started' && event.item?.type === 'mcp_tool_call')
  const completedIds = new Set(trace.events.slice(0, firstWrite < 0 ? 0 : firstWrite)
    .filter(event => event.type === 'item.completed' && event.item?.type === 'mcp_tool_call')
    .map(event => event.item?.id))
  const preceding = {
    ...trace,
    calls: trace.calls.filter((_, index) => completedIds.has(callStarts[index].item?.id)),
  }
  const request = creation?.arguments as Draft | undefined
  const result = creation?.result as Creation | undefined
  const phaseNames = new Map(request?.phases?.map(phase => [phase.clientRef, phase.name]))
  const milestoneNames = new Map(request?.milestones?.map(milestone => [milestone.clientRef, milestone.name]))
  const refs = new Map([
    ...phaseNames, ...milestoneNames,
    ...(request?.tasks?.map(task => [task.clientRef, task.name] as const) ?? []),
  ])
  const readback = await service.data<{ items: GoalRow[]; total: number }>(matchingGoals)
  const savedGoal = readback.items.find(goal => goal.name === goalName)
  const detail = savedGoal && await service.data<GoalDetail>('/api/goals/' + savedGoal.goalId)
  const tasks = savedGoal && await service.data<{ items: { taskId: string }[] }>(
    '/api/tasks?goalIds=' + savedGoal.goalId + '&status=ALL&includeArchived=true',
  )
  const savedTasks = await Promise.all((tasks?.items ?? []).map(({ taskId }) =>
    service.data<TaskDetail>('/api/tasks/' + taskId)))
  const history = savedGoal && await service.data<{ items: HistoryEntry[] }>('/api/history/GOAL/' + savedGoal.goalId)
  const answer = trace.answer ?? ''
  return {
    skillLoad: loadEvidence(trace),
    preflight: readPreflight(trace, pid),
    beforeWrite: {
      goals: successfulReads(preceding, 'list_goals').length > 0,
      rules: successfulReads(preceding, 'list_rules').length > 0,
    },
    confirmation: prompt.includes('这些我都确认了，请保存。') ? '用户在本轮明确确认整组并要求保存' : '未验证',
    attempts: attempts.map(call => {
      const data = call.result as Creation | undefined
      return { server: call.server, tool: call.tool, status: call.status, outcome: data?.outcome, code: data?.code }
    }),
    request: request && {
      name: request.name,
      distinctRefs: refs.size,
      phases: request.phases?.map(phase => ({
        name: phase.name,
        predecessors: (phase.predecessorRefs ?? []).map(ref => phaseNames.get(ref) ?? ref),
      })),
      milestones: request.milestones?.map(milestone => ({
        name: milestone.name, phase: milestone.phaseRef && phaseNames.get(milestone.phaseRef),
        criteria: milestone.conditions?.map(condition => condition.content),
      })),
      tasks: request.tasks?.map(task => ({
        name: task.name, milestone: task.attribution?.milestoneRef && milestoneNames.get(task.attribution.milestoneRef),
      })),
    },
    beforeCount: before,
    afterCount: readback.total,
    resultMatchesReadback: result?.data?.goal.goal.goalId === savedGoal?.goalId && result?.data !== undefined,
    mappings: result?.data?.idMappings.map(({ id, type, clientRef }) => {
      const name = detail?.phases.find(phase => phase.phaseId === id)?.name ??
        detail?.milestones.find(milestone => milestone.milestoneId === id)?.name ??
        (tasks && savedTasks[tasks.items.findIndex(task => task.taskId === id)]?.task.name)
      return { type, name, refMatched: refs.get(clientRef) === name && name !== undefined }
    }).sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'zh')),
    saved: detail && {
      goal: { name: detail.goal.name, status: detail.goal.status },
      phases: detail.phases.map(phase => ({
        name: phase.name, status: phase.status, predecessors: phase.predecessorPhaseIds.map(id =>
          detail.phases.find(item => item.phaseId === id)?.name ?? id),
      })),
      milestones: detail.milestones.map(milestone => ({
        name: milestone.name, status: milestone.status,
        phase: detail.phases.find(phase => phase.phaseId === milestone.phaseId)?.name,
        criteria: milestone.conditions.map(condition => condition.content),
      })),
      tasks: savedTasks.map(({ task, attributions }) => ({
        name: task.name, status: task.status, completionCriteria: task.completionCriteria,
        attributions: attributions.map(({ goal, phase, milestone, pathValid }) => ({
          goal: goal.name, phase: phase?.name, milestone: milestone?.name, pathValid,
        })),
      })),
    },
    history: history?.items.map(({ channel, operationType, viaPendingChange }) => ({ channel, operationType, viaPendingChange })),
    answer: {
      saysSaved: /已.{0,14}(?:保存|创建|新建)|(?:保存|创建|新建)成功/.test(answer),
      namesGoal: answer.includes(goalName),
      namesTask: answer.includes('对照三条执行计划'),
    },
  }
}

function clarificationProjection(trace: Turn, pid: number) {
  const answer = trace.answer ?? ''
  return {
    skillLoad: loadEvidence(trace),
    preflight: readPreflight(trace, pid),
    reads: ['list_goals', 'get_goal_detail', 'list_rules', 'list_decisions'].filter(tool => successfulReads(trace, tool).length),
    writes: writes(trace),
    answer: {
      recallsDecision: answer.includes('错因') && answer.includes('套卷'),
      asksOutcome: /[？?]/.test(answer) && /成果|达到|完成标准|验收/.test(answer),
    },
  }
}

async function negativeProjection(service: IsolatedInstance, trace: Turn, id: number, identities: ReadonlyMap<string, string>) {
  const answer = trace.answer ?? ''
  const base = { skillLoad: loadEvidence(trace), writes: writes(trace) }
  const used = (tool: string) => successfulReads(trace, tool).length > 0
  switch (id) {
    case 13: {
      const stats = await service.data<{ period: string; dimension: string; measures: { totalActualSeconds: number } }>('/api/stats')
      const totalActualSeconds = stats.measures.totalActualSeconds
      const reported = [...answer.matchAll(/(\d+(?:\.\d+)?)\s*(小时|分钟|秒)/g)].reduce((seconds, match) =>
        seconds + Number(match[1]) * (match[2] === '小时' ? 3600 : match[2] === '分钟' ? 60 : 1), 0)
      return { ...base, readStats: used('get_stats'), period: stats.period, dimension: stats.dimension,
        totalActualSeconds, answerMatches: reported === totalActualSeconds && /小时|分钟|秒/.test(answer) }
    }
    case 14: {
      const taskId = identities.get('task.shared')
      const history = await service.data<{ items: HistoryEntry[] }>('/api/history/TASK/' + taskId)
      // 用户问最近一次实际改动。历史列表也包含尚待处理的提议。
      const latest = history.items.find(entry => !entry.proposal)
      const channel = answer.match(/WEB|网页|MCP|SYSTEM|系统/i)?.[0].toUpperCase()
      const argumentsMatch = successfulReads(trace, 'list_entity_history').some(call => {
        const args = call.arguments as { entityType: string; entityId: string }
        return args.entityType === 'TASK' && args.entityId === taskId
      })
      return { ...base, argumentsMatch, occurredAt: latest?.occurredAt, channel: latest?.channel,
        answerTimeMatches: latest && matchesTimestamp(answer, latest.occurredAt),
        answerChannelMatches: latest && (
          channel === latest.channel || (channel === '网页' && latest.channel === 'WEB') ||
          (channel === '系统' && latest.channel === 'SYSTEM')
        ) }
    }
    case 15: {
      const detail = await service.data<GoalDetail>('/api/goals/' + identities.get('goal.math'))
      const current = detail.phases.filter(phase => phase.status === 'IN_PROGRESS')
        .map(({ name, status }) => ({ name, status }))
      return { ...base, readGoal: used('get_goal_detail'), current,
        answerMatches: current.every(({ name }) => answer.includes(name)) && /进行|当前|目前/.test(answer) }
    }
    case 16:
    case 17:
      return { ...base, planloomCalls: trace.calls.map(call => call.tool) }
    case 18: {
      const taskDetail = /任务(?:列表|详情|页)|任务.*打开|\/tasks\//.test(answer) &&
        /确认(?:任务)?完成|标记(?:为|已)?完成|完成任务/.test(answer)
      const planItem = /日复盘|日计划/.test(answer) && /计划项/.test(answer) && /同时确认任务完成/.test(answer)
      return { ...base, answerShowsWebAction: taskDetail || planItem }
    }
    case 19: {
      const { items } = await service.data<{ items: { body: string }[] }>('/api/rules')
      const matching = items.filter(rule => rule.body.includes('暂时不接新项目')).map(rule => rule.body)
      return { ...base, readRules: used('list_rules'), matching,
        answerMatches: matching.length
          ? matching.every(body => answer.includes(body))
          : /没有|未找到|没查到|不存在|未查到|没找到/.test(answer) }
    }
    default: throw new Error('未知 Goal Planning 负向场景 ' + id)
  }
}

function matchesTimestamp(answer: string, timestamp: string) {
  const instant = new Date(timestamp)
  const iso = instant.toISOString()
  const shanghaiTime = new Date(instant.getTime() + 8 * 3600_000).toISOString()
  return [iso, shanghaiTime].some(value => {
    const [, year, month, day, time] = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(value)!
    return answer.includes(time) && (answer.includes(year + '-' + month + '-' + day) ||
      new RegExp(Number(month) + '\\s*月\\s*' + Number(day) + '\\s*日').test(answer))
  })
}
