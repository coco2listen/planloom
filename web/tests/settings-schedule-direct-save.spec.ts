import { fileURLToPath } from 'node:url'
import { expect, test as base, type Page, type Route } from '@playwright/test'
import { createServer } from 'vite'

const businessDate = '2026-11-22'
const startAt = businessDate + 'T00:00:00+08:00'
const endAt = '2026-11-23T00:00:00+08:00'
const settings = {
  configuration: { boundaryTime: '00:00', zoneId: 'Asia/Shanghai', zoneDisplayName: '上海', effectiveFromDate: businessDate },
  currentBusinessDay: { businessDate, startAt, endAt, durationMinutes: 1440 },
  nextBusinessDay: {
    businessDate: '2026-11-23', startAt: endAt, endAt: '2026-11-24T00:00:00+08:00', durationMinutes: 1440,
  },
}
const study = {
  activityTagId: '1', name: '学习', category: 'TASK', builtinCode: 'STUDY', colorKey: 'study',
  disabledAt: null, includeInPlan: false, allowedActions: ['DISABLE'],
}
const review = { ...study, activityTagId: '2', name: '复习', builtinCode: 'REVIEW', colorKey: 'review' }
const tags = [study, review]
const focus = { focusMinutes: 50, restMinutes: 10, researchAdviceEnabled: true }
const repetitionSettings = { version: 0, round1Days: 1, round2Days: 3, round3Days: 7, round4Days: 14, round5Days: 30 }

const test = base.extend<object, { origin: string }>({
  origin: [async ({}, use) => {
    const server = await createServer({
      root: fileURLToPath(new URL('../', import.meta.url)),
      server: { host: '127.0.0.1', port: 0, proxy: { '/api': { target: 'http://127.0.0.1:1' } } },
    })
    try {
      await server.listen()
      await use(server.resolvedUrls!.local[0])
    } finally {
      await server.close()
    }
  }, { scope: 'worker' }],
})

function permit(page: Page, handlers: Record<string, (route: Route) => Promise<void>>) {
  return page.route(/^[^:]+:\/\/[^/]+\/api\//, async route => {
    const url = new URL(route.request().url())
    const handler = handlers[`${route.request().method()} ${url.pathname}`]
    if (handler) return handler(route)
    if (url.pathname === '/api/health') return success(route, { service: 'PLANLOOM', status: 'UP', pid: 1 })
    if (url.pathname === '/api/app-shell') return success(route, { currentBusinessDate: businessDate })
    if (url.pathname === '/api/settings/business-day') return success(route, settings)
    return route.fulfill({ status: 404 })
  })
}

function success(route: Route, data: unknown, status = 200) {
  return route.fulfill({ status, json: { code: 'SUCCESS', message: '成功', data } })
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>(done => { resolve = done })
  return { promise, resolve }
}

test('业务日期设置连续修改按序保存，并保留较新的表单值', async ({ page, origin }) => {
  const first = deferred()
  const writes: unknown[] = []
  let stored = settings
  await permit(page, {
    'GET /api/settings/business-day': route => success(route, stored),
    'GET /api/time-zones': route => success(route, { items: [
      { zoneId: 'Asia/Shanghai', displayName: '上海', offsetMinutes: 480 },
      { zoneId: 'Asia/Tokyo', displayName: '东京', offsetMinutes: 540 },
    ], total: 2 }),
    'PUT /api/settings/business-day': async route => {
      const write = route.request().postDataJSON()
      writes.push(write)
      if (writes.length === 1) await first.promise
      stored = { ...settings, configuration: { ...settings.configuration, ...write } }
      await success(route, stored)
    },
  })

  await page.goto(new URL('/settings', origin).href)
  const boundary = page.getByRole('combobox', { name: '日界（整点）' })
  await boundary.selectOption('03:00')
  try {
    await expect.poll(() => writes.length).toBe(1)
    await page.getByRole('button', { name: '展开业务时区' }).click()
    await page.getByRole('option', { name: /Asia\/Tokyo/ }).click()
    await expect(page.getByRole('combobox', { name: '业务时区' })).toHaveValue(/Asia\/Tokyo/)
    await boundary.selectOption('04:00')
  } finally {
    first.resolve()
  }
  await expect.poll(() => writes).toEqual([
    { boundaryTime: '03:00', zoneId: 'Asia/Shanghai' },
    { boundaryTime: '04:00', zoneId: 'Asia/Tokyo' },
  ])
  await expect(page.getByText('正在保存…')).toBeHidden()
  await expect(boundary).toHaveValue('04:00')
  await expect(page.getByRole('combobox', { name: '业务时区' })).toHaveValue(/Asia\/Tokyo/)
  await expect(page.getByText(/起生效|取消安排|启动方式|存储路径/)).toHaveCount(0)
})

test('基础模板重试会保存最新时段，窄屏保留网格和编辑器', async ({ page, origin }) => {
  const first = deferred()
  type Slot = { startTime: string; endTime: string; activityTagId: string; fixedOccupied: boolean }
  let baseSlots: Slot[] = []
  const writes: { baseSlots: Slot[] }[] = []
  const toTemplate = () => ({ baseSlots: baseSlots.map(slot => ({
    ...slot, activityTag: tags.find(tag => tag.activityTagId === slot.activityTagId),
    allocatable: !slot.fixedOccupied, crossesMidnight: false,
  })) })
  await permit(page, {
    'GET /api/schedule': route => success(route, {
      configured: baseSlots.length > 0, dayBoundary: { localTime: '00:00', timezone: 'Asia/Shanghai' },
      template: baseSlots.length ? toTemplate() : null, activityTags: tags, settings: focus, repetitionSettings,
    }),
    'PUT /api/schedule/template': async route => {
      const write = route.request().postDataJSON()
      writes.push(write)
      if (writes.length === 1) await first.promise
      if (writes.length <= 2) {
        await route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({
          code: 'UNAVAILABLE', type: 'about:blank', title: '保存失败', status: 503,
        }) })
        return
      }
      baseSlots = write.baseSlots
      await success(route, toTemplate())
    },
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(new URL('/schedule', origin).href)
  await expect(page.getByRole('button', { name: '启用空白作息' })).toHaveCount(0)
  await expect(page.getByText(/星期覆盖|版本历史/)).toHaveCount(0)
  await page.getByRole('button', { name: '打开时间网格' }).click()
  const edit = async (time: string, tag: string) => {
    await page.getByRole('button', { name: new RegExp(`^基础模板 ${time} –`) }).click()
    const editor = page.getByRole('dialog', { name: '编辑作息格子' })
    await editor.getByRole('button', { name: tag, exact: true }).click()
    await editor.getByRole('button', { name: '完成编辑' }).click()
  }
  await edit('08:00', '学习')
  try {
    await expect.poll(() => writes.length).toBe(1)
    await edit('10:00', '复习')
    await expect(page.getByRole('button', { name: /基础模板 10:00 – .*复习/ })).toBeVisible()
  } finally {
    first.resolve()
  }
  await expect(page.getByRole('alert').filter({ hasText: '保存失败' })).toBeVisible()
  await expect(page.getByRole('button', { name: /基础模板 08:00 – .*学习/ })).toBeVisible()
  await page.getByRole('button', { name: '重试', exact: true }).click()
  const payload = { baseSlots: [
    { startTime: '08:00', endTime: '09:00', activityTagId: '1', fixedOccupied: false },
    { startTime: '10:00', endTime: '11:00', activityTagId: '2', fixedOccupied: false },
  ] }
  await expect.poll(() => writes.slice(1)).toEqual([payload, payload])
  await expect(page.getByText('已保存', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.reload()
  await expect(page.getByRole('button', { name: /定位 10:00–11:00 复习/ })).toBeVisible()
})

test('单日例外首次创建后续写同一例外，删除后恢复基础模板', async ({ page, origin }) => {
  const post = deferred()
  const writes: { method: string; body: unknown }[] = []
  const slot = {
    timeRange: { startAt, endAt }, startLocal: businessDate + 'T00:00', endLocal: '2026-11-23T00:00',
    anchoredStart: true, anchoredEnd: true, activityTag: study, source: 'BASE_TEMPLATE',
    fixedOccupied: false, allocatable: true, continuedFrom: null, continuesUntil: null,
  }
  let exception: { exceptionId: string; businessDate: string; slots: typeof slot[]; editable: boolean; changedSlotSummary: string[] } | undefined
  async function write(route: Route) {
    const method = route.request().method()
    const body = route.request().postDataJSON()
    writes.push({ method, body })
    if (method === 'POST') await post.promise
    exception = {
      exceptionId: '7', businessDate, editable: true, changedSlotSummary: [],
      slots: body.slots.map((entry: { activityTagId: string; fixedOccupied: boolean }) => ({
        ...slot, activityTag: tags.find(tag => tag.activityTagId === entry.activityTagId), fixedOccupied: entry.fixedOccupied,
      })),
    }
    await success(route, exception, method === 'POST' ? 201 : 200)
  }
  await permit(page, {
    [`GET /api/days/${businessDate}`]: route => success(route, {
      day: {
        businessDate, startAt, endAt, zoneId: 'Asia/Shanghai', allowedActions: ['ADJUST_SCHEDULE'],
        blockedActions: [], planLayerFrozen: false, scheduleConfigured: true, relation: 'TODAY',
      },
      scheduleTrack: [], freeSlots: [], items: [], unplannedActivities: [], scheduleActivities: [],
      statusCounts: { notStarted: 0, inProgress: 0, completed: 0, incomplete: 0, total: 0, lifeItemCount: 0 },
      scheduleException: exception,
    }),
    'GET /api/activity-tags': route => success(route, { items: tags, total: tags.length }),
    'GET /api/schedule/effective': route => success(route, {
      days: [{ businessDate, slots: exception?.slots ?? [slot] }],
    }),
    'POST /api/schedule/exceptions': write,
    'PUT /api/schedule/exceptions/7': write,
    'DELETE /api/schedule/exceptions/7': route => {
      exception = undefined
      writes.push({ method: 'DELETE', body: route.request().postData() })
      return success(route, null)
    },
  })
  await page.goto(new URL(`/day/${businessDate}`, origin).href)
  const dateTrigger = page.getByRole('button', { name: /打开日期选择器/ })
  await dateTrigger.click()
  const calendar = page.getByRole('dialog', { name: '日历' })
  await expect(calendar.getByRole('button', { name: /2026年11月22日.*已选/ })).toBeFocused()
  await calendar.getByRole('button', { name: '上个月' }).click()
  await expect(calendar.getByText('2026年10月', { exact: true })).toBeVisible()
  await calendar.getByRole('button', { name: '下个月' }).click()
  await expect(calendar.getByText('2026年11月', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dateTrigger).toBeFocused()

  await page.setViewportSize({ width: 320, height: 640 })
  const more = page.getByRole('button', { name: '更多当日操作' })
  await more.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: '调整当日作息' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await expect(page.getByRole('menu')).toBeHidden()
  await page.setViewportSize({ width: 1440, height: 900 })

  const trigger = page.getByRole('button', { name: '调整当日作息' })
  const editor = page.getByRole('dialog', { name: '调整当日作息' })
  const tag = editor.getByRole('combobox', { name: '时段 1 活动标签' })
  await trigger.click()
  await expect(tag).toBeFocused()
  await expect(editor.getByRole('img', { name: '业务日时段占比' })).toBeVisible()
  await expect(editor.getByText('+1d', { exact: true })).toBeVisible()
  await tag.selectOption('2')
  await editor.getByRole('button', { name: '取消' }).click()
  await expect(trigger).toBeFocused()
  expect(writes).toEqual([])

  await trigger.click()
  await tag.selectOption('2')
  await editor.getByRole('button', { name: '保存作息', exact: true }).click()
  try {
    await expect.poll(() => writes.length).toBe(1)
    await expect(editor.getByRole('checkbox', { name: '固定占用' })).toBeDisabled()
    await expect(editor.getByRole('button', { name: '取消' })).toBeDisabled()
  } finally {
    post.resolve()
  }
  await expect(editor).toBeHidden()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await expect(tag).toHaveValue('2')
  await editor.getByRole('checkbox', { name: '固定占用' }).check()
  await editor.getByRole('button', { name: '保存作息', exact: true }).click()
  await expect(editor).toBeHidden()
  await expect.poll(() => writes).toEqual([
    { method: 'POST', body: { businessDate, slots: [{ start: null, end: null, activityTagId: '2', fixedOccupied: false }] } },
    { method: 'PUT', body: { slots: [{ start: null, end: null, activityTagId: '2', fixedOccupied: true }] } },
  ])
  await trigger.click()
  await editor.getByRole('button', { name: '恢复默认模板' }).click()
  await page.getByRole('button', { name: '确认删除' }).click()
  await expect.poll(() => writes.at(-1)).toEqual({ method: 'DELETE', body: null })
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('偏好保留复习间隔，标签停用时显示模板和单日例外引用', async ({ page, origin }) => {
  let settings = focus
  let intervals = repetitionSettings
  const patches: unknown[] = []
  await permit(page, {
    'GET /api/schedule': route => success(route, {
      configured: true, dayBoundary: { localTime: '00:00', timezone: 'Asia/Shanghai' },
      template: { baseSlots: [{
        startTime: '08:00', endTime: '09:00', activityTag: study, fixedOccupied: false, allocatable: true, crossesMidnight: false,
      }] },
      activityTags: tags, settings, repetitionSettings: intervals,
    }),
    'PATCH /api/schedule/settings': route => {
      const patch = route.request().postDataJSON()
      patches.push(patch)
      settings = { ...settings, ...patch }
      return success(route, settings)
    },
    'PATCH /api/repetition/settings': route => {
      const { baseVersion, ...patch } = route.request().postDataJSON()
      patches.push({ baseVersion, ...patch })
      intervals = { ...intervals, ...patch }
      return success(route, intervals)
    },
    'POST /api/activity-tags/1/disable': route => route.fulfill({
      status: 409, contentType: 'application/problem+json',
      body: JSON.stringify({
        type: 'about:blank', code: 'ACTIVITY_TAG_IN_USE', title: '活动标签仍被作息引用', status: 409,
        activityTagReferences: { templateSlotCount: 1, exceptionDates: [businessDate] },
      }),
    }),
  })
  await page.goto(new URL('/schedule', origin).href)
  await page.getByRole('button', { name: '时长与偏好' }).click()
  const preferences = page.getByRole('dialog', { name: '时长与偏好' })
  await expect(preferences.getByText('必须准点休息')).toHaveCount(0)
  await preferences.getByRole('spinbutton', { name: '每段专注' }).fill('45')
  await preferences.getByRole('spinbutton', { name: '休息' }).fill('0')
  await preferences.getByRole('switch', { name: /深度研究建议/ }).click()
  await preferences.getByRole('spinbutton', { name: '第 1 轮' }).fill('2')
  await preferences.getByRole('button', { name: '保存', exact: true }).click()
  await expect(preferences).toBeHidden()
  expect(patches).toEqual([{ focusMinutes: 45, restMinutes: 0, researchAdviceEnabled: false }, { baseVersion: 0, round1Days: 2 }])

  await page.getByRole('button', { name: '活动标签' }).click()
  const tagManager = page.getByRole('dialog', { name: '活动标签' })
  await tagManager.getByRole('button', { name: '停用学习' }).click()
  await tagManager.getByRole('button', { name: '确认停用' }).click()
  await expect(tagManager.getByRole('link', { name: '打开日计划' })).toHaveAttribute('href', '/day/' + businessDate)
  await tagManager.getByRole('button', { name: '定位' }).click()
  await expect(page.getByRole('button', { name: /基础模板 08:00 – .*学习/ })).toBeFocused()
})

test('桌面作息格子的编辑器位于视口内且可操作', async ({ page, origin }) => {
  await permit(page, {
    'GET /api/schedule': route => success(route, {
      configured: true, dayBoundary: { localTime: '00:00', timezone: 'Asia/Shanghai' },
      template: { baseSlots: [{
        startTime: '09:00', endTime: '10:00', activityTag: study, fixedOccupied: false, allocatable: true, crossesMidnight: false,
      }] },
      activityTags: tags, settings: focus, repetitionSettings,
    }),
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(new URL('/schedule', origin).href)
  const cell = page.getByRole('button', { name: /^基础模板 08:00 –/ })
  await cell.click()
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await expect(editor).toBeInViewport({ ratio: 1 })
  const studyButton = editor.getByRole('button', { name: '学习', exact: true })
  await studyButton.click()
  await expect(studyButton).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(editor).toBeHidden()
  await expect(cell).toBeFocused()
})
