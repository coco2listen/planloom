import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import type { TaskDetail, TaskExecutionDay } from '../src/features/task/types/task'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'
import { taskDetailFixture } from './task-detail-fixture'
import { componentEvidence } from './visual-evidence'

test.use({ initialClock: '2026-11-16T14:00:00Z' })

test('任务执行历史按完整业务日期分页，补录与浏览器加载保持顺序', async ({ page, service }, info) => {
  const { taskId, study } = await taskDetailFixture(page, service)
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE')
    const insertDay = db.prepare(`INSERT OR IGNORE INTO business_day
      (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
      SELECT ?, ?, ?, zone_id, boundary_time, id FROM day_boundary_setting ORDER BY effective_from_date DESC LIMIT 1`)
    const insertActivity = db.prepare(`INSERT INTO unplanned_activity
      (id, business_date, name, activity_tag_id, task_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    const insertSegment = db.prepare(`INSERT INTO execution_segment
      (id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    let id = 100
    for (let day = 0; day < 40; day++) {
      const start = Date.parse('2026-11-10T04:00:00+08:00') - day * 86_400_000
      const date = new Date(start + 8 * 3_600_000).toISOString().slice(0, 10)
      insertDay.run(date, start, start + 86_400_000)
      for (let index = 0; index < (day === 7 ? 2 : 1); index++) {
        const actual = start + (index + 5) * 3_600_000
        insertActivity.run(id, date, '历史练习', study, taskId, actual, actual)
        insertSegment.run(id, id, date, actual, actual + 600_000, actual, actual)
        id++
      }
    }
    db.exec('COMMIT')
  } finally {
    db.close()
  }
  const web = { 'Sec-Fetch-Site': 'same-origin' }
  const path = service.url + '/api/tasks/' + taskId + '/execution-history'
  type History = { items: TaskExecutionDay[]; total: number; nextCursor: string | null }
  async function list(query = '', headers: Record<string, string> = web) {
    const response = await page.request.get(path + query, { headers })
    const data = await response.json()
    return { status: response.status(), code: data.code, data: data.data as History }
  }
  const first = await list()
  if (!first.data) throw new Error(JSON.stringify(first))
  const max = await list('?limit=30')
  const from = (before: string) => '?' + new URLSearchParams({ before })
  const bad = await Promise.all([list('?limit=31'), list('?limit=0'), list('?before=2026-11-16')])
  const forbidden = await list('', { Authorization: 'Bearer ' + await service.mcpToken() })
  const missing = await page.request.get(service.url + '/api/tasks/1/execution-history', { headers: web })
  const detail = (await (await page.request.get(service.url + '/api/tasks/' + taskId, { headers: web })).json()).data as TaskDetail
  await service.setClock('2026-11-17T14:00:00Z')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const write = await page.request.post(service.url + '/api/days/2026-11-17/unplanned-activities', {
    headers: { ...web, Origin: service.url, 'X-XSRF-TOKEN': decodeURIComponent(csrf.value), 'Idempotency-Key': 'history-newest' },
    data: { name: '翻页期间补录', taskId, activityTagId: study },
  })
  if (!write.ok()) throw new Error(await write.text())
  const second = await list(from(first.data.nextCursor!))
  const third = await list(from(second.data.nextCursor!))
  const last = await list(from(third.data.nextCursor!))
  const startAfterRecent = await list(from(detail.executionHistoryNextCursor!))
  const dateDigest = (history: History) => ({
    count: history.items.length, total: history.total, from: history.items[0]?.businessDate,
    to: history.items.at(-1)?.businessDate, more: history.nextCursor !== null,
  })

  await page.goto(service.url + '/day/2026-11-16')
  await page.getByRole('link', { name: '刷 MySQL 面试题', exact: true }).click()
  await page.getByRole('heading', { name: '刷 MySQL 面试题', exact: true }).waitFor()
  await page.locator('summary').filter({ hasText: '执行历史' }).click()
  const more = page.getByRole('button', { name: '加载更多', exact: true })
  await more.waitFor()
  const layouts = []
  const formal = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready)
    const folder = viewport.width === 1440 ? 'formal' : 'narrow-formal'
    const reference = await readFile(new URL('./fixtures/design/' + folder
      + '/task-detail_变体_执行历史_加载更多.png', import.meta.url))
    const region = { top: 56, bottom: viewport.height }
    const result = await componentEvidence(info, '任务执行历史-' + viewport.width,
      await page.screenshot({ animations: 'disabled' }), reference, region, region)
    layouts.push({ width: viewport.width, overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) })
    formal.push({ width: viewport.width, withinTolerance: result.differingPixels <= 7_000 })
  }

  const loading = Promise.withResolvers<void>()
  const pattern = '**/execution-history?*'
  await page.route(pattern, async route => {
    await loading.promise
    await route.abort('failed')
  }, { times: 1 })
  const history = page.locator('.task-history-day time')
  await more.focus()
  await page.keyboard.press('Enter')
  const pending = page.getByRole('button', { name: '正在加载…', exact: true })
  await pending.waitFor()
  const shownWhileLoading = await history.count()
  const loadingFocus = await pending.evaluate(node => node === document.activeElement)
  loading.resolve()
  const error = await page.getByRole('alert').innerText()
  const shownAfterError = await history.count()
  const retry = page.getByRole('button', { name: '重试', exact: true })
  const retryFocus = await retry.evaluate(node => node === document.activeElement)
  await retry.click()
  await more.waitFor()
  const browser = await history.allTextContents()
  const previousTask = new URL(page.url()).pathname
  const recentLink = page.locator('.task-history-day').last().getByRole('link', { name: '查看当日', exact: true })
  const dayPath = await recentLink.getAttribute('href')
  await recentLink.scrollIntoViewIfNeeded()
  await recentLink.focus()
  const viewedAt = await page.evaluate(() => window.scrollY)
  await page.keyboard.press('Enter')
  await page.waitForURL(service.url + dayPath)
  const targetDay = new URL(page.url()).pathname
  await page.goBack()
  const returned = page.locator('.task-history-day').getByRole('link', { name: '查看当日', exact: true }).and(page.locator(`a[href="${dayPath}"]`))
  await returned.waitFor()
  const afterReturn = await returned.evaluate(async (link, at) => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    const bounds = link.getBoundingClientRect()
    return { scrolled: scrollY > 0, sameScroll: Math.abs(scrollY - at) < 1,
      focused: link === document.activeElement, visible: bounds.top >= 0 && bounds.bottom <= innerHeight }
  }, viewedAt)
  expect(JSON.stringify({ loadingFocus, retryFocus, destinationWasOriginalDate: dayPath === targetDay, sameTask: new URL(page.url()).pathname === previousTask,
    sameLoadedDates: await history.count() === browser.length, afterReturn }, null, 2) + '\n').toMatchSnapshot('task-execution-history-return.json')
  expect(JSON.stringify({
    first: dateDigest(first.data), max: dateDigest(max.data),
    following: [second, third, last].map(row => dateDigest(row.data)),
    uniqueDates: new Set([first, second, third, last].flatMap(row => row.data.items.map(day => day.businessDate))).size,
    sameDate: first.data.items.find(day => day.businessDate === '2026-11-03')?.entries.length,
    historyStart: startAfterRecent.data.items[0]?.businessDate,
    detail: [detail.recentExecutionDays.length, detail.executionDayCount, detail.investment.ownActualSeconds],
    invalid: [...bad, forbidden].map(row => [row.status, row.code]), missing: missing.status(), shownWhileLoading, shownAfterError, error, browser, layouts,
  }, null, 2) + '\n').toMatchSnapshot('s3-task-execution-history.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('s3-task-execution-history-formal.json')
  }
})

for (const date of ['2026-11-12', '2026-11-13', '2026-11-15', '2026-11-16']) {
  for (const moveWorkspace of [false, true]) {
    const name = moveWorkspace ? '旧历史条目的执行展开状态不会应用于另一规划空间的相同任务'
      : '服务重启后同一规划空间恢复执行历史位置'
    test(`${name}（${date}）`, async ({ page, service }) => {
      const { data } = await goalTestSession(page, service)
      const { taskId } = await taskDetailFixture(page, service)
      const taskPath = '/tasks/' + taskId
      const dayPath = '/day/' + date
      await page.goto(service.url + taskPath)
      const history = page.locator('.task-history-panel')
      await history.locator('summary').click()
      const link = history.getByRole('link', { name: '查看当日', exact: true })
        .and(page.locator(`a[href="${dayPath}"]`))
      await link.scrollIntoViewIfNeeded()
      await link.focus()
      const viewedAt = await page.evaluate(() => window.scrollY)
      // 独立模型以离开页面时的工作区为归属，并保存用户实际选择的日期与滚动位置。
      const saved = new Map([[(await service.readWorkspace()).database.path, { dayPath, viewedAt }]])
      await page.keyboard.press('Enter')
      await page.waitForURL(service.url + dayPath)
      await page.locator('.day-plan-header').waitFor()
      if (moveWorkspace) {
        await data('POST', '/settings/planning-space/relocation', {
          mode: 'MOVE', directory: join(service.userHome, 'history-workspace'), deleteOldDirectory: false,
        })
      }
      await service.stopProcess()
      await page.getByRole('button', { name: '服务不可用，刷新状态', exact: true }).waitFor()
      await service.restartInitialized()
      await page.getByRole('button', { name: '已连接，刷新状态', exact: true }).waitFor()
      await page.goBack()
      await page.getByRole('heading', { name: '刷 MySQL 面试题', exact: true }).waitFor()
      const expected = saved.get((await service.readWorkspace()).database.path)
      const actual = await history.evaluate(async (node: HTMLDetailsElement) => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        const active = document.activeElement
        const focused = active instanceof HTMLAnchorElement && node.contains(active) ? active : undefined
        const bounds = focused?.getBoundingClientRect()
        return {
          historyOpen: node.open,
          focusedDay: focused?.getAttribute('href') ?? null,
          withinViewport: !!bounds && bounds.top >= 0 && bounds.bottom <= innerHeight,
          scroll: window.scrollY,
        }
      })
      const sameTask = new URL(page.url()).pathname === taskPath
      const model = expected ? {
        open: true, focused: expected.dayPath, onScreen: true, restoredScroll: true,
      } : {
        open: false, focused: null, onScreen: false, restoredScroll: null,
      }
      const projection = {
        open: actual.historyOpen, focused: actual.focusedDay, onScreen: actual.withinViewport,
        restoredScroll: expected ? Math.abs(actual.scroll - expected.viewedAt) < 1 : null,
      }
      const differences = Object.entries(model).flatMap(([key, value]) =>
        projection[key as keyof typeof projection] === value ? [] : [{ key, expected: value,
          actual: projection[key as keyof typeof projection] }])
      expect(JSON.stringify({ sameTask, expectedScope: Boolean(expected) === !moveWorkspace, differences }) + '\n')
        .toMatchSnapshot('task-execution-history-return-scope.json')
      if (moveWorkspace) {
        expect(JSON.stringify({
          changedWorkspace: !expected, sameTask, historyOpen: actual.historyOpen,
        }, null, 2) + '\n').toMatchSnapshot('task-execution-history-workspace.json')
      }
    })
  }
}
