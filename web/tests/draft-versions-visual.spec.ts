import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, type APIResponse, type Locator, type Page, type TestInfo } from '@playwright/test'
import type { DraftVO, PlanVersionPageVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO, SchedulePageVO, WeekTemplatePreviewVO } from '../src/features/schedule/types/schedule'
import { test } from './isolated-server'
import { variantEvidence } from './visual-evidence'

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]
type Region = Parameters<typeof variantEvidence>[4]

async function read<T>(response: APIResponse): Promise<T> {
  const payload = await response.json()
  if (!response.ok()) throw new Error('HTTP ' + response.status() + ' ' + JSON.stringify(payload))
  return payload.data
}

async function fixture(page: Page, service: {
  url: string; workspace: string; mcpToken: () => Promise<string>; setClock: (instant: string) => Promise<void>;
}, date: string, startClock: string, editClock: string, itemCount: number) {
  await service.setClock(startClock)
  await page.goto(service.url + '/setup')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/\d{4}-\d\d-\d\d$/)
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
  const schedule = await read<SchedulePageVO>(await request.get(service.url + '/api/schedule', { headers: headers() }))
  const slots = schedule.exampleTemplate!.slots.map(({ weekday, start, end, activityTag, activityName, fixedOccupied }) =>
    ({ weekday, start, end, activityTagId: activityTag.activityTagId, activityName, fixedOccupied }))
  const template = { baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null, effectiveFromDate: date, slots }
  const preview = await read<WeekTemplatePreviewVO>(await request.post(service.url + '/api/schedule/week-template/preview', {
    headers: headers(), data: template,
  }))
  await read(await request.put(service.url + '/api/schedule/week-template', {
    headers: headers(), data: { ...template, previewBasis: preview.previewBasis },
  }))
  await read(await request.post(service.url + '/api/schedule/exceptions', {
    headers: headers(),
    data: { businessDate: date, slots: [{ start: null, end: null, activityTagId, activityName: '用餐', fixedOccupied: false }] },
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

async function rect(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('对应正式画板的区域未显示')
  return [box.x, box.y, box.width, box.height].map(Math.round)
}

async function compare(page: Page, info: TestInfo, board: string, width: number, region: Region, state: Locator, toleratedPixels: number) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const folder = width === 1440 ? 'candidate' : 'narrow-candidate'
  const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder + '/' + board + '.png', import.meta.url))
  const label = board + '-' + width
  const actual = await variantEvidence(info, label, await page.screenshot({ animations: 'disabled' }), reference, region)
  await state.evaluate(element => { element.style.translate = '4px 0' })
  try {
    const shifted = await variantEvidence(info, label + '-右移4px', await page.screenshot({ animations: 'disabled' }), reference, region)
    return {
      withinBoardTolerance: actual.differingPixels <= toleratedPixels,
      deliberateShiftRejected: shifted.differingPixels > toleratedPixels,
    }
  } finally {
    await state.evaluate(element => { element.style.removeProperty('translate') })
  }
}

async function focusReturnedTo(trigger: Locator) {
  return trigger.evaluate(async button => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return document.activeElement === button
  })
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('草稿发布和拒绝确认以真实生活草稿核验双视口的正式弹窗区域', async ({ page, service }, info) => {
  const date = '2026-11-17'
  await fixture(page, service, date, '2026-11-16T14:35:00Z', '2026-11-16T14:36:00Z', 6)
  await page.goto(service.url + '/day/' + date + '/draft')
  const samples = []
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    const shiftX = (1440 - viewport.width) / 2
    const shiftY = (900 - viewport.height) / 2
    const scope = (top: number, bottom: number) => ({ left: 474 - shiftX, right: 966 - shiftX, top: top - shiftY, bottom: bottom - shiftY })
    const publish = page.getByRole('button', { name: '发布草稿', exact: true })
    await publish.click()
    const publication = page.getByRole('dialog', { name: '发布 11月17日 的草稿？', exact: true })
    const publishRect = await rect(publication)
    const total = await publication.getByText('6 项 · 已安排 6 小时 30 分', { exact: true }).textContent()
    const publicationPixels = await compare(page, info, 'day-draft_变体_发布确认', viewport.width, scope(293, 607), publication, 3200)
    const publishOverflow = await overflow(page)
    await publication.getByRole('button', { name: '取消', exact: true }).press('Escape')
    await publication.waitFor({ state: 'hidden' })
    const publishFocus = await focusReturnedTo(publish)

    const reject = page.getByRole('button', { name: '拒绝草稿', exact: true })
    await reject.click()
    const rejection = page.getByRole('dialog', { name: '拒绝这份草稿？', exact: true })
    const rejectRect = await rect(rejection)
    const update = await rejection.getByText('11月17日 · 6 项 · AI 更新于 11月16日 22:35', { exact: true }).textContent()
    const rejectionPixels = await compare(page, info, 'day-draft_变体_拒绝确认', viewport.width, scope(284, 616), rejection, 2600)
    const rejectOverflow = await overflow(page)
    await rejection.getByRole('button', { name: '关闭确认', exact: true }).click()
    await rejection.waitFor({ state: 'hidden' })
    const rejectFocus = await focusReturnedTo(reject)
    samples.push({
      viewport, publishRect, rejectRect, total, update, publishFocus, rejectFocus, publishOverflow, rejectOverflow,
      publicationPixels, rejectionPixels,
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

test('版本历史以正式首版发布资料和真实读取核验双视口的浮层区域', async ({ page, service }, info) => {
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
    const left = viewport.width - 472
    const close = panel.getByRole('button', { name: '关闭版本历史', exact: true })
    const loading = await rect(panel)
    let loadingPixels
    try {
      await panel.getByRole('status', { name: '正在读取版本历史' }).waitFor()
      loadingPixels = await compare(page, info, 'day-versions_变体_加载中', viewport.width, { left, top: 176, right: left + 440, bottom: 440 }, panel, 250)
    } finally {
      proceed()
    }
    const result = await response
    const history = (await result.json()).data as PlanVersionPageVO
    const version = history.items[0]
    await panel.getByText('由草稿发布 · 共 7 项', { exact: true }).waitFor()
    const shownPixels = await compare(page, info, 'day-versions_变体_只有第_1_版', viewport.width, {
      left: left + 10, top: 186, right: left + 430, bottom: 427,
    }, panel, 1600)
    const shown = await rect(panel)
    const focus = await close.evaluate(button => document.activeElement === button)
    await panel.getByText('查看完整计划', { exact: true }).click()
    const opened = await panel.locator('li').allTextContents()
    await close.press('Escape')
    const focusReturned = await trigger.evaluate(button => document.activeElement === button)
    await trigger.click()
    await page.getByRole('heading', { name: '计划项', exact: true }).first().click()
    const closedOutside = !(await panel.isVisible())
    samples.push({
      viewport, loading, shown, focus, focusReturned, closedOutside, opened: opened.length, loadingPixels, shownPixels,
      source: version.draftOrigin, items: version.itemCount, horizontalOverflow: await overflow(page),
    })
  }
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('versions-panel-geometry.json')
})
