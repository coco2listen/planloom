import { expect } from '@playwright/test'
import { setTimeout as delay } from 'node:timers/promises'
import { businessDays, data, test } from './isolated-server'

test('MCP 保存日计划，Web 计时与连续记录结果，REST 读回执行事实', async ({ page, request, mcp }) => {
  const { currentBusinessDay } = await mcp('get_business_day_settings') as {
    currentBusinessDay: { businessDate: string }
  }
  const date = currentBusinessDay.businessDate
  const created = await mcp('create_goal', {
    name: '数据库练习', phases: [{ clientRef: 'fundamentals', name: '基础练习' }],
    tasks: [{ clientRef: 'first', phaseRef: 'fundamentals', name: '记录索引练习' }],
  }) as { goal: { goal: { goalId: string } } }
  const { items: tasks } = await mcp('list_tasks', { goalIds: [created.goal.goal.goalId] }) as {
    items: { taskId: string; name: string }[]
  }
  expect(tasks).toEqual([expect.objectContaining({ name: '记录索引练习' })])
  const { items: tags } = await mcp('list_activity_tags') as {
    items: { activityTagId: string; builtinCode: string }[]
  }
  const study = tags.find(tag => tag.builtinCode === 'STUDY')!
  const { items } = await mcp('create_day_plan', {
    businessDate: date,
    items: [{
      kind: 'TASK', activityTagId: study.activityTagId, taskId: tasks[0].taskId,
      timeRange: { start: { local: date + 'T12:00' }, end: { local: date + 'T12:30' } },
    }],
  }) as { items: { planItemId: string }[] }
  const itemId = items[0].planItemId

  await page.goto('/day/' + date)
  const item = page.locator('#plan-item-' + itemId)
  await expect(item.getByText('记录索引练习', { exact: true })).toBeVisible()
  await item.getByRole('button', { name: '开始计时', exact: true }).click()
  await expect(item.getByRole('button', { name: '暂停计时', exact: true })).toBeVisible()
  await expect(item).toHaveAttribute('data-current', 'true')
  await expect(page.locator('.day-formal-plan-item[data-current=true]')).toHaveCount(1)
  await page.reload()
  await item.getByRole('button', { name: '暂停计时', exact: true }).click()
  await expect(item.getByRole('button', { name: '继续计时', exact: true })).toBeVisible()

  const moved = await request.patch('/api/plan-items/' + itemId, {
    data: { timeRange: { start: { local: date + 'T13:00' }, end: { local: date + 'T13:30' } } },
  })
  expect(moved.status()).toBe(409)
  expect(await moved.json()).toMatchObject({ code: 'PLAN_ITEM_TIME_RANGE_LOCKED' })

  const reviewPath = '/api/days/' + date + '/review'
  const rest = await data<{ actualSegments: unknown[] }>(await request.get(reviewPath))
  expect(rest.actualSegments).toEqual([expect.objectContaining({
    ownerId: itemId, ownerType: 'PLAN_ITEM', startedAt: expect.any(String), endedAt: expect.any(String),
  })])
  const review = await mcp<typeof rest>('get_day_review', { businessDate: date })
  expect(review.actualSegments).toEqual(rest.actualSegments)

  const writes: string[] = []
  await page.route(`**/api/plan-items/${itemId}/execution/status`, async route => {
    writes.push(route.request().postDataJSON().status)
    await delay(150)
    await route.continue()
  })
  const resultButton = item.getByRole('button', { name: /切换执行结果/ })
  await expect(resultButton).toHaveAttribute('data-state', 'none')
  await resultButton.evaluate(button => {
    const target = button as HTMLButtonElement
    target.click()
    target.click()
    target.click()
  })
  await expect.poll(() => writes).toEqual(['INCOMPLETE', 'COMPLETED', 'IN_PROGRESS'])
  await expect(resultButton).toHaveAttribute('data-state', 'none')
  await expect(item.getByText('已清除记录')).toBeVisible()
  await page.reload()
  await expect(resultButton).toHaveAttribute('data-state', 'none')
  await expect(item.getByRole('button', { name: '继续计时', exact: true })).toBeVisible()
})

test('未来日计划允许重叠安排，单项调整保留其他计划项', async ({ page, request }) => {
  const { nextBusinessDay } = await businessDays(request)
  const date = new Date(Date.parse(nextBusinessDay.businessDate) + 86_400_000).toISOString().slice(0, 10)
  const { items: tags } = await data<{ items: { activityTagId: string; builtinCode: string }[] }>(
    await request.get('/api/activity-tags'),
  )
  const activityTagId = tags.find(tag => tag.builtinCode === 'MEAL')!.activityTagId
  await data(await request.patch('/api/activity-tags/' + activityTagId, { data: { includeInPlan: true } }))
  const timeRange = (start: string, end: string) => ({
    start: { local: date + 'T' + start }, end: { local: date + 'T' + end },
  })
  const path = '/api/days/' + date
  type Item = { planItemId: string; timeRange: { startAt: string; endAt: string } }
  const { items: [first, second] } = await data<{ items: Item[] }>(await request.post(path + '/plan', {
    data: { items: [
      { kind: 'LIFE', activityTagId, timeRange: timeRange('12:00', '12:30') },
      { kind: 'LIFE', activityTagId, timeRange: timeRange('12:15', '12:45') },
    ] },
  }), 201)
  await page.goto('/day/' + date)
  await expect(page.getByText(/^计划时段重叠/).first()).toBeVisible()
  await data(await request.patch('/api/plan-items/' + first.planItemId, {
    data: { timeRange: timeRange('11:30', '12:00') },
  }))
  const { items } = await data<{ items: Item[] }>(await request.get(path))
  expect(items.map(item => item.planItemId)).toEqual([first.planItemId, second.planItemId])
  expect(Date.parse(items[0].timeRange.startAt)).toBe(Date.parse(first.timeRange.startAt) - 30 * 60_000)
  expect(Date.parse(items[0].timeRange.endAt)).toBe(Date.parse(first.timeRange.endAt) - 30 * 60_000)
  expect(items[1].timeRange).toEqual(second.timeRange)
  await page.reload()
  await expect(page.locator('#plan-item-' + second.planItemId)).toBeVisible()
  await expect(page.getByText(/^计划时段重叠/)).toHaveCount(0)
})
