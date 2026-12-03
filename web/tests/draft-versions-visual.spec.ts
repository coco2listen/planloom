import { randomUUID } from 'node:crypto'
import { expect, type APIResponse, type Locator, type Page } from '@playwright/test'
import type { DraftVO, PlanVersionPageVO } from '../src/features/dayplan/types/dayplan'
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
}, date: string, startClock: string, editClock: string, itemCount: number) {
  await service.setClock(startClock)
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
  const draft = await read<DraftVO>(await request.put(service.url + '/api/days/' + date + '/draft', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': randomUUID() },
    data: { draftId: null, baseDraftVersion: null, items, unscheduledTasks: [], aiSummary: '保留生活活动的安排理由。' },
  }))
  await service.setClock(editClock)
  const updated = await read<DraftVO>(await request.patch(service.url + '/api/drafts/' + draft.draftId + '/items/' + draft.items[0].planItemId, {
    headers: headers(),
    data: { baseDraftVersion: draft.draftVersion, timeRange: { start: { local: t(8, 0) }, end: { local: t(9, 5) } } },
  }))
  return { draft: updated, headers }
}

async function focusReturnedTo(trigger: Locator) {
  return trigger.evaluate(async button => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return document.activeElement === button
  })
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('草稿发布和拒绝确认以真实生活草稿核验双视口的正式弹窗区域', async ({ page, service }) => {
  const date = '2026-11-17'
  await fixture(page, service, date, '2026-11-16T14:35:00Z', '2026-11-16T14:36:00Z', 6)
  await page.goto(service.url + '/day/' + date + '/draft')
  const samples = []
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    const publish = page.getByRole('button', { name: '发布草稿', exact: true })
    await publish.click()
    const publication = page.getByRole('dialog', { name: '发布 11月17日 的草稿？', exact: true })
    const total = await publication.getByText('6 项 · 已安排 6 小时 30 分', { exact: true }).textContent()
    const publishOverflow = await overflow(page)
    await publication.getByRole('button', { name: '取消', exact: true }).press('Escape')
    await publication.waitFor({ state: 'hidden' })
    const publishFocus = await focusReturnedTo(publish)

    const reject = page.getByRole('button', { name: '拒绝草稿', exact: true })
    await reject.click()
    const rejection = page.getByRole('dialog', { name: '拒绝这份草稿？', exact: true })
    const update = await rejection.getByText('11月17日 · 6 项 · AI 更新于 11月16日 22:35', { exact: true }).textContent()
    const rejectOverflow = await overflow(page)
    await rejection.getByRole('button', { name: '关闭确认', exact: true }).click()
    await rejection.waitFor({ state: 'hidden' })
    const rejectFocus = await focusReturnedTo(reject)
    samples.push({
      viewport, total, update, publishFocus, rejectFocus, publishOverflow, rejectOverflow,
    })
  }
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('draft-confirm-geometry.json')
  await page.getByRole('button', { name: '拒绝草稿', exact: true }).click()
  const rejection = page.getByRole('dialog', { name: '拒绝这份草稿？', exact: true })
  await rejection.getByLabel('拒绝理由（选填）').fill('需重新安排晚餐')
  await rejection.getByRole('button', { name: '拒绝草稿', exact: true }).click()
  await page.waitForURL('**/day/' + date)
  await page.getByRole('link', { name: '草稿历史', exact: true }).click()
  const rejected = page.locator('.day-history-entry').filter({ hasText: '已拒绝' })
  await rejected.getByText('需重新安排晚餐', { exact: true }).waitFor()
  expect(JSON.stringify({
    openedFrom: new URL(page.url()).pathname,
    detail: await rejected.getByRole('heading').textContent(),
    reason: await rejected.getByText('需重新安排晚餐', { exact: true }).textContent(),
  }, null, 2) + '\n').toMatchSnapshot('draft-rejection-return.json')
})

test('版本历史以正式首版发布资料和真实读取核验双视口的浮层区域', async ({ page, service }) => {
  const date = '2026-11-16'
  const { draft, headers } = await fixture(page, service, date, '2026-11-15T14:35:00Z', '2026-11-15T14:36:00Z', 7)
  await service.setClock('2026-11-15T14:40:00Z')
  await read(await page.request.post(service.url + '/api/drafts/' + draft.draftId + '/publish', {
    headers: headers(), data: { baseDraftVersion: draft.draftVersion },
  }))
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
    await panel.getByText('由草稿发布 · 共 7 项', { exact: true }).waitFor()
    const focus = await close.evaluate(button => document.activeElement === button)
    await panel.getByText('查看完整计划', { exact: true }).click()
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
      source: version.draftOrigin, items: version.itemCount, horizontalOverflow: await overflow(page),
    })
  }
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('versions-panel-geometry.json')
})

test('草稿发生新修订时重新审核，正式历史读取失败后仍可在原处重试', async ({ page, service }) => {
  const date = '2026-11-16'
  const { draft, headers } = await fixture(page, service, date, '2026-11-15T14:35:00Z', '2026-11-15T14:36:00Z', 1)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/day/' + date + '/draft')
  const publish = page.getByRole('button', { name: '发布草稿', exact: true })
  const confirmation = page.getByRole('dialog', { name: '发布 11月16日 的草稿？', exact: true })
  const submit = confirmation.getByRole('button', { name: '确认发布', exact: true })
  await publish.click()
  const resource = service.url + '/api/drafts/' + draft.draftId
  const changed = await read<DraftVO>(await page.request.patch(resource + '/items/' + draft.items[0].planItemId, {
    headers: headers(), data: { baseDraftVersion: draft.draftVersion,
      timeRange: { start: { local: date + 'T08:00' }, end: { local: date + 'T09:10' } } },
  }))
  const rejected = page.waitForResponse(resource + '/publish')
  await submit.click()
  const failure = await rejected
  const alert = confirmation.getByRole('alert')
  await alert.waitFor()
  const blocked = await submit.isDisabled()
  const stayed = new URL(page.url()).pathname
  await alert.getByRole('button', { name: '重新审核', exact: true }).click()
  await confirmation.waitFor({ state: 'hidden' })
  const latest = await page.locator('.draft-item-time').evaluate(element => element.firstChild?.textContent?.trim())
  const returnFocus = await focusReturnedTo(publish)
  await publish.click()
  await submit.click()
  await page.waitForURL('**/day/' + date)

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
  await versions.getByText('由草稿发布 · 共 1 项', { exact: true }).waitFor()
  await versions.getByText('查看完整计划', { exact: true }).click()
  const replayed = await versions.getByRole('listitem').allInnerTexts()
  await page.keyboard.press('Escape')
  await versions.waitFor({ state: 'hidden' })
  expect(JSON.stringify({
    rejected: { code: (await failure.json()).code, status: failure.status(), blocked, stayed, returnFocus },
    reviewed: { versionIncreased: changed.draftVersion > draft.draftVersion, range: latest },
    versions: { error: versionError, replayed, focused: await focusReturnedTo(trigger), overflow: await overflow(page) },
  }, null, 2) + '\n').toMatchSnapshot('draft-re-review-versions-retry.json')
})
