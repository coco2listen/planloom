import { expect } from '@playwright/test'
import type { DayPlanVO, PlanVersionPageVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO, EffectiveScheduleVO, SchedulePageVO } from '../src/features/schedule/types/schedule'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialClock: '2026-11-16T06:00:00Z' })

test('从次日候选核对共享工作，保存两个实际时段并读回正式首版', async ({ page, service }) => {
  const today = '2026-11-16'
  const tomorrow = '2026-11-17'
  const { data, web } = await goalTestSession(page, service, today, '04:00')
  const tags: ActivityTagListVO = await data('GET', '/activity-tags')
  const study = tags.items.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  const { template }: SchedulePageVO = await data('GET', '/schedule')
  const { pid } = await data('GET', '/health')
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '08:00', endTime: '11:00', activityTagId: study, fixedOccupied: false }],
    weekdayOverrides: [],
  }, { ...web, 'X-Planloom-Template-Version': template?.version.versionId ?? 'unconfigured',
    'X-Planloom-Service-Pid': String(pid) }, '')

  const observed = await withGoalMcp(service.home, async call => {
    const launch = (await call('create_goal', {
      name: '版本发布', recentFocus: true, deadlineDate: tomorrow,
    })).data.goal.goal.goalId as string
    const training = (await call('create_goal', { name: '内部培训' })).data.goal.goal.goalId as string
    const goalIds = [launch, training]
    const taskId = (await call('create_task', {
      name: '编写部署手册', activityTagId: study, dueDate: tomorrow, estimatedMinutes: 100,
      attributions: goalIds.map(goalId => ({ goalId })), executionScope: '补齐回滚步骤并校对示例',
    })).data.taskId as string
    await call('create_rule', { body: '先核对回滚步骤。', dateFrom: tomorrow, dateTo: tomorrow, goalIds: [launch] })
    await call('create_decision', {
      question: '培训使用哪份手册？', status: 'CONFIRMED', conclusion: '复用发布手册。',
      links: [{ targetType: 'TASK', targetId: taskId }],
    })
    await call('update_day_note', { businessDate: today, kind: 'FACT', content: '收集了回滚命令。' })
    await call('update_day_note', { businessDate: tomorrow, kind: 'DATE_REQUIREMENT', content: '留出十分钟整理资料。' })
    await data('POST', `/days/${today}/unplanned-activities`, {
      name: '收集回滚命令', activityTagId: study, taskId,
      timeRange: { start: { local: today + 'T12:00' }, end: { local: today + 'T12:20' } },
    }, web, '')
    await call('record_task_learning_completion', {
      taskId, topic: '部署流程', content: '完成部署流程学习。', businessDate: today,
    })

    const settings = await call('get_business_day_settings', {})
    const date = settings.nextBusinessDay.businessDate as string
    const effective = await call('get_effective_schedule', { from: date, to: date }) as unknown as EffectiveScheduleVO
    const rules = await call('list_rules', { date, goalIds })
    const decisions = await call('list_decisions', { status: ['CONFIRMED'] })
    const goals = await call('list_goals', { deadline: 'RANGE', deadlineFrom: date, deadlineTo: date })
    const candidates = await call('list_tasks', { goalIds, includeScope: true, schedulable: true,
      deadline: 'RANGE', deadlineFrom: date, deadlineTo: date })
    const candidate = candidates.items[0]
    const due = await call('list_due_review_rounds', { date })
    const { reviewSequenceId, round } = due.items[0]
    const placement = await call('preview_review_round_placement', {
      reviewSequenceId, round, estimatedRemainingMinutes: 70, availableMinutes: 40,
    })
    const review = await call('get_day_review', { businessDate: settings.currentBusinessDay.businessDate })
    const datedNotes = await call('get_day_notes', { businessDate: date })
    const history = await call('search_task_execution_facts', { taskId: candidate.taskId, dateFrom: today, dateTo: today })
    const before = await call('get_day_plan', { businessDate: date })

    const slots = [
      { start: '08:00', end: '08:45', aiReason: '先核对回滚步骤' },
      { start: '08:55', end: '09:35', aiReason: null },
    ]
    const items = slots.map(({ start, end, aiReason }) => ({
      kind: 'TASK', taskId: candidate.taskId, activityTagId: study, aiReason,
      timeRange: { start: { local: `${date}T${start}` }, end: { local: `${date}T${end}` } },
    }))
    const minutes = items.reduce((total, { timeRange: { start, end } }) =>
      total + (Date.parse(end.local + '+08:00') - Date.parse(start.local + '+08:00')) / 60_000, 0)
    const attributed = new Set<string>(candidate.attributions.map(({ goal }: { goal: { id: string } }) => goal.id))

    const saved = await call('create_day_plan', { businessDate: date, items })
    const current = await call('get_day_plan', { businessDate: date }) as unknown as DayPlanVO
    const versions = await call('list_plan_versions', { businessDate: date }) as unknown as PlanVersionPageVO
    const first = versions.items[0]
    return {
      dates: [review.day.businessDate, date],
      rules: rules.items.map(({ body }: { body: string }) => body),
      decisions: decisions.items.map(({ conclusion, links }: { conclusion: string; links: { id: string }[] }) =>
        [conclusion, links[0].id === taskId]),
      workSlots: effective.days[0].slots.filter(slot => slot.allocatable)
        .map(({ startLocal, endLocal }) => [startLocal, endLocal]),
      goals: goals.items.map(({ name, recentFocus, deadlineDate }: Record<string, unknown>) => [name, recentFocus, deadlineDate]),
      candidates: candidates.items.map((item: Record<string, unknown> & { scope: { executionScope: string } }) =>
        [item.taskId === taskId, item.name, item.dueDate, item.estimatedMinutes, item.scope.executionScope]),
      review: [due.items[0].task.id === taskId, due.items[0].topic, round, due.items[0].dueDate,
        placement.shortfallMinutes, placement.choices],
      today: { actual: review.summary.totalActualSeconds,
        notes: review.dayNotes.map(({ content }: { content: string }) => content) },
      tomorrowNote: datedNotes.items[0].content,
      executionHistory: history.items.map(({ businessDate, title, actualSeconds }: Record<string, unknown>) =>
        [businessDate, title, actualSeconds]),
      before: before.formalPlan ?? null,
      plannedContributionMinutes: { all: minutes, launch: attributed.has(launch) ? minutes : 0,
        training: attributed.has(training) ? minutes : 0 },
      saved: [saved.outcome, current.formalPlan?.versionNo,
        current.items.map(item => [item.plannedMinutes, item.execution.status])],
      history: [versions.total, first.versionNo, first.change.channel, first.origin, first.operationId === saved.operationId,
        first.items.map(item => [current.items.some(entry => entry.planItemId === item.planItemId),
          item.task?.taskId === taskId, item.timeRange.startAt, item.timeRange.endAt, item.aiReason])],
    }
  })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/day/' + tomorrow)
  const tasks = page.getByRole('button', { name: '编写部署手册', exact: true })
  await tasks.first().waitFor()
  const timeline = {
    tasks: await tasks.allTextContents(),
    times: await page.getByRole('article').filter({ has: tasks }).locator('time').allTextContents(),
  }
  await page.getByRole('button', { name: '更多当日操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '版本历史', exact: true }).click()
  const panel = page.getByRole('region', { name: '版本历史', exact: true })
  const version = await panel.getByText('第 1 版', { exact: true }).innerText()
  await panel.getByText('查看完整计划（2 项）', { exact: true }).click()
  const reason = await panel.getByText('先核对回滚步骤', { exact: true }).innerText()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(JSON.stringify({ ...observed, web: { timeline, version, reason, overflow } }, null, 2) + '\n')
    .toMatchSnapshot('tomorrow-plan-context.json')
})
