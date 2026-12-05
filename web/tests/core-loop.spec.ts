import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { data, test } from './isolated-server'

test('MCP 保存日计划，Web 开始与暂停计时，REST 读回执行事实', async ({ page, request, baseURL }) => {
  const client = new Client({ name: 'planloom-e2e', version: '1.0.0' })
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args })
    expect(result.isError, JSON.stringify(result)).not.toBe(true)
    return result.structuredContent
  }

  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
      env: { SERVER_PORT: new URL(baseURL!).port },
    }))
    const { currentBusinessDay } = await call('get_business_day_settings') as {
      currentBusinessDay: { businessDate: string }
    }
    const date = currentBusinessDay.businessDate
    const created = await call('create_goal', {
      name: '数据库练习', phases: [{ clientRef: 'fundamentals', name: '基础练习' }],
      tasks: [{ clientRef: 'first', phaseRef: 'fundamentals', name: '记录索引练习' }],
    }) as { goal: { goal: { goalId: string } } }
    const { items: tasks } = await call('list_tasks', { goalIds: [created.goal.goal.goalId] }) as {
      items: { taskId: string; name: string }[]
    }
    expect(tasks).toEqual([expect.objectContaining({ name: '记录索引练习' })])
    const { items: tags } = await call('list_activity_tags') as {
      items: { activityTagId: string; builtinCode: string }[]
    }
    const study = tags.find(tag => tag.builtinCode === 'STUDY')!
    const { items } = await call('create_day_plan', {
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
    const mcp = await call('get_day_review', { businessDate: date }) as typeof rest
    expect(mcp.actualSegments).toEqual(rest.actualSegments)
  } finally {
    await client.close()
  }
})

test('未来日计划允许重叠安排，单项调整保留其他计划项', async ({ page, request }) => {
  const { nextBusinessDay } = await data<{ nextBusinessDay: { businessDate: string } }>(
    await request.get('/api/settings/business-day'),
  )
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
