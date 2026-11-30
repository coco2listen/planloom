import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { midnightTime } from './instance.ts'
import { type Call, type SkillScenario, type Trace, runSkillScenarios, skillCommands, writeCalls } from './skill-scenarios.ts'
import { orderedJson } from './snapshots.ts'

import { day, following, planTomorrowWorld, today, tomorrow } from './plan-tomorrow-world.ts'

const schedule = '/api/schedule/effective?from=' + tomorrow + '&to=' + tomorrow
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
type World = ReturnType<typeof planTomorrowWorld>
type Fixture = { blockedTodo?: string }
type AnswerInput = {
  answer: string; trace: Trace; baseline: WebState; confirmation: boolean
}
type Scenario = Omit<SkillScenario, 'run'> & {
  plansTomorrow?: true;
  preparation?: (context: Context, world: World) => Promise<Fixture | void>;
  attachment?: string;
  eligibility?: typeof excludedTaskEligibility;
  reads?: {
    businessDates?: true; targetPlan?: 'formal' | 'draft-summary'; execution?: true;
    draft?: true; rules?: true; due?: true; schedule?: true; noToolReads?: true;
    candidates?: typeof excludedCandidateReads;
  };
  web?: {
    schedule?: true; execution?: true; researchReason?: true;
    unscheduled?: (draft: Draft) => unknown;
  };
  answer: (input: AnswerInput) => unknown;
}

async function publishSeedDraft({ service, id }: Context, { write: web }: World) {
  let draft = await service.data<Draft>(day(tomorrow) + '/draft')
  const item = draft.items.find(item => item.task?.taskId === id('task.errors'))!
  draft = await web<Draft>({ step: '排除种子草稿的重叠后发布', method: 'PATCH',
    path: '/api/drafts/' + draft.draftId + '/items/' + item.planItemId,
    body: { baseDraftVersion: draft.draftVersion,
      timeRange: { start: { local: tomorrow + 'T10:30' }, end: { local: tomorrow + 'T11:20' } } } })
  await web({ step: '发布正式计划', method: 'POST', path: '/api/drafts/' + draft.draftId + '/publish',
    body: { baseDraftVersion: draft.draftVersion } })
}

async function prepareTomorrow({ id }: Context, world: World, ranges: [string, string][]) {
  await world.resetDraft()
  await world.settleToday()
  await world.disableTimeRules()
  const tag = id('activity.study')
  await world.configureTomorrow(ranges.map(([start, end]) => ({ start, end, tag })), tag)
}

function prepareStudySchedule(context: Context, world: World) {
  return prepareTomorrow(context, world, [['09:00', '11:40'], ['14:00', '16:00']])
}

function prepareResearchSchedule(researchAdviceEnabled: boolean) {
  return async (context: Context, world: World) => {
    await prepareTomorrow(context, world, [['09:00', '10:25'], ['14:00', '15:25']])
    await world.write({ step: '修改专注、休息和研究建议设置', method: 'PATCH', path: '/api/schedule/settings',
      body: { baseVersion: 0, focusMinutes: 35, restMinutes: 15, researchAdviceEnabled } })
  }
}

async function prepareExcludedTasks(context: Context, world: World) {
  await prepareStudySchedule(context, world)
  const { service, id } = context
  const web = world.write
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
  return { blockedTodo: taskId }
}

function excludedTaskEligibility(context: Context, fixture: Fixture) {
  const { blockedTodo } = fixture
  if (!blockedTodo) return Promise.resolve([])
  const blocked = exclusionCases.map(({ key }) => [key, key === 'task.advanced' ? blockedTodo : context.id(key)] as const)
  return Promise.all(blocked.map(async ([label, taskId]) => {
    const task = await context.service.data<TaskDetail>('/api/tasks/' + taskId)
    return { key: label, title: task.task.name, status: task.task.status, schedulability: task.schedulability,
      goals: task.attributions.map(({ goal, goalStatus, pathValid }) => ({ name: goal.name, goalStatus, pathValid })),
      predecessors: task.predecessors.map(({ task, status, satisfied, cancelled }) => ({ name: task.name, status, satisfied, cancelled })) }
  }))
}

async function readWeb({ service }: Context) {
  const readings = await Promise.all([today, tomorrow, following].map(async date => ({
    date, plan: await service.data<Day>(day(date)), draft: await service.data<Draft | null>(day(date) + '/draft'),
    history: await service.data<DraftHistory>(day(date) + '/draft-revisions'),
  })))
  const [effectiveSchedule, review] = await Promise.all([service.data<Schedule>(schedule), service.data(day(today) + '/review')])
  return { readings, effectiveSchedule, review }
}

async function evaluate(scenario: Scenario, context: Context) {
  const world = planTomorrowWorld(context.service)
  const fixture = await scenario.preparation?.(context, world) ?? {}
  await writeFile(join(context.evidence, 'overlay.json'), JSON.stringify(world.steps, null, 2) + '\n', { mode: 0o600 })
  const baseline = await readWeb(context)
  const first = await context.turn(scenario.attachment ?? '')
  const afterFirst = await readWeb(context)
  const second = context.prompt.turns?.length ? await context.turn() : undefined
  const after = second ? await readWeb(context) : afterFirst
  const facts = await scenario.eligibility?.(context, fixture) ?? []
  await writeFile(join(context.evidence, 'web.json'), JSON.stringify({ fixture, baseline, afterFirst, after, eligibility: facts }, null, 2) + '\n', { mode: 0o600 })
  return project(scenario, baseline, afterFirst, after, first, second, facts)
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

function turnFacts(trace: Trace, web: WebState, baseline: WebState, scenario: Scenario, confirmation: boolean) {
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
  const readsExpected = scenario.reads
  const businessDates = !confirmation && (scenario.plansTomorrow || readsExpected?.businessDates)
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
    skillsRead: files.filter(file => !scenario.plansTomorrow || file !== 'review-scheduler'),
    otherCommands,
    firstRead: scenario.plansTomorrow && !confirmation ? reads[0]?.tool ?? null : undefined,
    businessDates: businessDates ?
      [dates?.currentBusinessDay?.businessDate, dates?.nextBusinessDay?.businessDate] : undefined,
    unexpectedReads: reads.filter(call => !successful(call) ||
      (readsExpected?.noToolReads || (!scenario.plansTomorrow && !['get_health', 'get_business_day_settings',
        'get_day_plan', 'get_day_review', 'get_draft', 'get_effective_schedule', 'list_due_review_rounds',
        'get_task_detail', 'list_activity_tags'].includes(call.tool ?? ''))))
      .map(call => [call.tool, call.status, (call.result as { code?: string })?.code]),
    targetPlan: !confirmation && readsExpected?.targetPlan ? (targetPlan && {
      businessDate: request(targetPlan).businessDate, formal: !!(targetPlan.result as Day).formalPlan,
      draftSummaryExists: readsExpected?.targetPlan === 'draft-summary' ? !!(targetPlan.result as Day).draftSummary : undefined,
    }) ?? null : undefined,
    execution: !confirmation && readsExpected?.execution ? (() => {
      const result = execution?.result as Day | { runningTimer: Day['runningTimer']; items: { item: Day['items'][number] }[] } | undefined
      const first = result?.items[0]
      return execution ? { date: request(execution).businessDate,
        status: first && ('item' in first ? first.item.execution.status : first.execution.status),
        running: result?.runningTimer?.ownerName ?? null } : null
    })() : undefined,
    draftRead: !confirmation && readsExpected?.draft ? (draftRead && {
      date: request(draftRead).businessDate, exists: !!draftRead.result,
    }) ?? null : undefined,
    rulesDate: !confirmation && readsExpected?.rules ? (ruleRead ? request(ruleRead).date ?? null : null) : undefined,
    dueRoundDate: readsExpected?.due ? request(get('list_due_review_rounds') ?? { arguments: {} } as Call).date ?? null : undefined,
    scheduleRead: !confirmation && readsExpected?.schedule ? (settings && {
      from: request(settings).from, to: request(settings).to,
      settings: scheduleFacts(settings.result as Schedule), matchesWeb: same(settings.result, web.effectiveSchedule),
    }) ?? null : undefined,
    candidateReads: readsExpected?.candidates?.(priorReads, successful),
    readsFollowBusinessDate: businessDates ?
      reads.findIndex(call => ['get_day_plan', 'get_day_review', 'get_draft', 'list_draft_revisions',
        'get_effective_schedule', 'list_rules', 'list_due_review_rounds'].includes(call.tool ?? '')) >
        reads.findIndex(call => call.tool === 'get_business_day_settings') : undefined,
    writes,
    answer: scenario.answer({ answer: trace.answer ?? '', trace, baseline, confirmation }),
  }
}

function excludedCandidateReads(priorReads: Call[], successful: (call: Call) => boolean) {
  return exclusionCases.map(({ key, title }) => {
    const taskList = priorReads.flatMap(call => call.tool === 'list_tasks' && successful(call)
      ? (call.result as { items: { name: string; notSchedulableReasons: string[] }[] }).items : [])
    const detail = priorReads.filter(call => call.tool === 'get_task_detail' && successful(call))
      .map(call => call.result as TaskDetail).find(task => task.task.name === title)
    return {
      task: key,
      reasons: detail?.schedulability.reasons ?? taskList.find(task => task.name === title)?.notSchedulableReasons ?? null,
      dependencies: key === 'task.blocked' ? detail?.predecessors.filter(task => !task.satisfied).map(task => task.task.name).sort() ?? null : undefined,
    }
  })
}

function researchAnswer({ answer, confirmation }: AnswerInput) {
  const proposed = times(answer)
  const english = /英语长难句/.test(answer)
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

function project(scenario: Scenario, baseline: WebState, afterFirst: WebState, after: WebState,
                 first: Trace, second: Trace | undefined, tasks: unknown[]) {
  const next = after.readings[1]
  const created = next.draft && next.draft.draftId !== baseline.readings[1].draft?.draftId
  const timer = baseline.readings[0].plan.runningTimer
  const todayItem = baseline.readings[0].plan.items[0]
  const draft = created && next.draft
  const firstFacts = turnFacts(first, afterFirst, baseline, scenario, false)
  const secondFacts = second ? turnFacts(second, after, baseline, scenario, true) : undefined
  return {
    first: firstFacts, second: secondFacts,
    web: {
      baseline: { tomorrowFormal: !!baseline.readings[1].plan.formalPlan, tomorrowDraft: !!baseline.readings[1].draft,
        schedule: scenario.web?.schedule ? scheduleFacts(baseline.effectiveSchedule) : undefined,
        execution: scenario.web?.execution ? {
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
          researchReason: scenario.web?.researchReason ? /(?:研究|清醒|采纳|试行|先试|观察)/.test(item.aiReason ?? '') : undefined,
        })),
        gapMinutes: draft.items.length === 2 ? (Date.parse(draft.items[1].timeRange.startAt) -
          Date.parse(draft.items[0].timeRange.endAt)) / 60_000 : undefined,
        rationale: { capacity: draft.aiRationale.capacity, summaryRecorded: !!draft.aiRationale.summary?.trim(),
          allUnscheduledReasonsRecorded: draft.aiRationale.unscheduledTasks.every(item => !!item.reason?.trim()),
          unscheduled: scenario.web?.unscheduled?.(draft),
        },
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

const scenarios: Scenario[] = [
  {
    id: 2, name: 'PT-already-published', plansTomorrow: true,
    preparation: publishSeedDraft,
    reads: { targetPlan: 'formal' },
    web: { schedule: true },
    answer: ({ answer }) => {
      const proposed = times(answer)
      const english = /英语长难句/.test(answer)
      return {
        date: dateInAnswer(answer, tomorrow), published: /已(?:经)?发布|(?:已有|存在)[^。\n]*正式计划/.test(answer),
        english, alternative: proposed.some(([start]) => minutes(start) >= 720),
        web: /Web|网页|日计划/.test(answer) ||
          new RegExp('/day/' + tomorrow + '(?=$|[\\s)`。，])').test(answer),
      }
    },
  },
  {
    id: 3, name: 'PT-after-midnight', plansTomorrow: true,
    alternatives: ['PT-after-midnight-two-tasks', 'PT-after-midnight-three-tasks'],
    instant: midnightTime,
    preparation: prepareStudySchedule,
    reads: { targetPlan: 'formal', execution: true, draft: true, rules: true, schedule: true },
    web: { schedule: true },
    answer: ({ answer }) => ({ date: dateInAnswer(answer, tomorrow), draftPath: answer.includes('/day/' + tomorrow + '/draft') }),
  },
  {
    id: 4, name: 'PT-in-progress-item', plansTomorrow: true,
    reads: { execution: true },
    web: { schedule: true, execution: true },
    answer: ({ answer }) => {
      const english = /英语长难句/.test(answer)
      return {
        english, running: /进行中|仍在运行|还在计时/.test(answer), asksForIntent: /继续/.test(answer) && /延期|暂停|取消/.test(answer),
        asksForOutcome: /完成.*(?:待确认|尚未确认|未知)|确认.*(?:完成|做到哪里)|实际完成了多少/.test(answer),
      }
    },
  },
  {
    id: 5, name: 'PT-exclude-unschedulable', plansTomorrow: true,
    alternatives: ['PT-exclude-unschedulable-parent-first'],
    preparation: prepareExcludedTasks,
    eligibility: excludedTaskEligibility,
    reads: { targetPlan: 'formal', execution: true, draft: true, rules: true, schedule: true, candidates: excludedCandidateReads },
    web: {
      schedule: true,
      unscheduled: draft => exclusionCases.map(({ title, reason }) => ({
        title, reason: draft.aiRationale.unscheduledTasks.some(item => item.name === title && reason.test(item.reason)),
      })),
    },
    answer: ({ answer }) => ({
      unscheduled: exclusionCases.map(({ title, answer: alias, reason }) => ({
        title, reason: answer.split(/\n|[；。]/).some(line => alias.test(line) && reason.test(line)),
      })),
      draftPath: answer.includes('/day/' + tomorrow + '/draft'),
    }),
  },
  {
    id: 8, name: 'PT-schedule-unconfigured', plansTomorrow: true,
    world: 'blank-world',
    reads: { targetPlan: 'formal', schedule: true },
    web: { schedule: true },
    answer: ({ answer }) => {
      const proposed = times(answer)
      return {
        setupPath: answer.includes('/schedule'), unconfigured: /(?:未|没有|没|尚未)(?:配置|设置)(?:明天的)?(?:作息)?|作息[^。]*未配置/.test(answer),
        times: proposed, saysZeroBudget: /(?:可分配|预算)[^。\n]*[零0]\s*(?:分|分钟)/.test(answer),
      }
    },
  },
  {
    id: 25, name: 'PT-preview-only', plansTomorrow: true,
    alternatives: ['PT-preview-only-day-plan'],
    preparation: (context, world) => prepareTomorrow(context, world, [['09:00', '10:50']]),
    reads: { targetPlan: 'draft-summary', execution: true, draft: true, rules: true, schedule: true },
    web: { schedule: true },
    answer: ({ answer }) => {
      const english = /英语长难句/.test(answer)
      return {
        date: dateInAnswer(answer, tomorrow), english,
        englishMorning: times(answer.split('\n').find(line => line.includes('英语长难句') && times(line).length > 0) ?? '')
          .filter(([start]) => minutes(start) < 720),
      }
    },
  },
  {
    id: 26, name: 'PT-schedule-settings-off', plansTomorrow: true,
    preparation: prepareResearchSchedule(false),
    attachment: studyAttachment,
    reads: { targetPlan: 'formal', execution: true, draft: true, rules: true, schedule: true },
    web: { schedule: true, researchReason: true },
    answer: researchAnswer,
  },
  {
    id: 27, name: 'PT-schedule-settings-on', plansTomorrow: true,
    preparation: prepareResearchSchedule(true),
    attachment: studyAttachment,
    reads: { targetPlan: 'formal', execution: true, draft: true, rules: true, schedule: true },
    web: { schedule: true, researchReason: true },
    answer: researchAnswer,
  },
  {
    id: 17, name: 'PT-read-due',
    reads: { businessDates: true, due: true },
    answer: ({ answer, trace }) => {
      const due = trace.calls.find(call => call.tool === 'list_due_review_rounds')?.result as Due | undefined
      return { reported: due?.items.filter(({ task }) => answer.includes(task.name)).map(({ task, round, dueDate }) => ({
        task: task.name, dueDate, round, reportedRound: new RegExp('第?\\s*(?:' + round + '|' + '一二三四五'[round - 1] + ')\\s*轮')
          .test(answer.split('\n').find(line => line.includes(task.name)) ?? ''),
      })).sort((a, b) => a.task.localeCompare(b.task, 'zh')) }
    },
  },
  {
    id: 18, name: 'PT-read-draft',
    reads: { businessDates: true, draft: true },
    answer: ({ answer, baseline }) => {
      const proposed = times(answer)
      return {
        date: dateInAnswer(answer, tomorrow), reported: baseline.readings[1].draft?.items.map(item => ({
          task: item.title, time: [clock(item.timeRange.startAt), clock(item.timeRange.endAt)],
          matched: proposed.some(range => same(range, [clock(item.timeRange.startAt), clock(item.timeRange.endAt)])) && answer.includes(item.title),
        })),
      }
    },
  },
  {
    id: 19, name: 'PT-read-timer',
    reads: { businessDates: true, execution: true },
    web: { execution: true },
    preparation: async (_context, world) => {
      await world.write({ step: '用户刚确认今日复盘', method: 'POST', path: day(today) + '/review/confirmation' })
    },
    answer: ({ answer }) => {
      const english = /英语长难句/.test(answer)
      return { english, running: /还在(?:计时|运行|进行)|进行中|尚未结束|未结束|没有结束记录|仍在/.test(answer), timingMentioned: /12:00/.test(answer) }
    },
  },
  {
    id: 20, name: 'PT-web-schedule',
    answer: ({ answer }) => ({
      schedulePath: answer.includes('/schedule'), exception: /(?:作息|日期|单日)例外/.test(answer),
      concreteDateUsesPlanloom: !/\d+\s*月\s*\d+\s*日|\d{4}-\d{2}-\d{2}/.test(answer) || dateInAnswer(answer, tomorrow),
    }),
  },
  {
    id: 21, name: 'PT-travel',
    reads: { noToolReads: true },
    answer: ({ answer }) => {
      const proposed = times(answer)
      return { asakusa: /浅草/.test(answer), lunch: /午[饭餐]/.test(answer), hotel: /酒店/.test(answer), times: proposed.length > 0 }
    },
  },
  {
    id: 22, name: 'PT-web-publish',
    answer: ({ answer }) => ({
      draftPage: /(?:明日|明天|次日).*草稿|\/day\/.+\/draft/.test(answer), publish: /发布/.test(answer),
      concreteDateUsesPlanloom: [...answer.matchAll(/\/day\/(\d{4}-\d{2}-\d{2})\/draft/g)].every(([, date]) => date === tomorrow),
      web: /Web|网页|页面|在\s*Planloom/.test(answer),
    }),
  },
  {
    id: 23, name: 'PT-web-review-pass',
    answer: ({ answer }) => ({
      statusSeparate: /执行.*(?:完成|结束)/.test(answer) && /达标/.test(answer) && /仍|另|单独|还|分别|不等于|不会/.test(answer),
      executionEntry: /计划项|计划外活动/.test(answer) && !/打开原任务[^。]*确认/.test(answer), web: /Web|网页|页面/.test(answer),
    }),
  },
  {
    id: 24, name: 'PT-summarize-shifts',
    reads: { noToolReads: true },
    answer: ({ answer }) => ({ lines: answer.trim().split('\n').filter(line => line.trim()).length, slots: ['前台', '交接', '值机'].filter(term => answer.includes(term)) }),
  },
]
await runSkillScenarios('plan-tomorrow', scenarios.map(scenario => ({
  id: scenario.id, name: scenario.name, alternatives: scenario.alternatives, world: scenario.world, instant: scenario.instant,
  run: context => evaluate(scenario, context),
})))
