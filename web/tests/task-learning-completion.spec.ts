import { expect } from '@playwright/test'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialClock: '2026-11-16T04:00:00Z' })

test('已学完的完整主题从真实业务日起进入复习，原任务继续推进', async ({ page, service }) => {
  const { createTask, data, request, mcp } = await goalTestSession(page, service, '2026-11-16')
  const taskId = await createTask({ name: 'Redis 学习', needsReview: true, estimatedMinutes: 90,
    executionScope: '持久化与集群' })
  const path = '/tasks/' + taskId
  const submitted = { taskId, topic: '持久化', content: '学完 RDB 与 AOF，能解释恢复流程。',
    businessDate: '2026-11-16' }
  const incomplete = await request('PUT', path + '/learning-completion', {
    topic: '集群', businessDate: '2026-11-16', actualMinutes: 30,
  }, mcp)
  const future = await request('PUT', path + '/learning-completion', {
    topic: '未来主题', content: '已完成', businessDate: '2026-11-17',
  }, mcp)

  const observed = await withGoalMcp(service.home, async call => {
    const dueBefore = await call('list_due_review_rounds', { date: '2026-11-17' })
    const saved = await call('record_task_learning_completion', submitted)
    const repeated = await call('record_task_learning_completion', submitted)
    const detail = await call('get_task_detail', { taskId })
    const monday = await call('list_due_review_rounds', { date: '2026-11-16' })
    const tuesday = await call('list_due_review_rounds', { date: '2026-11-17' })
    return {
      before: dueBefore.total,
      written: saved.outcome,
      sameSequence: saved.data.reviewSequenceId === repeated.data.reviewSequenceId,
      task: [detail.task.status, detail.started.started, detail.investment.ownActualSeconds],
      readBack: detail.review.sequences.map((sequence: Record<string, unknown>) =>
        [sequence.baseBusinessDate, sequence.learningCompletion]),
      monday: monday.total,
      tuesday: tuesday.items.map((round: Record<string, any>) => [round.task.id === taskId, round.topic,
        round.lockedScope, round.round, round.dueDate, round.reviewSchedulable.result]),
    }
  })

  const webDetail = await data('GET', path)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + path)
  await page.getByText('复习', { exact: true }).click()
  await page.getByText(submitted.content, { exact: true }).waitFor()
  const webRead = [await page.getByRole('heading', { name: '持久化', exact: true }).textContent(),
    await page.getByText(submitted.content, { exact: true }).textContent()]
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

  expect(JSON.stringify({
    incomplete: [incomplete.status, incomplete.body.code],
    future: [future.status, future.body.code],
    ...observed,
    passDates: webDetail.review.sequences[0].rounds.map((round: { passBusinessDate: string | null }) => round.passBusinessDate),
    webRead, overflow,
  }, null, 2) + '\n').toMatchSnapshot('task-learning-completion.json')
})
