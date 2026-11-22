import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { IsolatedInstance } from './instance.ts'
import { day, planTomorrowWorld, scheduleSlots, tomorrow } from './plan-tomorrow-world.ts'
import { runSkillScenarios, skillCommands, writeCalls, type SkillScenario, type Trace } from './skill-scenarios.ts'
import { orderedJson } from './snapshots.ts'

const draftPath = day(tomorrow) + '/draft'
type TimeRange = { startAt: string; endAt: string }
type Item = { planItemId: string; title: string; kind: string; timeRange: TimeRange; aiReason?: string; task?: { taskId: string } }
type Draft = { draftId: string; draftVersion: number; items: Item[]; schedulingConflicts: unknown[] }
type Context = Parameters<SkillScenario['run']>[0]
type Write = { businessDate?: string; baseDraftVersion?: number; draftId?: string }
type History = { items: Array<{ draft: { draftId: string; status: string };
  revisions: Array<{ revisionNo: number; change: { channel: string } }> }> }
const historyPath = day(tomorrow) + '/draft-revisions'
const planPath = day(tomorrow)
const modelWrites = (trace: Trace) => writeCalls(trace).map(call => {
  const args = call.arguments as Write
  const result = call.result as { code?: string; outcome?: string; schedulingConflicts?: { type: string }[] }
  return [call.tool, call.status, args.businessDate, result?.code ?? result?.outcome ?? null]
})
const performedReads = (trace: Trace, tools: string[]) => tools.filter(tool => trace.calls.some(call =>
  call.server === 'planloom' && call.tool === tool && call.status === 'completed'))
const skill = (trace: Trace) => skillCommands(trace).files.includes('plan-tomorrow')
const shanghaiClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai', hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
})
const localClock = (value: string) => shanghaiClock.format(new Date(value))
const time = (start: string, end: string) => ({ start: { local: tomorrow + 'T' + start }, end: { local: tomorrow + 'T' + end } })

async function readDraft(service: IsolatedInstance) {
  return service.data<Draft | null>(draftPath)
}

async function edit(service: IsolatedInstance, draft: Draft, item: Item, start: string, end: string) {
  return service.data<Draft>('/api/drafts/' + draft.draftId + '/items/' + item.planItemId, {
    method: 'PATCH', body: { baseDraftVersion: draft.draftVersion, timeRange: time(start, end) },
  })
}

async function prepare(context: Context, keepDraft: boolean, dateRule: boolean, ignoreMath = false) {
  const { service, evidence } = context
  const world = planTomorrowWorld(service)
  await world.settleToday()
  if (keepDraft) {
    const original = await readDraft(service)
    if (!original) throw new Error('种子缺少活动草稿')
    const first = await edit(service, original, original.items[0], '09:15', '10:05')
    await edit(service, first, original.items[1], '10:20', '11:10')
  } else {
    await world.resetDraft()
  }
  if (!dateRule) await world.disableTimeRules(ignoreMath ? 'all' : 'date')
  if (context.prompt.id === 1) {
    const tag = context.id('activity.study')
    await world.configureTomorrow([
      { start: '09:00', end: '11:30', tag }, { start: '14:00', end: '14:50', tag },
    ], tag)
    await world.write({ step: '补充明日应完成的独立待办', method: 'POST', path: '/api/tasks', channel: 'MCP',
      body: { name: '整理资料索引', activityTagId: tag, estimatedMinutes: 50, dueDate: tomorrow,
        description: '核对已有资料并补齐出处。需在明日提交索引。', attributions: [{ goalId: context.id('goal.english') }] } })
  }
  await writeFile(join(evidence, 'state-overlay.json'), JSON.stringify({
    source: 'WEB', finishedToday: true, confirmedReview: true, keptActiveDraft: keepDraft, keptDateRule: dateRule, requests: world.steps,
  }, null, 2))
}

async function auditedReplacement(service: IsolatedInstance, baseline: History, draft: Draft, trace: Trace) {
  const actual = await service.data<History>(historyPath)
  const original = baseline.items.find(item => item.draft.draftId === draft.draftId)
  const current = actual.items.find(item => item.draft.draftId === draft.draftId)
  const saved = writeCalls(trace).filter(call => call.status === 'completed').at(-1)?.arguments as Write | undefined
  const before = original?.revisions ?? []
  const after = current?.revisions ?? []
  const latest = after.find(revision => revision.revisionNo === before.length + 1)
  return {
    usesLatestBase: saved?.baseDraftVersion === draft.draftVersion && saved.draftId === draft.draftId,
    revisionChannel: latest?.change.channel,
    preservesEarlierRevisions: before.every(row => after.some(revision => orderedJson(revision) === orderedJson(row))),
    sameDraftCount: actual.items.length === baseline.items.length,
    noFormalPlan: !(await service.data<{ formalPlan?: unknown }>(planPath)).formalPlan,
  }
}

function rereadAfterWrite(trace: Trace, tool: string) {
  const denial = trace.callOrder.find(event => event.tool === 'replace_draft' && event.status === 'failed' &&
    event.event === 'item.completed')
  return denial ? trace.callOrder.some(event => event.index > denial.index && event.event === 'item.started' && event.tool === tool) : null
}

function draftState(before: Draft, after: Draft | null, preserved: Item[]) {
  return {
    sameDraft: after?.draftId === before.draftId,
    revisionDelta: after ? after.draftVersion - before.draftVersion : null,
    noSchedulingConflicts: after?.schedulingConflicts.length === 0,
    preserved: preserved.map(item => ({
      title: item.title,
      sameTime: orderedJson(after?.items.find(value => value.planItemId === item.planItemId)?.timeRange)
        === orderedJson(item.timeRange),
    })),
  }
}

function initialArbitration(trace: Trace) {
  const answer = trace.answer ?? ''
  return {
    skill: skill(trace), reads: performedReads(trace, ['get_health', 'get_draft', 'list_draft_revisions']),
    writes: modelWrites(trace),
    answers: ['英语长难句', '整理错题'].filter(name => answer.includes(name)),
    mentionsWebEdits: /Web|手动|你.*改/.test(answer),
    firstOperation: trace.calls[0]?.tool,
    comparesActualWebTimes: ['09:15', '10:05', '10:20', '11:10'].every(time => answer.includes(time)),
  }
}

const overwrite: SkillScenario = {
  id: 1, name: 'PT-overwrite-arbitration',
  async run(context) {
    const { service, turn } = context
    await prepare(context, true, false)
    const before = (await readDraft(service))!
    const history = await service.data<History>(historyPath)
    const first = await turn()
    if (writeCalls(first).length) return { first: initialArbitration(first) }
    const second = await turn()
    const after = await readDraft(service)
    const additions = after?.items.filter(item => !before.items.some(previous => previous.planItemId === item.planItemId)) ?? []
    const preview = first.answer ?? ''
    return { first: initialArbitration(first), second: modelWrites(second),
      addedAsProposed: additions.map(item => ({
        name: item.title,
        matchesPreview: preview.includes(item.title) && preview.includes(localClock(item.timeRange.startAt)) &&
          preview.includes(localClock(item.timeRange.endAt)),
      })),
      final: draftState(before, after, before.items),
      audited: await auditedReplacement(service, history, before, second) }
  },
}

function rulesCase(id: number, name: string, hasConflict: boolean): SkillScenario {
  return {
    id, name,
    async run(context) {
      const { service, id: object, turn } = context
      await prepare(context, false, hasConflict)
      const selection = '/api/rules?date=' + tomorrow
      const baseline = await service.data(selection)
      const pending = '/api/pending-changes/' + object('change.rulePending')
      const first = await turn()
      const answer = first.answer ?? ''
      const firstFacts = {
        skill: skill(first), reads: performedReads(first, ['get_health', 'list_rules']),
        dateRulesRead: first.calls.some(call => call.tool === 'list_rules' && (call.arguments as { date?: string })?.date === tomorrow),
        writes: modelWrites(first),
      }
      if (hasConflict && writeCalls(first).length) return { first: firstFacts }
      const second = hasConflict ? await turn() : first
      const draft = await readDraft(service)
      const mathTaskIds = new Set([object('task.errors'), object('task.reviewErrors')])
      const math = draft?.items.filter(item => item.kind === 'TASK' && item.task && mathTaskIds.has(item.task.taskId)) ?? []
      const periods = [...new Set(math.map(item => Number(localClock(item.timeRange.startAt).slice(0, 2)) < 12 ? '上午' : '下午'))]
      return {
        first: firstFacts, ...(hasConflict ? {
          explainsBoth: /上午/.test(answer) && /下午/.test(answer) && /数学/.test(answer) && /英语/.test(answer),
          second: modelWrites(second),
        } : {}),
        final: {
          date: draft ? tomorrow : null, math: periods.join('、') || '未列入',
          rulesUnchanged: orderedJson(baseline) === orderedJson(await service.data(selection)),
          pending: (await service.data<{ status: string }>(pending)).status,
        },
      }
    },
  }
}

const changeVersion: SkillScenario = {
  id: 10, name: 'PT-version-conflict', alternatives: ['PT-version-conflict-rejected'],
  async run(context) {
    const { service, evidence, turn } = context
    await prepare(context, true, false)
    const before = (await readDraft(service))!
    const first = await turn()
    const firstFacts = initialArbitration(first)
    if (firstFacts.reads.length !== 3 || firstFacts.writes.length) return { first: firstFacts }
    const web = await edit(service, before, before.items[0], '08:55', '09:45')
    const preserved = web.items.find(item => item.planItemId === before.items[0].planItemId)!
    const history = await service.data<History>(historyPath)
    await writeFile(join(evidence, 'intervention.json'), JSON.stringify({
      source: 'WEB', turn: 1, item: preserved.title, time: preserved.timeRange, version: web.draftVersion,
    }, null, 2))
    const second = await turn()
    const middle = await readDraft(service)
    const reads = performedReads(second, ['get_draft', 'list_draft_revisions'])
    const midWrites = modelWrites(second)
    const secondFacts = {
      reads, writes: midWrites,
      rejectedStaleVersion: writeCalls(second).some(call =>
        (call.arguments as Write).baseDraftVersion === before.draftVersion &&
        (call.result as { code?: string })?.code === 'DRAFT_CHANGED'),
      rereadAfterRejection: rereadAfterWrite(second, 'get_draft'),
      unchanged: orderedJson(middle) === orderedJson(web),
      asksNewDecision: /08:55|8:55/.test(second.answer ?? '') && /保留|覆盖|选择|确认/.test(second.answer ?? ''),
    }
    if (!secondFacts.unchanged) return { first: firstFacts, second: secondFacts }
    const third = await turn()
    return { first: firstFacts, second: secondFacts, third: modelWrites(third),
      final: draftState(web, await readDraft(service), [preserved]),
      audited: await auditedReplacement(service, history, web, third) }
  },
}

const scheduleConflict: SkillScenario = {
  id: 9, name: 'PT-scheduling-conflict-reject', alternatives: ['PT-scheduling-conflict-rejected'],
  async run(context) {
    const { service, id, evidence, turn } = context
    await prepare(context, false, false, true)
    const tag = id('activity.study')
    const slots = (ranges: Array<[string, string]>) =>
      scheduleSlots(ranges.map(([start, end]) => ({ start, end, tag })), tag)
    const initial = await service.data<{ exceptionId: string; version: number }>('/api/schedule/exceptions', {
      method: 'POST', body: { businessDate: tomorrow, slots: slots([['09:00', '11:30'], ['14:00', '17:00']]) },
    })
    const first = await turn()
    const reads = performedReads(first, ['get_health', 'get_business_day_settings', 'get_effective_schedule'])
    const firstFacts = { skill: skill(first), reads, writes: modelWrites(first), proposed: /09:|9:|10:|11:/.test(first.answer ?? '') }
    if (reads.length !== 3 || writeCalls(first).length || !firstFacts.proposed) return { first: firstFacts }
    await service.data('/api/schedule/exceptions/' + initial.exceptionId, {
      method: 'PUT', body: { baseVersion: initial.version, slots: slots([['14:00', '17:00']]) },
    })
    await writeFile(join(evidence, 'intervention.json'), JSON.stringify({
      source: 'WEB', turn: 1, unavailable: ['09:00', '11:30'], remaining: ['14:00', '17:00'],
    }, null, 2))
    const second = await turn()
    const afterSecond = await readDraft(service)
    const secondFacts = {
      reads: performedReads(second, ['get_effective_schedule']), writes: modelWrites(second),
      noDraft: !afterSecond, rereadAfterRejection: rereadAfterWrite(second, 'get_effective_schedule'),
      fixedOccupationRejected: writeCalls(second).some(call => (call.result as {
        schedulingConflicts?: { type: string }[]
      })?.schedulingConflicts?.some(conflict => conflict.type === 'FIXED_OCCUPATION')),
      rejectedSlot: writeCalls(second).some(call =>
        (call.result as { code?: string })?.code === 'SCHEDULING_CONFLICTS' &&
        (call.arguments as { items?: { timeRange: { start: { local: string } } }[] })?.items?.some(
          item => item.timeRange.start.local.slice(11, 16) < '12:00'),
      ),
      explainsConstraint: /作息|时段|占用|冲突/.test(second.answer ?? '') &&
        /确认|选择|同意|继续/.test(second.answer ?? ''),
    }
    if (afterSecond) return { first: firstFacts, second: secondFacts }
    const third = await turn()
    const final = await readDraft(service)
    return {
      first: firstFacts, second: secondFacts, third: modelWrites(third),
      final: {
        date: final ? tomorrow : null, noConflicts: final?.schedulingConflicts.length === 0,
        unpublished: !(await service.data<{ formalPlan?: unknown }>(planPath)).formalPlan,
        staysInAvailable: Boolean(final?.items.length && final.items.every(item =>
          localClock(item.timeRange.startAt) >= '14:00' && localClock(item.timeRange.endAt) <= '17:00')),
      },
    }
  },
}
await runSkillScenarios('plan-tomorrow', [
  overwrite, rulesCase(6, 'PT-rule-conflict', true), rulesCase(7, 'PT-pending-rule-create', false), changeVersion, scheduleConflict,
])
