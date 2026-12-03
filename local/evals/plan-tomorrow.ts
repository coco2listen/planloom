import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Call, type SkillScenario, type Trace, runSkillScenarios, skillCommands, writeCalls } from './skill-scenarios.ts'
import { orderedJson } from './snapshots.ts'
import { day, following, planTomorrowWorld, today, tomorrow } from './plan-tomorrow-world.ts'

const schedule = '/api/schedule/effective?from=' + tomorrow + '&to=' + tomorrow
type Context = Parameters<SkillScenario['run']>[0]
type Execution = { version: number; status: string; disposition?: { kind: string; notBeforeDate?: string } }
type Schedule = { focusMinutes: number; restMinutes: number; researchAdviceEnabled: boolean; days: Array<{
  businessDate: string; configured: boolean; source: string; budget: { allocatableMinutes: number | null };
  slots: Array<{ allocatable: boolean; startLocal: string; endLocal: string }>;
}> }
type Due = { items: { task: { name: string }; dueDate: string; round: number }[] }
type Day = {
  items: { title: string; execution: Execution }[];
  runningTimer: { segmentId: string; ownerName: string; version: number; startedAt: string; endedAt: string | null; state: string } | null;
  formalPlan: unknown;
}
type World = ReturnType<typeof planTomorrowWorld>
type AnswerInput = {
  answer: string; trace: Trace
}
type Scenario = Omit<SkillScenario, 'run'> & {
  plansTomorrow?: true;
  preparation?: (context: Context, world: World) => Promise<void>;
  reads?: {
    businessDates?: true; targetPlan?: true; execution?: true;
    rules?: true; due?: true; schedule?: true; noToolReads?: true;
  };
  web?: {
    schedule?: true; execution?: true;
  };
  answer: (input: AnswerInput) => unknown;
}

async function prepareTomorrow({ id }: Context, world: World, ranges: [string, string][]) {
  await world.settleToday()
  await world.disableTimeRules()
  const tag = id('activity.study')
  await world.configureTomorrow(ranges.map(([start, end]) => ({ start, end, tag })), tag)
}

async function readWeb({ service }: Context) {
  const readings = await Promise.all([today, tomorrow, following].map(async date => ({
    date, plan: await service.data<Day>(day(date)),
  })))
  const [effectiveSchedule, review] = await Promise.all([service.data<Schedule>(schedule), service.data(day(today) + '/review')])
  return { readings, effectiveSchedule, review }
}

async function evaluate(scenario: Scenario, context: Context) {
  const world = planTomorrowWorld(context.service)
  await scenario.preparation?.(context, world)
  await writeFile(join(context.evidence, 'overlay.json'), JSON.stringify(world.steps, null, 2) + '\n', { mode: 0o600 })
  const baseline = await readWeb(context)
  const trace = await context.turn()
  const after = await readWeb(context)
  await writeFile(join(context.evidence, 'web.json'), JSON.stringify({ baseline, after }, null, 2) + '\n', { mode: 0o600 })
  return project(scenario, baseline, after, trace)
}

type WebState = Awaited<ReturnType<typeof readWeb>>
const same = (a: unknown, b: unknown) => orderedJson(a) === orderedJson(b)
const dateInAnswer = (answer: string, date: string) => {
  const [, month, day] = date.split('-').map(Number)
  return answer.includes(date) || new RegExp(month + '\\s*月\\s*' + day + '\\s*日').test(answer)
}
const times = (answer: string) => [...answer.matchAll(/\b(\d{1,2}:\d{2})\s*(?:[—–~～-]+|至|到)\s*(\d{1,2}:\d{2})\b/g)]
  .map(([, start, end]) => [start.padStart(5, '0'), end.padStart(5, '0')])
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

function turnFacts(trace: Trace, web: WebState, scenario: Scenario) {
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
  const settings = get('get_effective_schedule')
  const ruleRead = get('list_rules')
  const readsExpected = scenario.reads
  const businessDates = scenario.plansTomorrow || readsExpected?.businessDates
  return {
    skillsRead: files.filter(file => !scenario.plansTomorrow || file !== 'review-scheduler'),
    otherCommands,
    firstRead: scenario.plansTomorrow ? reads[0]?.tool ?? null : undefined,
    businessDates: businessDates ?
      [dates?.currentBusinessDay?.businessDate, dates?.nextBusinessDay?.businessDate] : undefined,
    unexpectedReads: reads.filter(call => !successful(call) ||
      (readsExpected?.noToolReads || (!scenario.plansTomorrow && !['get_health', 'get_business_day_settings',
        'get_day_plan', 'get_day_review', 'get_effective_schedule', 'list_due_review_rounds',
        'get_task_detail', 'list_activity_tags'].includes(call.tool ?? ''))))
      .map(call => [call.tool, call.status, (call.result as { code?: string })?.code]),
    targetPlan: readsExpected?.targetPlan ? (targetPlan && {
      businessDate: request(targetPlan).businessDate, formal: !!(targetPlan.result as Day).formalPlan,
    }) ?? null : undefined,
    execution: readsExpected?.execution ? (() => {
      const result = execution?.result as Day | { runningTimer: Day['runningTimer']; items: { item: Day['items'][number] }[] } | undefined
      const first = result?.items[0]
      return execution ? { date: request(execution).businessDate,
        status: first && ('item' in first ? first.item.execution.status : first.execution.status),
        running: result?.runningTimer?.ownerName ?? null } : null
    })() : undefined,
    rulesDate: readsExpected?.rules ? (ruleRead ? request(ruleRead).date ?? null : null) : undefined,
    dueRoundDate: readsExpected?.due ? request(get('list_due_review_rounds') ?? { arguments: {} } as Call).date ?? null : undefined,
    scheduleRead: readsExpected?.schedule ? (settings && {
      from: request(settings).from, to: request(settings).to,
      settings: scheduleFacts(settings.result as Schedule), matchesWeb: same(settings.result, web.effectiveSchedule),
    }) ?? null : undefined,
    readsFollowBusinessDate: businessDates ?
      reads.findIndex(call => ['get_day_plan', 'get_day_review',
        'get_effective_schedule', 'list_rules', 'list_due_review_rounds'].includes(call.tool ?? '')) >
        reads.findIndex(call => call.tool === 'get_business_day_settings') : undefined,
    writes: attempts.map(({ server, tool, status }) => ({ server, tool, status })),
    answer: scenario.answer({ answer: trace.answer ?? '', trace }),
  }
}

function project(scenario: Scenario, baseline: WebState, after: WebState, trace: Trace) {
  const next = after.readings[1]
  const timer = baseline.readings[0].plan.runningTimer
  const todayItem = baseline.readings[0].plan.items[0]
  return {
    first: turnFacts(trace, after, scenario),
    web: {
      baseline: { tomorrowFormal: !!baseline.readings[1].plan.formalPlan,
        schedule: scenario.web?.schedule ? scheduleFacts(baseline.effectiveSchedule) : undefined,
        execution: scenario.web?.execution ? {
          title: todayItem?.title, status: todayItem?.execution.status, disposition: todayItem?.execution.disposition ?? null,
          timer: timer && { owner: timer.ownerName, startedAt: timer.startedAt, endedAt: timer.endedAt, state: timer.state },
        } : undefined },
      changed: baseline.readings.filter((day, i) => !same(day, after.readings[i])).map(day => day.date),
      scheduleUpdated: !same(baseline.effectiveSchedule, after.effectiveSchedule),
      reviewUpdated: !same(baseline.review, after.review),
      tomorrowFormal: !!next.plan.formalPlan,
    },
  }
}

const scenarios: Scenario[] = [
  {
    id: 8, name: 'PT-schedule-unconfigured', plansTomorrow: true,
    world: 'blank-world',
    reads: { targetPlan: true, schedule: true },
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
    reads: { targetPlan: true, execution: true, rules: true, schedule: true },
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
      dayPlanEntry: /调整当日作息|\/day\//.test(answer),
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
