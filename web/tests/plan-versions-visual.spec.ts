import { randomUUID } from 'node:crypto'
import { expect, type APIResponse, type Locator, type Page } from '@playwright/test'
import type { PlanVersionPageVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO } from '../src/features/schedule/types/schedule'
import { prepareWorkspace, test } from './isolated-server'

test.use({ initialClock: '2026-11-15T04:00:00Z' })

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]

async function read<T>(response: APIResponse): Promise<T> {
  const payload = await response.json()
  if (!response.ok()) throw new Error('HTTP ' + response.status() + ' ' + JSON.stringify(payload))
  return payload.data
}

async function fixture(page: Page, service: {
  url: string; workspace: string; mcpToken: () => Promise<string>; setClock: (instant: string) => Promise<void>;
}, date: string, itemCount: number) {
  await service.setClock('2026-11-15T14:35:00Z')
  await prepareWorkspace(page, service.url)
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')?.value
  if (!csrf) throw new Error('需要已初始化浏览器的 Web CSRF Cookie')
  const headers = () => ({
    Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'Idempotency-Key': randomUUID(), 'X-XSRF-TOKEN': decodeURIComponent(csrf),
  })
  const request = page.request
  const tags = await read<ActivityTagListVO>(await request.get(service.url + '/api/activity-tags', { headers: headers() }))
  const meal = tags.items.find(tag => tag.builtinCode === 'MEAL')
  if (!meal) throw new Error('缺少内置用餐标签')
  const activityTagId = meal.activityTagId
  await read(await request.patch(service.url + '/api/activity-tags/' + activityTagId, {
    headers: headers(),
    data: { baseVersion: meal.version, includeInPlan: true },
  }))
  await read(await request.put(service.url + '/api/schedule/template', {
    headers: headers(),
    data: { baseSlots: [{ startTime: '00:00', endTime: '00:00', activityTagId, fixedOccupied: false }],
      weekdayOverrides: [] },
  }))
  await read(await request.post(service.url + '/api/schedule/exceptions', {
    headers: headers(),
    data: { businessDate: date, slots: [{ start: null, end: null, activityTagId, fixedOccupied: false }] },
  }))
  const t = (hour: number, min: number) => date + 'T' + String(hour).padStart(2, '0') + ':' + String(min).padStart(2, '0')
  const items = Array.from({ length: itemCount }, (_, index) => ({
    kind: 'LIFE', activityTagId,
    timeRange: { start: { local: t(8 + 2 * index, 0) }, end: { local: t(9 + 2 * index, index === 0 ? 0 : 5) } },
    aiReason: '安排已启用的生活活动。',
  }))
  await read(await request.post(service.url + '/api/days/' + date + '/plan', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': randomUUID() },
    data: { items },
  }))
}

async function focusReturnedTo(trigger: Locator) {
  return trigger.evaluate(async button => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return document.activeElement === button
  })
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('版本历史以正式首版资料和真实读取核验双视口的浮层区域', async ({ page, service }) => {
  const date = '2026-11-16'
  await fixture(page, service, date, 7)
  await service.setClock('2026-11-16T07:00:00Z')
  const samples = []
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await page.goto(service.url + '/day/' + date)
    let proceed!: () => void
    const release = new Promise<void>(resolve => { proceed = resolve })
    const path = '**/api/days/' + date + '/plan-versions'
    await page.route(path, async (route) => { await release; await route.continue() }, { times: 1 })
    const trigger = page.getByRole('button', { name: '版本历史', exact: true })
    const response = page.waitForResponse(result => new URL(result.url()).pathname.endsWith('/plan-versions'))
    await trigger.click()
    const panel = page.getByRole('region', { name: '版本历史', exact: true })
    const close = panel.getByRole('button', { name: '关闭版本历史', exact: true })
    try {
      await panel.getByRole('status', { name: '正在读取版本历史' }).waitFor()
    } finally {
      proceed()
    }
    const result = await response
    const history = (await result.json()).data as PlanVersionPageVO
    const version = history.items[0]
    await panel.getByText('首次保存 · 共 7 项', { exact: true }).waitFor()
    const focus = await close.evaluate(button => document.activeElement === button)
    await panel.getByText(/^查看完整计划/).click()
    const opened = await panel.locator('li').allTextContents()
    const visibleReasons = await panel.locator('li .day-panel-note:visible').allTextContents()
    await close.press('Escape')
    const focusReturned = await trigger.evaluate(button => document.activeElement === button)
    await trigger.click()
    await page.locator('.day-formal-page').click({ position: { x: 1, y: 1 } })
    const closedOutside = !(await panel.isVisible())
    samples.push({
      viewport, focus, focusReturned, closedOutside, opened: opened.length,
      firstReason: visibleReasons[0],
      source: [version.origin, version.change.channel], items: version.itemCount, horizontalOverflow: await overflow(page),
    })
  }
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('versions-panel-geometry.json')
})

test('正式历史读取失败后仍可在原处重试', async ({ page, service }) => {
  const date = '2026-11-16'
  await fixture(page, service, date, 1)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/day/' + date)
  const versionPath = service.url + `/api/days/${date}/plan-versions`
  let failRead = true
  await page.route(versionPath, route => failRead
    ? route.fulfill({ status: 503, contentType: 'text/plain', body: '版本暂时不可读' })
    : route.continue())
  const trigger = page.getByRole('button', { name: '更多当日操作', exact: true })
  await trigger.click()
  await page.getByRole('menuitem', { name: '版本历史', exact: true }).click()
  const versions = page.getByRole('region', { name: '版本历史', exact: true })
  const problem = versions.getByRole('alert')
  await problem.waitFor({ timeout: 20_000 })
  const versionError = await problem.textContent()
  failRead = false
  await problem.getByRole('button', { name: '重试', exact: true }).click()
  await versions.getByText('首次保存 · 共 1 项', { exact: true }).waitFor()
  await versions.getByText(/^查看完整计划/).click()
  const replayed = await versions.getByRole('listitem').allInnerTexts()
  await page.keyboard.press('Escape')
  await versions.waitFor({ state: 'hidden' })
  expect(JSON.stringify({
    versions: { error: versionError, replayed, focused: await focusReturnedTo(trigger), overflow: await overflow(page) },
  }, null, 2) + '\n').toMatchSnapshot('versions-retry.json')
})
