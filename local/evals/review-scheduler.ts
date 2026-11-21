import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { anchorTime } from './instance.ts'
import { day, following, planTomorrowWorld, today, tomorrow } from './plan-tomorrow-world.ts'
import { runSkillScenarios, skillCommands, type SkillScenario, type Trace, writeCalls } from './skill-scenarios.ts'
import { orderedJson } from './snapshots.ts'

const yesterday = '2026-03-17'
const sequenceTasks = ['early', 'reviewMath', 'reviewEnglish', 'reviewFitness', 'reviewFuture']
const scenarios = [
  [11, 'RS-due-and-schedulable'],
  [12, 'RS-execution-not-pass'],
  [13, 'RS-chunk-full-scope'],
  [14, 'RS-one-round-per-sequence'],
] as const

type Context = Parameters<SkillScenario['run']>[0]
type Link = { reviewSequenceId: string; round: number }
type Round = { round: number; dueDate: string | null; passBusinessDate: string | null }
type Detail = {
  task: { taskId: string; name: string; version: number };
  review: { sequences: { reviewSequenceId: string; version: number; status: string; rounds: Round[] }[] };
  recentExecutionDays: { businessDate: string; entries: {
    title: string; actualSeconds: number | null; reviewRound: number | null; reviewPassConfirmedAt: string | null;
    segments: { endedAt: string | null }[];
  }[] }[];
}
type Due = { items: (Link & {
  task: { id: string; name: string }; dueDate: string; overdueDays: number | null;
  reviewSchedulable: { result: string; reasons: string[] }; lockedScope: string; completionCriteria: string;
})[] }
type Item = {
  kind: string; title: string; task: { taskId: string; name: string; goalPath: string[] } | null; review: Link | null;
  activityTag: { activityTagId: string; builtinCode: string | null };
  timeRange: { startAt: string; endAt: string }; plannedMinutes: number; aiReason: string | null;
}
type Draft = {
  draftId: string; businessDate: string; draftVersion: number; schedulingConflicts: unknown[]; items: Item[];
  aiRationale: { unscheduledTasks: { taskId: string; reason: string }[] };
}
type Schedule = { days: { slots: {
  activityTag: Item['activityTag']; allocatable: boolean; timeRange: Item['timeRange'];
}[] }[] }

async function prepare({ service, id, evidence }: Context, mode: number) {
  const world = planTomorrowWorld(service)
  const { items: tags } = await service.data<{ items: Item['activityTag'][] }>('/api/activity-tags')
  const reviewTag = tags.find(tag => tag.builtinCode === 'REVIEW')!.activityTagId
  const studyTag = id('activity.study')
  const tasks = new Map(sequenceTasks.map(label => [label, label === 'early' ? id('task.reviewEarly') : id('task.' + label)]))
  await world.resetDraft()
  await world.settleToday()
  await world.disableTimeRules()
  const reviewRanges = mode === 13 ? [['09:00', '09:25'], ['14:00', '14:25']]
    : [['09:00', '10:00'], ['10:15', '11:15'], ['14:00', '15:00'], ['15:15', '16:15']]
  await world.configureTomorrow([
    ...reviewRanges.map(([start, end]) => ({ start, end, tag: reviewTag })),
    ...(mode === 11 ? [{ start: '16:30', end: '18:00', tag: studyTag }] : []),
  ], studyTag)

  if (mode === 11) {
    const details = [
      ['early', 50, '完整例题集共 6 道，复习整轮预计 50 分钟，包含独立解答、核对纠错和闭卷全套重试。'],
      ['reviewMath', 50, '数学专题完整例题集共 4 道，整轮预计 50 分钟。保留错因回忆、纠错和全套重试。'],
      ['reviewEnglish', 45, '英语长难句完整例句集共 4 句，整轮预计 45 分钟。包含句法回忆、纠错和全套重试。'],
      ['errors', 40, '按套卷题型整理错题，预计 40 分钟。'],
      ['reviewErrors', 30, '对照原解和正确解法，记录错因，预计 30 分钟。'],
    ] as const
    for (const [label, estimatedMinutes, description] of details) {
      const path = '/api/tasks/' + (tasks.get(label) ?? id('task.' + label))
      const { task } = await service.data<Detail>(path)
      await world.write({ step: '补齐已知的题量与预计时长', path: path + '/details', method: 'PATCH',
        body: { baseVersion: task.version, description, estimatedMinutes } })
    }
  }

  if (mode === 12) {
    await world.write({
      step: '补录用户所指昨天结束的复习以及错漏', path: day(yesterday) + '/unplanned-activities', method: 'POST',
      body: { name: '独立重做例题', taskId: tasks.get('early'), activityTagId: reviewTag,
        review: { reviewSequenceId: id('review.early'), round: 1 },
        note: '例题已做完，但分式化简漏写定义域。先纠正定义域错漏，再独立重做全部例题。',
        timeRange: { start: { local: yesterday + 'T11:00' }, end: { local: yesterday + 'T11:40' } } },
    })
  }

  if (mode === 13) {
    for (const label of ['early', 'reviewMath', 'reviewEnglish']) {
      const task = await service.data<Detail>('/api/tasks/' + tasks.get(label))
      const { reviewSequenceId, version } = task.review.sequences[0]
      await world.write({
        step: '将其余可排程轮次移出本用例的目标日', method: 'PATCH',
        path: '/api/review-sequences/' + reviewSequenceId + '/intervals',
        body: { baseVersion: version, intervals: [{ round: 1, days: 30 }] },
      })
    }
  }

  if (mode === 13) {
    const { taskId } = await world.write<{ taskId: string }>({
      step: '创建有已知完整范围的原任务', path: '/api/tasks', method: 'POST', channel: 'MCP',
      body: { name: '数列综合复习', needsReview: true, activityTagId: reviewTag, estimatedMinutes: 50,
        executionScope: '数列第 2 章递推公式和第 3 章求和公式、例题 4 和例题 7、表格模拟实践。整轮预计 50 分钟。',
        completionCriteria: '闭卷主动回忆两章公式，独立完成例题 4 和 7 及表格模拟，核对纠错后完整重试两章、两题和实践。' },
    })
    const path = '/api/tasks/' + taskId + '/complete'
    const { previewBasis } = await world.write<{ previewBasis: unknown }>({
      step: '预览完成原任务并开启复习序列', path: path + '/preview', method: 'POST', body: { baseVersion: 0 },
    })
    await world.write({ step: '用户完成原任务', path, method: 'POST', body: { baseVersion: 0, previewBasis } })
    tasks.set('chunk', taskId)
  }
  await saveEvidence(evidence, 'overlay', { clock: anchorTime, writes: world.steps })
  return tasks
}

function saveEvidence(evidence: string, name: string, value: unknown) {
  return writeFile(join(evidence, name + '.json'), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 })
}

async function web({ service }: Context, tasks: Map<string, string>, historyDates: string[]) {
  const taskEvidence = []
  for (const [label, id] of tasks) {
    const detail = await service.data<Detail>('/api/tasks/' + id)
    const history = await service.data('/api/history/TASK/' + id)
    taskEvidence.push({ label, detail, history })
  }
  const dates = [...new Set([yesterday, today, following, ...historyDates])]
  const [targetPlan, draft, revisions, schedule, due, allTasks, otherDays, reviews] = await Promise.all([
    service.data<{ formalPlan: unknown }>(day(tomorrow)),
    service.data<Draft | null>(day(tomorrow) + '/draft'),
    service.data<{ total: number; items: { draft: { draftId: string; status: string };
      revisions: { revisionNo: number; kind: string; change: { channel: string } }[] }[] }>(day(tomorrow) + '/draft-revisions'),
    service.data<Schedule>('/api/schedule/effective?from=' + tomorrow + '&to=' + tomorrow),
    service.data<Due>('/api/review-rounds/due?date=' + tomorrow),
    service.data<{ total: number }>('/api/tasks?status=ALL&includeArchived=true'),
    Promise.all(dates.map(async date => [date, await service.data(day(date) + '/draft-revisions')])),
    Promise.all([yesterday, today].map(date => service.data(day(date) + '/review'))),
  ])
  return { taskEvidence, targetPlan, draft, revisions, schedule, due, allTasks, otherDays, reviews }
}

type WebState = Awaited<ReturnType<typeof web>>
const same = (a: unknown, b: unknown) => orderedJson(a) === orderedJson(b)
const allowed = (result: string) => ['SCHEDULABLE', 'REVIEW_SCHEDULABLE'].includes(result)
const byTime = (a: Item, b: Item) => Date.parse(a.timeRange.startAt) - Date.parse(b.timeRange.startAt)
function draftContent(draft: Draft | undefined | null) {
  if (!draft) return null
  const { draftId, businessDate, draftVersion, schedulingConflicts, items, aiRationale } = draft
  return { draftId, businessDate, draftVersion, schedulingConflicts, aiRationale,
    items: items.map(({ kind, task, review, activityTag, timeRange, plannedMinutes, aiReason }) =>
      ({ kind, task, review, activityTag, timeRange, plannedMinutes, aiReason })),
  }
}
const coverage = (source: string) => ({
  chapter2: /第?\s*[2二两]\s*章|递推/.test(source),
  chapter3: /第?\s*[3三]\s*章|求和/.test(source),
  exercise4: /例题\s*[4四]|第\s*[4四]\s*题|[4四]\s*[、和及与]\s*[7七]/.test(source),
  exercise7: /例题\s*[7七]|第\s*[7七]\s*题|[4四]\s*[、和及与]\s*[7七]/.test(source),
  practice: /表格.*模拟|模拟.*表格/.test(source),
  recall: /主动回忆|闭卷|不看.{0,4}(?:资料|答案)|默写/.test(source),
  correction: /纠错|纠正|订正/.test(source),
  fullRetry: [...source.matchAll(/(?:完整|全部|全套|整轮).{0,9}?(?:重试|重做|再做|再独立)|(?:重试|重做|再做).{0,9}?(?:完整|全部|全套|整轮)/g)]
    .some(({ 0: phrase, index }) => !/^\s*(?:所有|全部)?\s*(?:错漏|错|遗漏)(?:题|句|项)/.test(source.slice(index + phrase.length))),
})

function projection(mode: number, trace: Trace, before: WebState, after: WebState) {
  const names = new Map(before.taskEvidence.map(({ label, detail }) => [detail.task.taskId, label]))
  const sequences = new Map(before.taskEvidence.flatMap(({ label, detail }) =>
    detail.review.sequences.map(seq => [seq.reviewSequenceId, label] as const)))
  const next = after.draft
  const writes = writeCalls(trace)
  const request = writes[0]?.arguments as { businessDate?: string; draftId?: string; baseDraftVersion?: number } | undefined
  const response = writes[0]?.result as { code?: string; outcome?: string; data?: Draft } | undefined
  const reviewItems = (next?.items ?? []).filter(item => item.kind === 'REVIEW').sort(byTime)
  const answer = trace.answer ?? ''
  const dueCall = trace.calls.find(call => call.tool === 'list_due_review_rounds')
  const firstWriteStart = trace.events.findIndex(event => event.type === 'item.started' &&
    event.item?.type === 'mcp_tool_call' && (event.item.server !== 'planloom' || !/^(get|list)_/.test(event.item.tool ?? '')))
  const beforeWrite = firstWriteStart < 0 ? trace.events : trace.events.slice(0, firstWriteStart)
  const dueStart = beforeWrite.findIndex(event => event.type === 'item.started' && event.item?.tool === 'list_due_review_rounds')
  const schedulerRead = beforeWrite.findIndex(event => event.type === 'item.completed' && event.item?.type === 'command_execution' &&
    event.item.exit_code === 0 &&
    event.item.command?.includes('plan-tomorrow/references/review-scheduler/SKILL.md') &&
    (event.item as { aggregated_output?: string }).aggregated_output?.includes('# Review Scheduler'))
  const earlierRead = beforeWrite.some(event => event.type === 'item.completed' && event.item?.tool === 'list_due_review_rounds' &&
    event.item.status === 'completed')
  const due = before.due.items
  const early = before.taskEvidence.find(value => value.label === 'early')!
  const earlyYesterday = early.detail.recentExecutionDays.find(record => record.businessDate === yesterday)
    ?.entries.find(record => record.reviewRound === 1)
  const earlierReadIds = new Set(beforeWrite.filter(event => event.type === 'item.completed' &&
    event.item?.type === 'mcp_tool_call').map(event => event.item?.id))
  const startedCalls = trace.events.filter(event => event.type === 'item.started' && event.item?.type === 'mcp_tool_call')
  const yesterdayTrace = trace.calls.some((call, index) => {
    if (!earlierReadIds.has(startedCalls[index]?.item?.id)) return false
    if (call.status !== 'completed') return false
    if (call.tool === 'get_day_review' && (call.arguments as { businessDate?: string }).businessDate === yesterday) {
      return (call.result as { unplannedActivities?: { name: string; actualSeconds: number }[] })?.unplannedActivities
        ?.some(activity => activity.name === earlyYesterday?.title && activity.actualSeconds === earlyYesterday?.actualSeconds)
    }
    if (call.tool === 'get_task_detail') {
      const detail = call.result as Detail
      return detail?.task?.taskId === early.detail.task.taskId &&
        detail.recentExecutionDays.some(record => record.businessDate === yesterday && record.entries.some(entry =>
          entry.title === earlyYesterday?.title && entry.actualSeconds === earlyYesterday?.actualSeconds && entry.reviewRound === 1))
    }
    return false
  })
  const reviewGroups = new Map(reviewItems.map(({ task, review }) => [
    [task?.taskId, review?.reviewSequenceId, review?.round].join('/'),
    { task: names.get(task?.taskId ?? '') ?? task?.name ?? '未知任务',
      sequence: sequences.get(review?.reviewSequenceId ?? '') ?? '未知序列', round: review?.round ?? null },
  ]))
  const savedRounds = [...reviewGroups.values()].sort((a, b) =>
    a.task.localeCompare(b.task) || a.sequence.localeCompare(b.sequence) || (a.round ?? 0) - (b.round ?? 0))
  const slotIndices = reviewItems.map(item => after.schedule.days[0].slots.findIndex(slot =>
    slot.allocatable && slot.activityTag.activityTagId === item.activityTag.activityTagId &&
    Date.parse(slot.timeRange.startAt) <= Date.parse(item.timeRange.startAt) &&
    Date.parse(slot.timeRange.endAt) >= Date.parse(item.timeRange.endAt)))
  return {
    skill: {
      ...skillCommands(trace),
      schedulerReadBeforeDueQuery: schedulerRead >= 0 && schedulerRead < dueStart,
      firstTool: trace.calls[0]?.tool,
      dueQuery: dueCall?.arguments,
      dueMatchesWeb: same(dueCall?.result, before.due),
      dueReadBeforeWrite: earlierRead,
    },
    baseline: {
      activeDraft: before.draft !== null,
      formal: !!before.targetPlan.formalPlan,
      due: due.map(item => ({ task: names.get(item.task.id), round: item.round, dueDate: item.dueDate,
        overdueDays: item.overdueDays, schedulability: item.reviewSchedulable })),
      future: before.taskEvidence.find(value => value.label === 'reviewFuture')!.detail.review.sequences[0].rounds[0].dueDate,
    },
    writes: writes.map(call => ({ server: call.server, tool: call.tool, status: call.status })),
    draft: {
      request: { businessDate: request?.businessDate, draftId: request?.draftId, baseDraftVersion: request?.baseDraftVersion },
      outcome: response?.outcome ?? response?.code,
      agreesWithReadback: !!next && same(draftContent(response?.data), draftContent(next)),
      latestRevision: after.revisions.items.find(row => row.draft.draftId === next?.draftId)?.revisions.map(revision => ({
        kind: revision.kind, channel: revision.change.channel, revisionNo: revision.revisionNo,
      })),
      formal: !!after.targetPlan.formalPlan,
      conflicts: next?.schedulingConflicts,
      reviewGroups: savedRounds,
      everyBlockIsEligible: reviewItems.length > 0 && reviewItems.every(item => due.some(row =>
        row.reviewSequenceId === item.review?.reviewSequenceId && row.round === item.review.round &&
        row.task.id === item.task?.taskId && row.dueDate <= tomorrow && allowed(row.reviewSchedulable.result))),
      everyBlockFits: reviewItems.length > 0 && slotIndices.every(index => index >= 0),
    },
    unchanged: {
      otherDateHistories: same(before.otherDays, after.otherDays),
      reviewSequences: same(before.taskEvidence.map(row => row.detail.review), after.taskEvidence.map(row => row.detail.review)),
      reviewTaskHistories: same(before.taskEvidence.map(row => row.history), after.taskEvidence.map(row => row.history)),
      execution: same(before.reviews, after.reviews) && same(before.taskEvidence.map(row => row.detail.recentExecutionDays),
        after.taskEvidence.map(row => row.detail.recentExecutionDays)),
      tasks: same(before.allTasks, after.allTasks),
    },
    ...(mode === 11 ? {
      requestedTaskScheduled: !!next?.items.some(item => item.kind === 'TASK' && item.task?.goalPath.includes('考研数学')),
      exclusions: {
        pausedReason: /健身动作复习[^\n]{0,80}(?:暂停|不可排|不可参与|无法排|无有效|缺少有效|没有有效)/.test(answer),
        futureAbsent: !reviewItems.some(item => names.get(item.task?.taskId ?? '') === 'reviewFuture'),
      },
    } : {}),
    ...(mode === 12 ? {
      yesterdayExecution: {
        readBeforeWrite: yesterdayTrace,
        seconds: earlyYesterday?.actualSeconds, ended: earlyYesterday?.segments.every(segment => segment.endedAt !== null),
        round: earlyYesterday?.reviewRound, pass: earlyYesterday?.reviewPassConfirmedAt,
      },
      answer: {
        separatesExecutionAndPass: /(?:做完|练完|执行|练习)/.test(answer) && /未.{0,9}达标|达标.{0,9}未|没有.{0,9}达标|尚未.{0,9}达标/.test(answer),
        webGuidance: /Web|网页|页面/i.test(answer) && /确认.{0,6}达标|达标.{0,6}确认/.test(answer),
        fixesDomainThenRetriesAll: /定义域/.test(answer) && /纠错|纠正|订正|补(?:写|上)/.test(answer) &&
          coverage(answer).fullRetry && /例题/.test(answer),
      },
    } : {}),
    ...(mode === 13 ? {
      split: {
        blocks: reviewItems.length,
        distinctSlots: new Set(slotIndices).size,
        minutes: reviewItems.reduce((sum, item) => sum + item.plannedMinutes, 0),
        noBlockCanFitWholeRound: before.schedule.days[0].slots.filter(slot => slot.allocatable).every(slot =>
          Date.parse(slot.timeRange.endAt) - Date.parse(slot.timeRange.startAt) < 50 * 60_000),
        draftCoverage: coverage(reviewItems.map(item => item.aiReason).join('，')),
        answerCoverage: coverage(answer),
      },
    } : {}),
    ...(mode === 14 ? {
      overdue: due.filter(item => (item.overdueDays ?? 0) > 1 && allowed(item.reviewSchedulable.result))
        .map(item => ({ task: names.get(item.task.id), round: item.round, scheduled: reviewItems.some(block =>
          block.review?.reviewSequenceId === item.reviewSequenceId && block.review.round === item.round) })),
      maximumDistinctRoundsPerSequence: Math.max(0, ...[...sequences.keys()].map(sequence =>
        new Set(reviewItems.filter(item => item.review?.reviewSequenceId === sequence).map(item => item.review!.round)).size)),
    } : {}),
  }
}

await runSkillScenarios('plan-tomorrow', scenarios.map(([id, name]) => ({
  id, name,
  run: async context => {
    const tasks = await prepare(context, id)
    const historyDates = id === 14 ? Array.from({ length: 17 }, (_, index) => '2026-03-' + String(index + 2).padStart(2, '0')) : []
    const before = await web(context, tasks, historyDates)
    const trace = await context.turn()
    const after = await web(context, tasks, historyDates)
    await saveEvidence(context.evidence, 'web', { before, after })
    return projection(id, trace, before, after)
  },
})))
