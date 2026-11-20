import { randomUUID } from 'node:crypto'
import { expect, type APIResponse, type Page, type Response } from '@playwright/test'
import type { DayPlanVO, DraftVO, PlanVersionPageVO, ReplaceDraftDTO } from '../src/features/dayplan/types/dayplan'
import type { AppShellVO } from '../src/features/settings/types/settings'
import type { EffectiveScheduleVO } from '../src/features/schedule/types/schedule'
import { test } from './isolated-server'
import { designEvidence } from './visual-evidence'

async function data<T>(response: APIResponse | Response | globalThis.Response): Promise<T> {
  const payload = await response.json()
  const status = typeof response.status === 'number' ? response.status : response.status()
  if (status < 200 || status >= 300) throw new Error('HTTP ' + status + ' ' + JSON.stringify(payload))
  return payload.data
}

function writes(page: Page, method: string, pattern: RegExp, matches = (_response: Response) => true) {
  return page.waitForResponse(response => response.request().method() === method
    && pattern.test(new URL(response.url()).pathname) && matches(response))
}

async function overflow(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement
    return root.scrollWidth - root.clientWidth
  })
}

test('在同一服务进程初始化、发布生活计划并读回十分钟计时', async ({ page, request, service }, info) => {
  const before = await service.health()
  const web = { headers: { 'Sec-Fetch-Site': 'same-origin' } }
  const viewportOverflow: Record<string, number[]> = {}
  const measure = async (view: string, board: string) => {
    const samples = []
    for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(size)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      samples.push(await overflow(page))
      const screenshot = await page.screenshot({ animations: 'disabled' })
      await info.attach(view + '-' + size.width, { body: screenshot, contentType: 'image/png' })
      await designEvidence(info, board, size.width, screenshot)
    }
    viewportOverflow[view] = samples
    await page.setViewportSize({ width: 1440, height: 900 })
  }

  await page.goto(service.url + '/setup')
  await page.getByRole('button', { name: '确认创建' }).waitFor({ state: 'visible' })
  await measure('初始化', 'setup')
  await page.getByLabel('名称', { exact: true }).fill('S1 联验规划空间')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('日界', { exact: true }).selectOption('04:00')
  const checkedLocation = writes(page, 'POST', /\/api\/setup\/location-check$/,
    response => response.request().postDataJSON().location === service.workspace)
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByLabel('位置', { exact: true }).blur()
  const location = await checkedLocation
  await data(location)
  const locationHeaders = await location.request().allHeaders()
  const xsrfCookie = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')
  const xsrfFromCookie = Boolean(xsrfCookie && locationHeaders['x-xsrf-token'] === decodeURIComponent(xsrfCookie.value))

  const setup = writes(page, 'POST', /\/api\/setup$/)
  await page.getByRole('button', { name: '确认创建' }).click()
  await data(await setup)
  await page.waitForURL(/\/day\/2026-11-19$/)
  const space = await service.readWorkspace()

  await page.getByRole('link', { name: '作息', exact: true }).click()
  await page.getByRole('button', { name: '编辑周模板' }).click()
  await page.getByRole('button', { name: '预览生效' }).click()
  await page.getByRole('button', { name: '确认保存' }).click()
  await page.getByRole('button', { name: '管理标签' }).click()
  const enableTag = writes(page, 'PATCH', /\/api\/activity-tags\/\d+$/)
  await page.getByRole('checkbox', { name: /用餐.*纳入计划与记录/ }).click()
  await data(await enableTag)
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await measure('作息', 'schedule')

  const shell = await data<AppShellVO>(await request.get(service.url + '/api/app-shell', web))
  const dateFromToday = (offset: number) => new Date(Date.parse(shell.currentBusinessDate! + 'T00:00:00Z')
    + offset * 86_400_000).toISOString().slice(0, 10)
  const nextDate = dateFromToday(1)
  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() }
  const query = new URLSearchParams({ from: nextDate, to: dateFromToday(31) })
  const scheduleReadStarted = performance.now()
  const effective = await data<EffectiveScheduleVO>(await fetch(service.url + '/api/schedule/effective?' + query, { headers: bearer }))
  await info.attach('31 天有效作息读取实测', {
    body: JSON.stringify({ days: effective.days.length, elapsedMs: performance.now() - scheduleReadStarted }),
    contentType: 'application/json',
  })
  const schedule = effective.days[0]
  const slot = schedule?.slots.find(candidate => candidate.activityTag.category === 'LIFE' && candidate.activityTag.name === '用餐')
  if (!slot) throw new Error('下一业务日期的示例周模板缺少用餐时段')
  const startLocal = slot.startLocal.slice(0, 16)
  const fiveMinutesLater = new Date(Date.parse(startLocal + ':00Z') + 300_000).toISOString().slice(0, 16)
  const endLocal = [fiveMinutesLater, slot.endLocal.slice(0, 16)].sort()[0]
  const input: ReplaceDraftDTO = {
    draftId: null,
    baseDraftVersion: null,
    aiSummary: '在有效作息内安排用餐。',
    unscheduledTasks: [],
    items: [{
      kind: 'LIFE',
      activityTagId: slot.activityTag.activityTagId,
      timeRange: { start: { local: startLocal }, end: { local: endLocal } },
      aiReason: '沿用已启用的用餐时段。',
    }],
  }
  const draftPath = '/api/days/' + nextDate + '/draft'
  const draftKey = randomUUID()
  const created = await fetch(service.url + draftPath, {
    method: 'PUT',
    headers: { ...bearer, 'Idempotency-Key': draftKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const draft = await data<DraftVO>(created)
  const invalidReplay = await fetch(service.url + draftPath, {
    method: 'PUT',
    headers: { Authorization: 'Bearer invalid', 'Idempotency-Key': draftKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const webReplay = await page.evaluate(async ({ path, key, input }) => {
    const token = document.cookie.split('; ').find(entry => entry.startsWith('XSRF-TOKEN='))?.slice(11) ?? ''
    const response = await fetch(path, {
      method: 'PUT',
      headers: {
        'Idempotency-Key': key,
        'Content-Type': 'application/json',
        'X-XSRF-TOKEN': decodeURIComponent(token),
      },
      body: JSON.stringify(input),
    })
    return { status: response.status, code: (await response.json()).code }
  }, { path: draftPath, key: draftKey, input })
  await info.attach('MCP 草稿证据', {
    body: JSON.stringify({ status: created.status, id: draft.draftId, version: draft.draftVersion, date: draft.businessDate }),
    contentType: 'application/json',
  })

  const target = service.url + '/day/' + nextDate
  await page.goto(target)
  await page.getByRole('link', { name: '审阅草稿' }).click()
  await page.getByRole('button', { name: '发布草稿' }).waitFor({ state: 'visible' })
  await measure('草稿', 'day-draft')
  await page.getByRole('button', { name: '发布草稿' }).click()
  const publish = writes(page, 'POST', /\/api\/drafts\/\d+\/publish$/)
  await page.getByRole('button', { name: '确认发布' }).click()
  const published = await publish
  await data(published)

  const planUrl = service.url + '/api/days/' + nextDate
  const formal = await data<DayPlanVO>(await request.get(planUrl, web))
  await service.setClock(new Date(slot.timeRange.startAt).toISOString())
  await page.goto(target)
  const reachedHint = page.getByText('已到计划时间', { exact: true })
  const overtimeHint = page.getByText('已超出计划时长', { exact: true })
  await page.getByRole('button', { name: '开始计时' }).waitFor()
  const reachedBeforeTimer = await reachedHint.isVisible()
  const notStartedBeforeTimer = await page.locator('.day-item [data-status="NOT_STARTED"]').count()
  const start = writes(page, 'POST', /\/api\/plan-items\/\d+\/timer$/)
  await page.getByRole('button', { name: '开始计时' }).click()
  await data(await start)
  await service.setClock(new Date(Date.parse(slot.timeRange.startAt) + 600_000).toISOString())
  await page.reload()
  await page.getByRole('button', { name: '现在停止' }).waitFor()
  const overtimeWhileRunning = await overtimeHint.isVisible()
  const reachedWhileRunning = await reachedHint.isVisible()
  const stop = writes(page, 'POST', /\/api\/execution-segments\/\d+\/stop$/)
  await page.getByRole('button', { name: '现在停止' }).click()
  await data(await stop)

  await page.reload()
  await page.getByRole('button', { name: /开始计时|继续计时/ }).waitFor({ state: 'visible' })
  await measure('日计划', 'day-plan')
  const overtimeAfterStop = await overtimeHint.isVisible()
  const final = await data<DayPlanVO>(await request.get(planUrl, web))
  const versionsResponse = writes(page, 'GET', /\/api\/days\/[^/]+\/plan-versions$/)
  await page.getByRole('button', { name: '版本历史' }).click()
  const versions = await data<PlanVersionPageVO>(await versionsResponse)
  const versionPane = page.getByRole('region', { name: '版本历史', exact: true })
  await versionPane.getByText('由草稿发布 · 共 1 项', { exact: true }).waitFor()
  await measure('版本历史', 'day-versions')
  const closeVersionPane = page.getByRole('button', { name: '关闭版本历史', exact: true })
  const paneReceivedFocus = await closeVersionPane.evaluate(button => button === document.activeElement)
  await closeVersionPane.press('Escape')
  const focusReturned = await page.getByRole('button', { name: '版本历史', exact: true })
    .evaluate(button => button === document.activeElement)
  await page.getByRole('link', { name: '设置', exact: true }).click()
  await page.getByRole('heading', { name: '业务日界与业务时区', exact: true }).waitFor()
  await measure('业务日期设置', 'settings')
  const dataCategory = page.getByRole('link', { name: '数据与快照', exact: true })
  await dataCategory.focus()
  await dataCategory.press('Enter')
  const settingsRegion = page.getByRole('region', { name: '数据与快照', exact: true })
  await settingsRegion.getByText('S1 联验规划空间', { exact: true }).waitFor()
  const settingsKeyboardFocus = await settingsRegion.evaluate(section => section === document.activeElement)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: service.url })
  await settingsRegion.getByRole('button', { name: '复制规划空间位置', exact: true }).click()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  const after = await service.health()
  const projection = {
    setup: {
      initiallyInitialized: before.initialized,
      initialized: after.initialized,
      xsrfFromCookie,
      matchingWorkspace: space.location.path === service.workspace,
      sameProcess: before.pid === service.pid && after.pid === service.pid,
    },
    effectiveScheduleDays: effective.days.length,
    draft: {
      status: created.status,
      identified: Boolean(draft.draftId),
      version: draft.draftVersion,
      date: draft.businessDate,
      invalidReplay: { status: invalidReplay.status, code: (await invalidReplay.json()).code },
      webReplay,
    },
    publish: {
      status: published.status(),
      version: formal.formalPlan?.versionNo,
      kind: formal.items[0]?.kind,
    },
    execution: {
      businessDate: final.day.businessDate,
      hints: { reachedBeforeTimer, notStartedBeforeTimer, overtimeWhileRunning, reachedWhileRunning, overtimeAfterStop },
      segments: final.items[0]?.execution.segments.map(segment => ({
        state: segment.state,
        startOffsetSeconds: (Date.parse(segment.startedAt) - Date.parse(slot.timeRange.startAt)) / 1000,
        durationSeconds: segment.endedAt === null ? null : (Date.parse(segment.endedAt) - Date.parse(segment.startedAt)) / 1000,
      })),
      actualSeconds: final.items[0]?.execution.actualSeconds,
      runningTimer: Boolean(final.runningTimer),
      version: final.formalPlan?.versionNo,
      history: versions.items.map(version => version.versionNo),
    },
    versionsFocus: { paneReceivedFocus, focusReturned },
    settings: { focusMovedToContent: settingsKeyboardFocus, copiedWorkspace: clipboard === service.workspace },
    viewportOverflow,
  }
  expect(JSON.stringify(projection, null, 2) + '\n').toMatchSnapshot('core-loop.json')
})
