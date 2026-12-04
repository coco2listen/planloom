import { randomUUID } from 'node:crypto'
import { openDayExecution } from './day-plan-interactions'
import { expect } from '@playwright/test'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'
import { test } from './isolated-server'
import type { ReviewSequence } from '../src/features/repetition/types/repetition'

test.use({ initialClock: '2026-11-16T04:00:00Z' })

test('确认多个实际覆盖范围共用一次投入，失败和撤销保持整组一致', async ({ page, service }, info) => {
  const { createTask, data, mcp, request } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: 'Redis 学习', executionScope: '持久化和集群' })
  const path = '/tasks/' + taskId
  const learning = { businessDate: '2026-11-16', content: '已学完' }
  const whole = await data('PUT', path + '/learning-completion', learning, mcp)
  const topic = await data('PUT', path + '/learning-completion', { ...learning, topic: '持久化' }, mcp)
  const wholePath = '/review-sequences/' + whole.reviewSequenceId + '/rounds/1/pass'
  const topicPath = '/review-sequences/' + topic.reviewSequenceId + '/rounds/1/pass'
  const { items: tags } = await data('GET', '/activity-tags')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
  await service.setClock('2026-11-17T05:00:00Z')
  const carrier = await data('POST', '/days/2026-11-17/unplanned-activities', {
    taskId, activityTagId, name: '主动回忆持久化与集群',
    review: { reviewSequenceId: whole.reviewSequenceId, round: 1 },
    timeRange: { start: { local: '2026-11-17T11:00' }, end: { local: '2026-11-17T11:40' } },
  })
  const activityPath = '/unplanned-activities/' + carrier.unplannedActivityId
  const additional = { reviewSequenceId: topic.reviewSequenceId, round: 1, baseVersion: topic.version }
  const body = { carrier: { unplannedActivityId: carrier.unplannedActivityId }, baseVersion: whole.version }
  const coverage = { ...body, additionalCoverage: [additional] }
  const outcomes = async () => (await data('GET', path)).review.sequences.map((sequence: ReviewSequence) => [
    sequence.learningCompletion?.topic ?? '整项', sequence.rounds[0].passBusinessDate, sequence.rounds[1].dueDate,
  ]).sort()
  const denied = await request('POST', wholePath, coverage, mcp)
  const invalid = await request('POST', wholePath, { ...body, additionalCoverage: [{ ...additional, baseVersion: 1 }] })
  const afterInvalid = await outcomes()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/day/2026-11-17')
  await page.getByRole('button', { name: '主动回忆持久化与集群', exact: true }).click()
  await openDayExecution(page)
  await page.getByRole('button', { name: '确认复习达标', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认复习达标' })
  const selector = dialog.getByRole('checkbox', { name: /持久化/ })
  await selector.waitFor()
  const defaultChecked = await selector.isChecked()
  await selector.check()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await dialog.screenshot({ path: info.outputPath('review-coverage-390.png') })
  const submitted = page.waitForResponse(response => response.url().endsWith(wholePath) && response.request().method() === 'POST')
  await dialog.getByRole('button', { name: '确认达标', exact: true }).click()
  const response = await submitted
  const written = await response.json()
  await dialog.waitFor({ state: 'hidden' })
  const key = (await response.request().allHeaders())['idempotency-key']
  const receipt = await data('POST', wholePath + '/result', coverage, undefined, key)
  const afterConfirmation = await outcomes()
  const { stats, due, history, detail } = await withGoalMcp(service.home, async call => ({
    stats: await call('get_stats', { period: 'DAY', anchor: '2026-11-17' }),
    due: await call('list_due_review_rounds', { date: '2026-11-17' }),
    history: await call('list_entity_history', { entityType: 'TASK', entityId: taskId }),
    detail: await call('get_task_detail', { taskId }),
  }))
  const confirmation = history.items.find((entry: { operationType: string }) => entry.operationType === 'CONFIRM_REVIEW_PASS')
  const covered = confirmation?.changes.filter((change: { field: string }) => change.field === 'REVIEW_PASS')
  const investments = detail.review.sequences.flatMap((source: ReviewSequence) => source.rounds[0].investments ?? [])
  const deletePreview = await data('POST', activityPath + '/deletion-preview')
  const blocked = await request('POST', activityPath + '/void', { baseVersion: carrier.version })
  // 从其中一个次要范围撤销同一次实际确认。
  const undone = await request('POST', topicPath + '/undo', { baseVersion: topic.version + 1 })
  const afterUndo = await outcomes()
  const unlocked = await data('POST', activityPath + '/deletion-preview')

  const topicCarrier = await data('POST', '/days/2026-11-17/unplanned-activities', {
    taskId, activityTagId, name: '仅回忆持久化', review: { reviewSequenceId: topic.reviewSequenceId, round: 1 },
  })
  await data('POST', topicPath, { baseVersion: topic.version + 2, carrier: { unplannedActivityId: topicCarrier.unplannedActivityId } })
  const afterTopicOnly = await outcomes()

  expect(JSON.stringify({
    denied: [denied.status, denied.body.code], invalid: [invalid.status, invalid.body.code], afterInvalid,
    confirmed: [response.status(), written.code], browser: { defaultChecked, overflow },
    receipt: receipt.committed, afterConfirmation,
    due: due.total, history: covered?.length ?? 0,
    sameCarrier: covered?.every((change: { newValue: { reviewPass: { carrier: { id: string } } } }) =>
      change.newValue.reviewPass.carrier.id === carrier.unplannedActivityId) ?? false,
    statistics: [stats.measures.totalActualSeconds, stats.measures.recordedSegmentCount],
    sharedInvestments: [investments.length, new Set(investments.map(fact => fact.segmentId)).size],
    deletion: [deletePreview.blockedReasons, unlocked.blockedReasons, unlocked.revokedReviewPassCount],
    blocked: [blocked.status, blocked.body.code], undone: [undone.status, undone.body.code], afterUndo, afterTopicOnly,
  }, null, 2) + '\n').toMatchSnapshot('review-coverage.json')
})

test('次日受限可暂缓或排一段，分段轮次按末段实际结束的业务日推进', async ({ page, service }) => {
  const { createTask, data, mcp, request } = await goalTestSession(page, service, '2026-11-16', '04:00')
  const taskId = await createTask({ name: 'Redis 学习', executionScope: '持久化和集群' })
  const path = '/tasks/' + taskId
  const learning = { businessDate: '2026-11-16', content: '已学完' }
  const sequence = await data('PUT', path + '/learning-completion', learning, mcp)
  const deferred = await data('PUT', path + '/learning-completion', { ...learning, topic: '持久化' }, mcp)
  const review = { reviewSequenceId: sequence.reviewSequenceId, round: 1 }
  const confirmPath = '/review-sequences/' + sequence.reviewSequenceId + '/rounds/1/pass'
  const { items: tags } = await data('GET', '/activity-tags')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const projectPlacement = ({ reviewSequenceId: _, ...placement }: Record<string, any>) => placement
  const preview = (call: Parameters<Parameters<typeof withGoalMcp>[1]>[0], planned: typeof review, required: number, available: number) =>
    call('preview_review_round_placement', {
      ...planned, estimatedRemainingMinutes: required, availableMinutes: available,
    }).then(projectPlacement)
  const place = (call: Parameters<Parameters<typeof withGoalMcp>[1]>[0], businessDate: string, minutes: number) =>
    call('create_day_plan', { businessDate, requestId: randomUUID(), items: [{
      kind: 'REVIEW', taskId, activityTagId, aiReason: null, review,
      timeRange: { start: { local: businessDate + 'T09:00' }, end: { local: businessDate + 'T09:' + minutes } },
    }] })
  const choices = await withGoalMcp(service.home, async call => {
    const split = await preview(call, review, 70, 40)
    const defer = await preview(call, { reviewSequenceId: deferred.reviewSequenceId, round: 1 }, 70, 40)
    const selected = split.choices.find((choice: { kind: string }) => choice.kind === 'SPLIT')
    return { split, defer: defer.choices.find((choice: { kind: string }) => choice.kind === 'DEFER'),
      applied: (await place(call, split.businessDate, selected.plannedMinutes)).outcome }
  })
  const first = (await data('GET', '/days/2026-11-17')).items[0]
  await service.setClock('2026-11-17T05:00:00Z')
  const firstSegment = await data('POST', '/plan-items/' + first.planItemId + '/execution-segments', {
    baseVersion: 0, timeRange: { start: { local: '2026-11-17T09:00' }, end: { local: '2026-11-17T09:40' } },
  })
  type Investment = { segmentId: string; businessDate: string; startedAt: string; endedAt: string }
  const project = ({ businessDate, startedAt, endedAt }: Investment) => [businessDate, startedAt, endedAt]
  const afterFirst = await withGoalMcp(service.home, async call => {
    const next = await preview(call, review, 30, 40)
    const due = await call('list_due_review_rounds', { date: next.businessDate })
    return {
      next, pending: due.items.map((entry: Record<string, any>) =>
        [entry.topic ?? '整项', entry.round, (entry.investments ?? []).map(project)]).sort(),
      firstSegmentFound: due.items.some((entry: Record<string, any>) =>
        entry.investments?.some((segment: Investment) => segment.segmentId === firstSegment.segmentId)),
      applied: (await place(call, next.businessDate, 30)).outcome,
    }
  })
  const second = (await data('GET', '/days/2026-11-18')).items[0]
  await service.setClock('2026-11-19T19:50:00Z')
  const timer = await data('POST', '/plan-items/' + second.planItemId + '/timer', { baseVersion: 0 })
  await service.setClock('2026-11-19T20:20:00Z')
  await data('POST', '/execution-segments/' + timer.segmentId + '/stop', { baseVersion: timer.version })
  const early = await request('POST', confirmPath, { baseVersion: sequence.version, carrier: { planItemId: first.planItemId } })
  await page.goto(service.url + '/day/2026-11-18')
  await openDayExecution(page)
  await page.getByText('实际投入（2 段）', { exact: true }).click()
  const history = await page.getByText('实际投入（2 段）', { exact: true }).locator('..').getByRole('listitem').allTextContents()
  const saved = await data('POST', confirmPath, { baseVersion: sequence.version, carrier: { planItemId: second.planItemId } })
  const readPlan = async (businessDate: string) => (await data('GET', '/days/' + businessDate + '/plan-versions')).items[0].items
    .map((item: Record<string, any>) => [item.review.reviewSequenceId === sequence.reviewSequenceId, item.review.round, item.review.dueDate])
  const final = await withGoalMcp(service.home, async call => {
    const current = await call('list_due_review_rounds', { date: '2026-11-20' })
    const task = await call('get_task_detail', { taskId })
    const rounds = task.review.sequences.find((row: Record<string, any>) => row.reviewSequenceId === sequence.reviewSequenceId).rounds
    return {
      current: current.items.map((entry: Record<string, any>) => [entry.topic, entry.round]),
      complete: [rounds[0].passBusinessDate, rounds[1].dueDate],
      investments: rounds[0].investments.map(project),
    }
  })
  const reviewDates = await Promise.all(['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'].map(async date => {
    const day = await data('GET', '/days/' + date + '/review')
    return [date, day.summary.totalActualSeconds]
  }))
  expect(JSON.stringify({
    choices, afterFirst, early: [early.status, early.body.code], history,
    result: saved.rounds[0].passBusinessDate, final, reviewDates,
    formal: [await readPlan('2026-11-17'), await readPlan('2026-11-18')],
  }, null, 2) + '\n').toMatchSnapshot('review-split.json')
})

test('两个短主题可以共用一个专注周期', async ({ page, service }) => {
  const { createTask, data, mcp } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: 'Redis 学习' })
  const { items: tags } = await data('GET', '/activity-tags')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '09:50', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const businessDate = '2026-11-17'
  const result = await withGoalMcp(service.home, async call => {
    const items = []
    for (const [topic, start, end] of [['持久化', '09:00', '09:30'], ['集群', '09:30', '09:50']]) {
      const saved = await call('record_task_learning_completion', {
        taskId, businessDate: '2026-11-16', topic, content: '已学完',
      })
      items.push({
        kind: 'REVIEW', taskId, activityTagId, aiReason: null,
        review: { reviewSequenceId: saved.data.reviewSequenceId, round: 1 },
        timeRange: { start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end } },
      })
    }
    return call('create_day_plan', { businessDate, requestId: randomUUID(), items })
  })
  const plan = await data('GET', '/days/' + businessDate)
  expect(JSON.stringify({
    saved: result.outcome,
    minutes: plan.items.map((item: { plannedMinutes: number }) => item.plannedMinutes),
    topics: plan.items.map((item: { review: { topic: string } }) => item.review.topic),
  }, null, 2) + '\n').toMatchSnapshot('review-focus.json')
})

test.describe('V27 复习升级', () => {
  const previousJar = process.env.PLANLOOM_TEST_PRE_REVIEW_ACTUAL_DATE_JAR
  test.use({ initialJar: previousJar })

  test('保留旧达标的完成日期、正式到期快照及 UTC 时段', async ({ page, service }) => {
    test.skip(!previousJar, '需提供 V27 发布包')
    const { createTask, data, mcp } = await goalTestSession(page, service, '2026-11-16', '04:00')
    const taskId = await createTask({ name: '原有课程', executionScope: '材料与练习' })
    const path = '/tasks/' + taskId
    const sequence = await data('PUT', path + '/learning-completion', { businessDate: '2026-11-16', content: '已学完' }, mcp)
    const review = { reviewSequenceId: sequence.reviewSequenceId, round: 1 }
    const { items: tags } = await data('GET', '/activity-tags')
    const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'REVIEW').activityTagId
    await data('PUT', '/schedule/template', {
      baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
    })
    const dayPath = '/days/2026-11-17'
    await data('POST', dayPath + '/plan', { items: [{
      kind: 'REVIEW', taskId, activityTagId, aiReason: null, review,
      timeRange: { start: { local: '2026-11-17T09:00' }, end: { local: '2026-11-17T09:20' } },
    }] }, mcp)
    const { planItemId } = (await data('GET', dayPath)).items[0]
    await service.setClock('2026-11-17T05:00:00Z')
    await data('POST', '/plan-items/' + planItemId + '/execution-segments', {
      baseVersion: 0, timeRange: { start: { local: '2026-11-17T09:00' }, end: { local: '2026-11-17T09:20' } },
    })
    const passPath = '/review-sequences/' + sequence.reviewSequenceId + '/rounds/1/pass'
    const body = { baseVersion: sequence.version, carrier: { planItemId } }
    const key = 'v27-pass'
    await data('POST', passPath, body, undefined, key)
    async function facts() {
      const rounds = (await data('GET', path)).review.sequences[0].rounds
      const { review, timeRange } = (await data('GET', dayPath + '/plan-versions')).items[0].items[0]
      const { actualSegments } = await data('GET', dayPath + '/review')
      return {
        complete: [rounds[0].passBusinessDate, rounds[1].dueDate],
        formal: [review.dueDate, timeRange.startAt, timeRange.endAt],
        actual: actualSegments.map((segment: Record<string, any>) =>
          [segment.businessDate, segment.startedAt, segment.endedAt]),
      }
    }
    const before = await facts()
    await service.restartInitialized()
    const after = await facts()
    const receipt = await data('POST', passPath + '/result', body, undefined, key)
    expect(JSON.stringify({ before, after, receipt: receipt.committed }, null, 2) + '\n').toMatchSnapshot('review-v27-upgrade.json')
  })
})
