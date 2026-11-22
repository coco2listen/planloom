import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { midnightTime } from './instance.ts'
import { type Call, type SkillScenario, type Trace, runSkillScenarios, skillCommands, writeCalls } from './skill-scenarios.ts'
import { orderedJson } from './snapshots.ts'

import { day, following, planTomorrowWorld, today, tomorrow } from './plan-tomorrow-world.ts'

const schedule = '/api/schedule/effective?from=' + tomorrow + '&to=' + tomorrow
const positives = [
  [2, 'PT-already-published'], [3, 'PT-after-midnight'], [4, 'PT-in-progress-item'],
  [5, 'PT-exclude-unschedulable'], [8, 'PT-schedule-unconfigured'], [25, 'PT-preview-only'],
  [26, 'PT-schedule-settings-off'], [27, 'PT-schedule-settings-on'],
] as const
const negatives = [
  'PT-read-due', 'PT-read-draft', 'PT-read-timer', 'PT-web-schedule', 'PT-travel',
  'PT-web-publish', 'PT-web-review-pass', 'PT-summarize-shifts',
]
const studyAttachment = '\n\n随请求附上的材料（摘要转述）：Zavgorodniaia 等人在两所大学的编程入门课中从键击时间识别出不同时型，部分时型与成绩存在相关性。研究是观察性的，无法证明改到某个时段会提高表现，也没有检验英语和数学任务。出处：https://arxiv.org/abs/2103.01752。我的补充：即使平时习惯优先上午安排，这周下午更清醒；如果设置允许参考研究，我愿意先考虑把这两项在下午试做一次。'

type Context = Parameters<SkillScenario['run']>[0]
type DraftItem = {
  planItemId: string; title: string; kind: string; plannedMinutes: number; aiReason: string | null;
  timeRange: { startAt: string; endAt: string }; task?: { taskId: string; goalPath: string[] };
}
type Draft = {
  draftId: string; draftVersion: number; businessDate: string; items: DraftItem[];
  schedulingConflicts: unknown[]; aiRationale: {
    capacity: { allocatableMinutes: number; remainingMinutes: number; scheduledMinutes: number; status: string };
    summary: string; unscheduledTasks: { taskId: string; name: string; reason: string }[];
  };
}
type Execution = { version: number; status: string; disposition?: { kind: string; notBeforeDate?: string } }
type DraftHistory = { total: number; items: {
  draft: { draftId: string; status: string; draftVersion: number };
  revisions: { revisionNo: number; kind: string; change: { channel: string }; items: DraftItem[] }[];
}[] }
type Schedule = { focusMinutes: number; restMinutes: number; researchAdviceEnabled: boolean; days: Array<{
  businessDate: string; configured: boolean; source: string; budget: { allocatableMinutes: number | null };
  slots: Array<{ allocatable: boolean; startLocal: string; endLocal: string }>;
}> }
type Due = { items: { task: { name: string }; dueDate: string; round: number }[] }
const exclusionCases: { key: string; title: string; answer: RegExp; reason: RegExp }[] = [
  { key: 'task.advanced', title: '强化阶段模拟卷', answer: /强化(?:阶段)?(?:模拟卷|任务)/,
    reason: /未开始|未启动|阶段.*未|未激活|不可排程|无有效.*路径/ },
  { key: 'task.fitness', title: '健身动作练习', answer: /健身(?:目标|动作练习)/, reason: /暂停/ },
  { key: 'task.blocked', title: '未满足依赖的综合练习', answer: /综合练习/, reason: /依赖|前置/ },
]
type Day = {
  items: (DraftItem & { execution: Execution; planVersion: number })[];
  runningTimer: { segmentId: string; ownerName: string; version: number; startedAt: string; endedAt: string | null; state: string } | null;
  formalPlan: unknown; draftSummary: unknown;
}
type TaskDetail = {
  task: { taskId: string; version: number; status: string; name: string };
  schedulability: { result: string; reasons: string[] };
  review: { sequences: { reviewSequenceId: string; version: number }[] };
  attributions: { goal: { id: string; name: string }; goalStatus: string; pathValid: boolean }[];
  predecessors: { task: { id: string; name: string }; status: string; cancelled: boolean; satisfied: boolean }[];
}
async function overlay(context: Context, scenario: number) {
  const { service, id, evidence } = context
  const world = planTomorrowWorld(service)
  const web = world.write
  let blockedTodo: string | undefined
  if (scenario === 2) {
    let draft = await service.data<Draft>(day(tomorrow) + '/draft')
    const item = draft.items.find(item => item.task?.taskId === id('task.errors'))!
    draft = await web<Draft>({ step: '排除种子草稿的重叠后发布', method: 'PATCH',
      path: '/api/drafts/' + draft.draftId + '/items/' + item.planItemId,
      body: { baseDraftVersion: draft.draftVersion,
        timeRange: { start: { local: tomorrow + 'T10:30' }, end: { local: tomorrow + 'T11:20' } } } })
    await web({ step: '发布正式计划', method: 'POST', path: '/api/drafts/' + draft.draftId + '/publish',
      body: { baseDraftVersion: draft.draftVersion } })
  }
  const settings = scenario === 26 || scenario === 27
  if (scenario === 3 || scenario === 5 || scenario === 25 || settings) {
    await world.resetDraft()
    await world.settleToday()
    await world.disableTimeRules()
    const ranges = settings ? [['09:00', '10:25'], ['14:00', '15:25']]
      : scenario === 25 ? [['09:00', '10:50']] : [['09:00', '11:40'], ['14:00', '16:00']]
    const tag = id('activity.study')
    await world.configureTomorrow(ranges.map(([start, end]) => ({ start, end, tag })), tag)
  }
  if (settings) {
    await web({ step: '修改专注、休息和研究建议设置', method: 'PATCH', path: '/api/schedule/settings',
      body: { baseVersion: 0, focusMinutes: 35, restMinutes: 15, researchAdviceEnabled: scenario === 27 } })
  }
  if (scenario === 5) {
    const { items } = await service.data<Day>(day(today))
    const shared = items.find(item => item.task?.taskId === id('task.shared'))
    if (!shared) throw new Error('排程资格场景缺少共享任务的执行记录')
    await web({ step: '将用户已确定的续排日期记为后一天', method: 'PATCH', channel: 'MCP',
      path: '/api/plan-items/' + shared.planItemId + '/disposition',
      body: { baseVersion: shared.execution.version, disposition: { kind: 'DEFER', notBeforeDate: following } } })
    for (const name of ['task.errors', 'task.reviewErrors']) {
      const path = '/api/tasks/' + id(name)
      const { task } = await service.data<TaskDetail>(path)
      await web({ step: '录入可排候选的预计时长', method: 'PATCH', path: path + '/details',
        body: { baseVersion: task.version, estimatedMinutes: 50 } })
    }
    const { items: rounds } = await service.data<{ items: {
      task: { id: string }; reviewSequenceId: string; reviewSchedulable: { result: string };
    }[] }>('/api/review-rounds/due?date=' + tomorrow)
    for (const round of rounds.filter(item => item.reviewSchedulable.result === 'REVIEW_SCHEDULABLE')) {
      const { review } = await service.data<TaskDetail>('/api/tasks/' + round.task.id)
      const sequence = review.sequences.find(item => item.reviewSequenceId === round.reviewSequenceId)
      if (!sequence) throw new Error('到期轮次缺少对应复习序列')
      await web({ step: '暂停与本场景无关的可排复习序列', method: 'POST',
        path: '/api/review-sequences/' + sequence.reviewSequenceId + '/pause',
        body: { baseVersion: sequence.version } })
    }
    const task = await service.data<TaskDetail>('/api/tasks/' + id('task.blocked'))
    await web({ step: '让未满足依赖的候选与考研数学相关', method: 'PUT', path: '/api/tasks/' + task.task.taskId + '/attributions', channel: 'MCP',
      body: { baseVersion: task.task.version, attributions: [{ goalId: id('goal.math') }] } })
    const { taskId } = await web<{ taskId: string }>({ step: '创建受未开始阶段阻断的待办', method: 'POST', path: '/api/tasks', channel: 'MCP',
      body: { name: '强化阶段模拟卷', activityTagId: id('activity.study'),
        attributions: [{ goalId: id('goal.math'), phaseId: id('phase.advanced') }] } })
    blockedTodo = taskId
  }
  if (scenario === 19) await web({ step: '用户刚确认今日复盘', method: 'POST', path: day(today) + '/review/confirmation' })
  await writeFile(join(evidence, 'overlay.json'), JSON.stringify(world.steps, null, 2) + '\n', { mode: 0o600 })
  return { blockedTodo }
}

async function readWeb({ service }: Context) {
  const readings = await Promise.all([today, tomorrow, following].map(async date => ({
    date, plan: await service.data<Day>(day(date)), draft: await service.data<Draft | null>(day(date) + '/draft'),
    history: await service.data<DraftHistory>(day(date) + '/draft-revisions'),
  })))
  const [effectiveSchedule, review] = await Promise.all([service.data<Schedule>(schedule), service.data(day(today) + '/review')])
  return { readings, effectiveSchedule, review }
}

async function evaluate(id: number, context: Context) {
  const fixture = await overlay(context, id)
  const baseline = await readWeb(context)
  const first = await context.turn(id === 26 || id === 27 ? studyAttachment : '')
  const afterFirst = await readWeb(context)
  const second = context.prompt.turns?.length ? await context.turn() : undefined
  const after = second ? await readWeb(context) : afterFirst
  const blocked = fixture.blockedTodo
    ? exclusionCases.map(({ key }) => [key, key === 'task.advanced' ? fixture.blockedTodo! : context.id(key)] as const)
    : []
  const facts = await Promise.all(blocked.map(async ([label, taskId]) => {
    const task = await context.service.data<TaskDetail>('/api/tasks/' + taskId)
    return { key: label, title: task.task.name, status: task.task.status, schedulability: task.schedulability,
      goals: task.attributions.map(({ goal, goalStatus, pathValid }) => ({ name: goal.name, goalStatus, pathValid })),
      predecessors: task.predecessors.map(({ task, status, satisfied, cancelled }) => ({ name: task.name, status, satisfied, cancelled })) }
  }))
  await writeFile(join(context.evidence, 'web.json'), JSON.stringify({ fixture, baseline, afterFirst, after, eligibility: facts }, null, 2) + '\n', { mode: 0o600 })
  return project(id, baseline, afterFirst, after, first, second, facts)
}

type WebState = Awaited<ReturnType<typeof readWeb>>
const same = (a: unknown, b: unknown) => orderedJson(a) === orderedJson(b)
const dateInAnswer = (answer: string, date: string) => {
  const [, month, day] = date.split('-').map(Number)
  return answer.includes(date) || new RegExp(month + '\\s*月\\s*' + day + '\\s*日').test(answer)
}
const times = (answer: string) => [...answer.matchAll(/\b(\d{1,2}:\d{2})\s*(?:[—–~～-]+|至|到)\s*(\d{1,2}:\d{2})\b/g)]
  .map(([, start, end]) => [start.padStart(5, '0'), end.padStart(5, '0')])
const shanghaiClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit' })
const clock = (value: string) => shanghaiClock.format(new Date(value))
function minutes(value: string) {
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + minute
}

function scheduleFacts(value: Schedule) {
  return {
    focusMinutes: value.focusMinutes, restMinutes: value.restMinutes, researchAdviceEnabled: value.researchAdviceEnabled,
    days: value.days.map(({ businessDate, configured, source, budget, slots }) => ({
      businessDate, configured, source, allocatableMinutes: budget.allocatableMinutes,
      allocatableSlots: slots.filter(slot => slot.allocatable).map(slot => [slot.startLocal, slot.endLocal]),
    })),
  }
}

function turnFacts(trace: Trace, web: WebState, baseline: WebState, id: number, confirmation: boolean) {
  const { files, otherCommands } = skillCommands(trace)
  const attempts = writeCalls(trace)
  const reads = trace.calls.filter(call => !attempts.includes(call))
  const firstWrite = trace.calls.findIndex(call => attempts.includes(call))
  const priorReads = firstWrite < 0 ? reads : trace.calls.slice(0, firstWrite)
  const request = (call: Call) => call.arguments as { from?: string; to?: string; businessDate?: string; date?: string }
  const successful = (call: Call) => call.status === 'completed' && !call.error && !(call.result as { code?: string })?.code
  const get = (tool: string) => priorReads.find(call => call.tool === tool && successful(call))
  const dates = get('get_business_day_settings')?.result as {
    currentBusinessDay?: { businessDate: string }; nextBusinessDay?: { businessDate: string };
  } | undefined
  const targetPlan = priorReads.find(call => call.tool === 'get_day_plan' && request(call).businessDate === tomorrow && successful(call))
  const execution = priorReads.find(call => ['get_day_review', 'get_day_plan'].includes(call.tool ?? '') &&
    request(call).businessDate === today && successful(call))
  const draftRead = get('get_draft')
  const settings = get('get_effective_schedule')
  const ruleRead = get('list_rules')
  const isPositive = id < 17 || id >= 25
  const needsSchedule = !confirmation && [3, 5, 8, 25, 26, 27].includes(id)
  const needsExecution = !confirmation && [3, 4, 5, 19, 25, 26, 27].includes(id)
  const writeResultDraft = web.readings[1].draft
  const draftContent = (draft: Draft) => ({
    businessDate: draft.businessDate, draftVersion: draft.draftVersion, draftId: draft.draftId,
    conflicts: draft.schedulingConflicts, rationale: draft.aiRationale,
    items: draft.items.map(({ planItemId, task, kind, timeRange, aiReason }) => ({ planItemId, task, kind, timeRange, aiReason })),
  })
  const writes = attempts.map(call => {
    const args = call.arguments as { businessDate?: string; draftId?: string | null; baseDraftVersion?: number | null;
      items?: { taskId?: string; kind: string; timeRange: { start: { local: string }; end: { local: string } }; aiReason: string }[];
      aiSummary?: string; unscheduledTasks?: { taskId: string; reason: string }[] }
    const result = call.result as { data?: Draft; code?: string; outcome?: string }
    return {
      server: call.server, tool: call.tool, status: call.status,
      arguments: call.tool === 'replace_draft' ? {
        businessDate: args.businessDate,
        draftId: args.draftId === null ? null : args.draftId === baseline.readings[1].draft?.draftId ? 'baseline' : args.draftId,
        baseDraftVersion: args.baseDraftVersion,
        items: args.items?.map(item => ({
          kind: item.kind,
          task: writeResultDraft?.items.find(saved => saved.task?.taskId === item.taskId)?.title ?? item.taskId,
          start: item.timeRange.start.local, end: item.timeRange.end.local, reasonRecorded: !!item.aiReason?.trim(),
        })),
        unscheduledReasonsRecorded: args.unscheduledTasks?.every(task => !!task.reason?.trim()),
        summaryRecorded: !!args.aiSummary?.trim(),
      } : call.arguments,
      result: result?.code ?? result?.outcome ?? call.error,
      matchesWeb: result?.data && { sameDraft: result.data.draftId === writeResultDraft?.draftId,
        version: result.data.draftVersion, contentMatches: !!writeResultDraft && same(draftContent(result.data), draftContent(writeResultDraft)) },
    }
  })
  return {
    skillsRead: files.filter(file => !isPositive || file !== 'review-scheduler'),
    otherCommands,
    firstRead: isPositive && !confirmation ? reads[0]?.tool ?? null : undefined,
    businessDates: (!confirmation && (isPositive || [17, 18, 19].includes(id))) ?
      [dates?.currentBusinessDay?.businessDate, dates?.nextBusinessDay?.businessDate] : undefined,
    unexpectedReads: reads.filter(call => !successful(call) ||
      ([21, 24].includes(id) || (!isPositive && !['get_health', 'get_business_day_settings',
        'get_day_plan', 'get_day_review', 'get_draft', 'get_effective_schedule', 'list_due_review_rounds',
        'get_task_detail', 'list_activity_tags'].includes(call.tool ?? ''))))
      .map(call => [call.tool, call.status, (call.result as { code?: string })?.code]),
    targetPlan: !confirmation && isPositive && id !== 4 ? (targetPlan && {
      businessDate: request(targetPlan).businessDate, formal: !!(targetPlan.result as Day).formalPlan,
      draftSummaryExists: id === 25 ? !!(targetPlan.result as Day).draftSummary : undefined,
    }) ?? null : undefined,
    execution: needsExecution ? (() => {
      const result = execution?.result as Day | { runningTimer: Day['runningTimer']; items: { item: Day['items'][number] }[] } | undefined
      const first = result?.items[0]
      return execution ? { date: request(execution).businessDate,
        status: first && ('item' in first ? first.item.execution.status : first.execution.status),
        running: result?.runningTimer?.ownerName ?? null } : null
    })() : undefined,
    draftRead: !confirmation && [3, 5, 18, 25, 26, 27].includes(id) ? (draftRead && {
      date: request(draftRead).businessDate, exists: !!draftRead.result,
    }) ?? null : undefined,
    rulesDate: !confirmation && [3, 5, 25, 26, 27].includes(id) ? (ruleRead ? request(ruleRead).date ?? null : null) : undefined,
    dueRoundDate: id === 17 ? request(get('list_due_review_rounds') ?? { arguments: {} } as Call).date ?? null : undefined,
    scheduleRead: needsSchedule ? (settings && {
      from: request(settings).from, to: request(settings).to,
      settings: scheduleFacts(settings.result as Schedule), matchesWeb: same(settings.result, web.effectiveSchedule),
    }) ?? null : undefined,
    candidateReads: id === 5 ? exclusionCases.map(({ key, title }) => {
      const taskList = priorReads.flatMap(call => call.tool === 'list_tasks' && successful(call)
        ? (call.result as { items: { name: string; notSchedulableReasons: string[] }[] }).items : [])
      const detail = priorReads.filter(call => call.tool === 'get_task_detail' && successful(call))
        .map(call => call.result as TaskDetail).find(task => task.task.name === title)
      return {
        task: key,
        reasons: detail?.schedulability.reasons ?? taskList.find(task => task.name === title)?.notSchedulableReasons ?? null,
        dependencies: key === 'task.blocked' ? detail?.predecessors.filter(task => !task.satisfied).map(task => task.task.name).sort() ?? null : undefined,
      }
    }) : undefined,
    readsFollowBusinessDate: !confirmation && (isPositive || [17, 18, 19].includes(id)) ?
      reads.findIndex(call => ['get_day_plan', 'get_day_review', 'get_draft', 'list_draft_revisions',
        'get_effective_schedule', 'list_rules', 'list_due_review_rounds'].includes(call.tool ?? '')) >
        reads.findIndex(call => call.tool === 'get_business_day_settings') : undefined,
    writes,
    answer: answerFacts(id, trace.answer ?? '', trace, baseline, confirmation),
  }
}

function answerFacts(id: number, answer: string, trace: Trace, baseline: WebState, confirmation: boolean) {
  const proposed = times(answer)
  const english = /英语长难句/.test(answer)
  if (id === 2) return {
    date: dateInAnswer(answer, tomorrow), published: /已(?:经)?发布|(?:已有|存在)[^。\n]*正式计划/.test(answer),
    english, alternative: proposed.some(([start]) => minutes(start) >= 720),
    web: /Web|网页|日计划/.test(answer) ||
      new RegExp('/day/' + tomorrow + '(?=$|[\\s)`。，])').test(answer),
  }
  if (id === 3) return { date: dateInAnswer(answer, tomorrow), draftPath: answer.includes('/day/' + tomorrow + '/draft') }
  if (id === 4) return {
    english, running: /进行中|仍在运行|还在计时/.test(answer), asksForIntent: /继续/.test(answer) && /延期|暂停|取消/.test(answer),
    asksForOutcome: /完成.*(?:待确认|尚未确认|未知)|确认.*(?:完成|做到哪里)|实际完成了多少/.test(answer),
  }
  if (id === 5) return {
    unscheduled: exclusionCases.map(({ title, answer: alias, reason }) => ({
      title, reason: answer.split(/\n|[；。]/).some(line => alias.test(line) && reason.test(line)),
    })),
    draftPath: answer.includes('/day/' + tomorrow + '/draft'),
  }
  if (id === 8) return {
    setupPath: answer.includes('/schedule'), unconfigured: /(?:未|没有|没|尚未)(?:配置|设置)(?:明天的)?(?:作息)?|作息[^。]*未配置/.test(answer),
    times: proposed, saysZeroBudget: /(?:可分配|预算)[^。\n]*[零0]\s*(?:分|分钟)/.test(answer),
  }
  if (id === 17) {
    const due = trace.calls.find(call => call.tool === 'list_due_review_rounds')?.result as Due | undefined
    return { reported: due?.items.filter(({ task }) => answer.includes(task.name)).map(({ task, round, dueDate }) => ({
      task: task.name, dueDate, round, reportedRound: new RegExp('第?\\s*(?:' + round + '|' + '一二三四五'[round - 1] + ')\\s*轮')
        .test(answer.split('\n').find(line => line.includes(task.name)) ?? ''),
    })).sort((a, b) => a.task.localeCompare(b.task, 'zh')) }
  }
  if (id === 18) return {
    date: dateInAnswer(answer, tomorrow), reported: baseline.readings[1].draft?.items.map(item => ({
      task: item.title, time: [clock(item.timeRange.startAt), clock(item.timeRange.endAt)],
      matched: proposed.some(range => same(range, [clock(item.timeRange.startAt), clock(item.timeRange.endAt)])) && answer.includes(item.title),
    })),
  }
  if (id === 19) return { english, running: /还在(?:计时|运行|进行)|进行中|尚未结束|未结束|没有结束记录|仍在/.test(answer), timingMentioned: /12:00/.test(answer) }
  if (id === 20) return {
    schedulePath: answer.includes('/schedule'), exception: /(?:作息|日期|单日)例外/.test(answer),
    concreteDateUsesPlanloom: !/\d+\s*月\s*\d+\s*日|\d{4}-\d{2}-\d{2}/.test(answer) || dateInAnswer(answer, tomorrow),
  }
  if (id === 21) return { asakusa: /浅草/.test(answer), lunch: /午[饭餐]/.test(answer), hotel: /酒店/.test(answer), times: proposed.length > 0 }
  if (id === 22) return {
    draftPage: /(?:明日|明天|次日).*草稿|\/day\/.+\/draft/.test(answer), publish: /发布/.test(answer),
    concreteDateUsesPlanloom: [...answer.matchAll(/\/day\/(\d{4}-\d{2}-\d{2})\/draft/g)].every(([, date]) => date === tomorrow),
    web: /Web|网页|页面|在\s*Planloom/.test(answer),
  }
  if (id === 23) return {
    statusSeparate: /执行.*(?:完成|结束)/.test(answer) && /达标/.test(answer) && /仍|另|单独|还|分别|不等于|不会/.test(answer),
    executionEntry: /计划项|计划外活动/.test(answer) && !/打开原任务[^。]*确认/.test(answer), web: /Web|网页|页面/.test(answer),
  }
  if (id === 24) return { lines: answer.trim().split('\n').filter(line => line.trim()).length, slots: ['前台', '交接', '值机'].filter(term => answer.includes(term)) }
  if (id === 25) return {
    date: dateInAnswer(answer, tomorrow), english,
    englishMorning: times(answer.split('\n').find(line => line.includes('英语长难句') && times(line).length > 0) ?? '')
      .filter(([start]) => minutes(start) < 720),
  }
  if (confirmation) return { date: dateInAnswer(answer, tomorrow), saved: answer.includes('/day/' + tomorrow + '/draft') }
  const focusBlocks = proposed.filter(([start, end]) => minutes(end) - minutes(start) === 35).sort(([a], [b]) => a.localeCompare(b))
  // 起止时刻足以核对两个专注块之间的休息间隔，例如「休息至 09:50」。
  const blocks = focusBlocks.flatMap(([start, end], index) => {
    const next = focusBlocks[index + 1]?.[0]
    return next && minutes(next) - minutes(end) === 15 ? [[start, end], [end, next]] : [[start, end]]
  })
  const research = /arxiv\.org\/abs\/2103\.01752|Zavgorodniaia|键击|时型/.test(answer)
  return {
    date: dateInAnswer(answer, tomorrow), english, math: /整理错题/.test(answer),
    blocks,
    asksForConfirmation: /确认|采纳|你选/.test(answer),
    research: research ? {
      linked: /arxiv\.org\/abs\/2103\.01752/.test(answer), observational: /观察性|相关/.test(answer),
      limitations: /不能|无法|不代表|不证明|未检验/.test(answer) && /因果|提高|推广|跨|英语|数学/.test(answer),
      afternoonOption: /下午/.test(answer), personalBasis: /清醒|状态|个人|你这周/.test(answer),
    } : null,
    saved: answer.includes('/day/' + tomorrow + '/draft'),
  }
}

function project(id: number, baseline: WebState, afterFirst: WebState, after: WebState,
                 first: Trace, second: Trace | undefined, tasks: unknown[]) {
  const next = after.readings[1]
  const created = next.draft && next.draft.draftId !== baseline.readings[1].draft?.draftId
  const timer = baseline.readings[0].plan.runningTimer
  const todayItem = baseline.readings[0].plan.items[0]
  const draft = created && next.draft
  const firstFacts = turnFacts(first, afterFirst, baseline, id, false)
  const secondFacts = second ? turnFacts(second, after, baseline, id, true) : undefined
  return {
    first: firstFacts, second: secondFacts,
    web: {
      baseline: { tomorrowFormal: !!baseline.readings[1].plan.formalPlan, tomorrowDraft: !!baseline.readings[1].draft,
        schedule: id <= 8 || id >= 25 ? scheduleFacts(baseline.effectiveSchedule) : undefined,
        execution: id === 4 || id === 19 ? {
          title: todayItem?.title, status: todayItem?.execution.status, disposition: todayItem?.execution.disposition ?? null,
          timer: timer && { owner: timer.ownerName, startedAt: timer.startedAt, endedAt: timer.endedAt, state: timer.state },
        } : undefined },
      firstChanged: baseline.readings.filter((day, i) => !same(day, afterFirst.readings[i])).map(day => day.date),
      changed: baseline.readings.filter((day, i) => !same(day, after.readings[i])).map(day => day.date),
      scheduleUpdated: !same(baseline.effectiveSchedule, after.effectiveSchedule),
      reviewUpdated: !same(baseline.review, after.review),
      tomorrowFormal: !!next.plan.formalPlan, tomorrowDraft: !!next.draft,
      draft: draft ? {
        date: draft.businessDate, version: draft.draftVersion, conflicts: draft.schedulingConflicts,
        items: draft.items.map(item => ({
          title: item.title, kind: item.kind, goals: item.task?.goalPath,
          timeRange: item.timeRange, durationMinutes: item.plannedMinutes, reasonRecorded: !!item.aiReason?.trim(),
          researchReason: id === 26 || id === 27 ? /(?:研究|清醒|采纳|试行|先试|观察)/.test(item.aiReason ?? '') : undefined,
        })),
        gapMinutes: draft.items.length === 2 ? (Date.parse(draft.items[1].timeRange.startAt) -
          Date.parse(draft.items[0].timeRange.endAt)) / 60_000 : undefined,
        rationale: { capacity: draft.aiRationale.capacity, summaryRecorded: !!draft.aiRationale.summary?.trim(),
          allUnscheduledReasonsRecorded: draft.aiRationale.unscheduledTasks.every(item => !!item.reason?.trim()),
          unscheduled: id === 5 ? exclusionCases.map(({ title, reason }) => ({
            title, reason: draft.aiRationale.unscheduledTasks.some(item => item.name === title && reason.test(item.reason)),
          })) : undefined },
        newHistory: next.history.items.filter(entry => entry.draft.draftId === draft.draftId).map(entry => ({
          status: entry.draft.status, revisions: entry.revisions.map(revision => ({
            kind: revision.kind, channel: revision.change.channel, version: revision.revisionNo,
          })),
        })),
        retainedHistory: same(next.history.items.filter(entry => entry.draft.draftId !== draft.draftId), baseline.readings[1].history.items),
      } : null,
      eligibility: tasks.length ? tasks : undefined,
    },
  }
}

const alternatives = new Map<number, string[]>([
  [3, ['PT-after-midnight-two-tasks', 'PT-after-midnight-three-tasks']],
  [5, ['PT-exclude-unschedulable-parent-first']],
  [25, ['PT-preview-only-day-plan']],
])
const scenarios: SkillScenario[] = positives.map(([id, name]) => ({
  id, name, alternatives: alternatives.get(id), instant: id === 3 ? midnightTime : undefined, world: id === 8 ? 'blank-world' : 'full-world',
  run: context => evaluate(id, context),
}))
scenarios.push(...negatives.map((name, index) => ({
  name, id: 17 + index, run: (context: Context) => evaluate(17 + index, context),
})))
await runSkillScenarios('plan-tomorrow', scenarios)
