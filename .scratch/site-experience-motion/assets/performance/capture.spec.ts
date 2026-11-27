import { expect, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { prepareWorkspace, test } from '../../../../web/tests/isolated-server'
import { goalTestSession } from '../../../../web/tests/goal-detail-fixture'
import { seedStatsAnalysisBoard } from '../../../../web/tests/stats-fixture'

const dir = process.env.PLANLOOM_TRACE_DIR
const requestedRates = (process.env.PLANLOOM_TRACE_RATES ?? '1,4').split(',').map(Number)
const runs = Number(process.env.PLANLOOM_TRACE_RUNS ?? 6)
const categories = [
  '-*', 'devtools.timeline', 'toplevel', 'blink.user_timing', 'loading', 'input',
  'latencyInfo', 'benchmark', 'cc', 'viz', 'disabled-by-default-devtools.timeline',
  'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.timeline.inputs',
]
const today = '2026-11-19'
const tomorrow = '2026-11-20'
type Session = Awaited<ReturnType<typeof goalTestSession>>

function signal() {
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  return { pending, release }
}

const frames = (page: Page) => page.evaluate(() => new Promise<void>(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

async function mark(page: Page, label: string) {
  await page.evaluate(label => performance.mark('planloom:' + label), label)
}

async function interaction(page: Page, label: string, action: () => Promise<unknown>) {
  await mark(page, label + ':input')
  await action()
  await frames(page)
  await mark(page, label + ':observed')
}

async function environment(page: Page) {
  await page.bringToFront()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await frames(page)
  return page.evaluate(() => ({
    visibility: document.visibilityState, focused: document.hasFocus(),
    viewport: [innerWidth, innerHeight], dpr: devicePixelRatio,
    fonts: getComputedStyle(document.body).fontFamily, pingFangAvailable: document.fonts.check('16px "PingFang SC"', '时段'),
    colorScheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }))
}

async function collect(page: Page, name: string, rate: number, run: number, seed: object, action: () => Promise<unknown>) {
  const settings = await environment(page)
  expect(JSON.stringify({ visible: settings.visibility, focused: settings.focused, dpr: settings.dpr }) + '\n')
    .toMatchSnapshot('foreground.json')
  const target = await page.context().newCDPSession(page)
  const browser = page.context().browser()!
  const client = await browser.newBrowserCDPSession()
  await target.send('Emulation.setCPUThrottlingRate', { rate })
  if (run === 0) {
    try { await action() } finally { await target.detach(); await client.detach() }
    return
  }

  const prefix = join(dir!, `${name}-${rate}x-${run}`)
  const start = performance.now()
  const complete = new Promise<{ stream?: string, dataLossOccurred: boolean }>(resolve =>
    client.once('Tracing.tracingComplete', resolve))
  await client.send('Tracing.start', { categories: categories.join(','), transferMode: 'ReturnAsStream' })
  let observation: unknown
  let problem: unknown
  try {
    await mark(page, 'scenario:start')
    observation = await action()
    await frames(page)
    await mark(page, 'scenario:stable')
  } catch (error) {
    problem = error
  } finally {
    await client.send('Tracing.end')
    const { stream, dataLossOccurred } = await complete
    if (!stream) throw new Error('CDP did not return a trace stream')
    const trace = []
    while (true) {
      const next = await client.send('IO.read', { handle: stream, size: 1_048_576 })
      trace.push(Buffer.from(next.data, next.base64Encoded ? 'base64' : 'utf8'))
      if (next.eof) break
    }
    await client.send('IO.close', { handle: stream })
    const elapsedMs = performance.now() - start
    await writeFile(prefix + '.json.gz', gzipSync(Buffer.concat(trace)))
    await writeFile(prefix + '.sample.json', JSON.stringify({
      name, rate, run, browser: browser.version(), settings, seed, categories,
      browserMode: test.info().project.use.headless === false ? 'headed' : 'headless',
      screenshots: false, networkThrottle: null, elapsedMs, dataLossOccurred, observation,
      ...(problem ? { error: String(problem) } : {}),
    }, null, 2) + '\n')
    await target.detach()
    await client.detach()
    if (dataLossOccurred) throw new Error('Chromium reported trace data loss')
    if (problem) throw problem
  }
}

async function addDraft(session: Session, count: number) {
  const { data, mcp } = session
  const meal = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'MEAL')
  await data('PATCH', '/activity-tags/' + meal.activityTagId, { baseVersion: meal.version, includeInPlan: true })
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '12:00', endTime: '19:00', activityTagId: meal.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  })
  const local = (minutes: number) => tomorrow + 'T' + Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0')
  return data('PUT', '/days/' + tomorrow + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: '依据当日作息安排连续时段。', unscheduledTasks: [],
    items: Array.from({ length: count }, (_, index) => ({
      kind: 'LIFE', activityTagId: meal.activityTagId, aiReason: `核对有效作息，第 ${index + 1} 项`,
      timeRange: { start: { local: local(720 + index * 20) }, end: { local: local(730 + index * 20) } },
    })),
  }, mcp)
}

async function addLongLists(session: Session, count: number) {
  for (const index of Array.from({ length: count }, (_, i) => i + 1)) {
    await session.createGoal({ name: `领域练习 ${String(index).padStart(2, '0')} · 每周核对计划与执行差异并回顾` })
    await session.createTask({ name: `每周安排 ${String(index).padStart(2, '0')} · 整理调研材料与补充观察记录` })
  }
}

test.skip(!dir, 'Set PLANLOOM_TRACE_DIR to write raw Chrome traces')
test.beforeAll(async () => { if (dir) await mkdir(dir, { recursive: true }) })

for (const rate of requestedRates) {
  for (let run = 0; run < runs; run++) {
    const label = ` [${rate}x ${run === 0 ? 'warm-up' : run}]`

    if (process.env.PLANLOOM_TRACE_PUBLISH_SPLIT === '1') {
      test('publish-lost-receipt-split' + label, async ({ page, service }) => {
        const session = await goalTestSession(page, service)
        await addDraft(session, 20)
        await page.goto(service.url + '/day/' + tomorrow + '/draft')
        await page.getByRole('button', { name: '发布草稿', exact: true }).click()
        const confirm = page.getByRole('button', { name: '确认发布', exact: true })
        const busy = page.getByRole('button', { name: '提交中…', exact: true })
        const read = page.getByRole('button', { name: '读取最新结果', exact: true })
        const destination = page.getByRole('button', { name: '版本历史', exact: true })
        await confirm.waitFor()
        const request = signal()
        const release = signal()
        const attempts: { key: string | undefined, body: string | null, status: number }[] = []
        await page.route(/\/api\/drafts\/\d+\/publish$/, async route => {
          request.release()
          await release.pending
          const response = await route.fetch()
          attempts.push({ key: route.request().headers()['idempotency-key'], body: route.request().postData(), status: response.status() })
          if (attempts.length === 1) await route.abort('failed')
          else await route.fulfill({ response })
        })
        try {
          await collect(page, 'publish-lost-receipt-split', rate, run, { draftItems: 20, date: tomorrow }, async () => {
            await interaction(page, 'publish-confirm-busy', async () => {
              await confirm.press('Enter')
              await busy.waitFor()
            })
            await request.pending
            const automatic = process.env.PLANLOOM_TRACE_PUBLISH_SIDE === 'after'
            await interaction(page, automatic ? 'publish-automatic-recovery' : 'publish-manual-recovery-entry', async () => {
              release.release()
              await (automatic ? destination : read).waitFor()
            })
            if (!automatic) {
              await interaction(page, 'publish-manual-read', async () => {
                await read.press('Enter')
                await page.getByRole('button', { name: '已读取，可手动重试', exact: true }).waitFor()
              })
              await interaction(page, 'publish-manual-replay', async () => {
                await page.getByRole('button', { name: '按原请求重试', exact: true }).press('Enter')
                await destination.waitFor()
              })
            }
            return { automatic, statuses: attempts.map(attempt => attempt.status),
              keysIdentical: attempts.length === 2 && attempts[0].key === attempts[1].key,
              bodiesIdentical: attempts.length === 2 && attempts[0].body === attempts[1].body }
          })
        } finally { release.release() }
      })
      continue
    }

    test('cold-day' + label, async ({ page, service, browser }) => {
      await prepareWorkspace(page, service.url)
      const context = await browser.newContext({
        locale: 'zh-CN', timezoneId: 'Asia/Shanghai', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
        reducedMotion: 'no-preference', colorScheme: 'light',
      })
      try {
        const cold = await context.newPage()
        await collect(cold, 'cold-day', rate, run, { cold: 'new browser context, prestarted backend', businessDate: today }, async () => {
          await interaction(cold, 'first-day', async () => {
            await cold.goto(service.url + '/day/' + today)
            await cold.getByRole('button', { name: '前一天', exact: true }).waitFor()
            await cold.evaluate(() => document.fonts.ready.then(() => undefined))
          })
        })
      } finally { await context.close() }
    })

    test('publish-timer-review' + label, async ({ page, service }) => {
      const session = await goalTestSession(page, service)
      const count = 20
      await addDraft(session, count)
      const target = service.url + '/day/' + tomorrow
      await page.goto(target)
      await page.getByRole('link', { name: '审阅草稿' }).click()
      const publish = page.getByRole('button', { name: '发布草稿', exact: true })
      await publish.waitFor()
      await collect(page, 'publish-timer-review', rate, run, { draftItems: count, date: tomorrow }, async () => {
        const response = page.waitForResponse(resp => /\/drafts\/\d+\/publish$/.test(resp.url()) && resp.request().method() === 'POST')
        await interaction(page, 'open-publish', () => publish.click())
        await interaction(page, 'confirm-publish', async () => {
          await page.getByRole('button', { name: '确认发布', exact: true }).click()
          if (!(await response).ok()) throw new Error('publish did not commit')
          await page.waitForURL('**/day/' + tomorrow)
          await page.getByRole('button', { name: '版本历史', exact: true }).waitFor()
        })
        await service.setClock('2026-11-20T04:00:00Z')
        await page.reload()
        const start = page.getByRole('button', { name: '开始计时', exact: true })
        const stop = page.getByRole('button', { name: '现在停止', exact: true })
        await interaction(page, 'timer-start', async () => { await start.first().click(); await stop.waitFor() })
        await service.setClock('2026-11-20T04:05:00Z')
        await interaction(page, 'timer-switch', async () => {
          await start.first().click()
          const confirm = page.getByRole('alertdialog').or(page.getByRole('dialog'))
          await confirm.getByRole('button', { name: /切换|停止并开始/ }).click()
          await confirm.waitFor({ state: 'hidden' })
        })
        await service.setClock('2026-11-20T04:10:00Z')
        await interaction(page, 'timer-stop', async () => { await stop.click(); await stop.waitFor({ state: 'hidden' }) })
        await interaction(page, 'review-enter', async () => {
          await page.getByRole('link', { name: '开始复盘', exact: true }).click()
          await page.getByRole('button', { name: '确认今日复盘', exact: true }).waitFor()
        })
        await interaction(page, 'review-confirm', async () => {
          await page.getByRole('button', { name: '确认今日复盘', exact: true }).click()
          await page.getByRole('button', { name: '确认复盘', exact: true }).click()
          await page.getByText('复盘 · 已确认', { exact: true }).waitFor()
        })
      })
    })

    test('archive-undo' + label, async ({ page, service }) => {
      const session = await goalTestSession(page, service)
      await addLongLists(session, 28)
      const name = '撤销前态 · 按原状态返回'
      const { goal: { goal } } = await session.createGoal({ name })
      const path = '/goals/' + goal.goalId
      const preview = await session.data('POST', path + '/cancel/preview', { baseVersion: 0 })
      await session.data('POST', path + '/cancel', { baseVersion: 0, previewBasis: preview.previewBasis })
      await page.goto(service.url + '/goals?status=cancelled')
      const row = page.getByRole('link', { name, exact: true })
      await row.waitFor()
      await collect(page, 'archive-undo', rate, run, { goalCount: 29, taskCount: 28 }, async () => {
        const archive = page.getByRole('button', { name: '归档', exact: true })
        const undo = page.getByRole('button', { name: '撤销', exact: true })
        await interaction(page, 'goal-open', async () => { await row.press('Enter'); await archive.waitFor() })
        await interaction(page, 'goal-archive', async () => { await archive.press('Enter'); await undo.waitFor() })
        const crumb = page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '目标' })
        await interaction(page, 'goal-return', async () => { await crumb.press('Enter'); await row.waitFor({ state: 'hidden' }) })
        const stableUndo = await undo.isVisible()
        if (stableUndo) await interaction(page, 'archive-undo-from-list', () => undo.press('Enter'))
        else await interaction(page, 'archive-baseline-ordinary-reverse', async () => {
          await page.goBack()
          await page.getByRole('button', { name: '取消归档', exact: true }).press('Enter')
        })
        return { stableUndo }
      })
    })

    test('schedule-motion' + label, async ({ page, service }) => {
      const { data } = await goalTestSession(page, service)
      const { items } = await data('GET', '/activity-tags')
      const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
      const hours = Array.from({ length: 12 }, (_, index) => index + 8)
      await data('PUT', '/schedule/template', { baseSlots: hours.map(hour => ({
        startTime: String(hour).padStart(2, '0') + ':00', endTime: String(hour + 1).padStart(2, '0') + ':00',
        activityTagId: work.activityTagId, fixedOccupied: hour % 2 === 0,
      })), weekdayOverrides: [] })
      await page.goto(service.url + '/schedule')
      const matrix = page.getByRole('region', { name: '作息周矩阵', exact: true })
      const monday = matrix.getByRole('group', { name: '星期一', exact: true })
      const cell = (hour: string) => monday.getByRole('button', { name: new RegExp(`^星期一 ${hour}:00 –`) })
      await cell('12').scrollIntoViewIfNeeded()
      const first = (await cell('10').boundingBox())!
      const last = (await cell('12').boundingBox())!
      const editor = page.getByRole('dialog', { name: '编辑作息格子' })
      const start = editor.getByRole('textbox', { name: '开始时间' })
      const roll = page.getByRole('dialog', { name: '开始时间滚轮' })
      const minutes = roll.getByRole('listbox', { name: '分钟', exact: true })
      const cells = await matrix.getByRole('button').count()
      await collect(page, 'schedule-motion', rate, run, { explicitSlots: hours.length, matrixButtons: cells }, async () => {
        await interaction(page, 'matrix-drag-select', async () => {
          await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2)
          await page.mouse.down()
          await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, { steps: 10 })
          await page.mouse.up()
          await editor.getByText('已选 3 格', { exact: true }).waitFor()
          await page.keyboard.press('Escape')
          await editor.waitFor({ state: 'hidden' })
        })
        await interaction(page, 'time-wheel-open', async () => {
          await matrix.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
          await start.fill('09:30')
          await start.click({ position: { x: 34, y: 15 } })
          await minutes.focus()
        })
        const box = (await minutes.boundingBox())!
        const x = box.x + box.width / 2
        const y = box.y + box.height / 2
        await minutes.evaluate(node => {
          node.addEventListener('gotpointercapture', event => node.setAttribute('data-trace-pointer', String((event as PointerEvent).pointerId)))
          node.addEventListener('lostpointercapture', () => node.setAttribute('data-trace-lost', 'true'))
        })
        await interaction(page, 'wheel-native-lost-capture', async () => {
          await page.mouse.move(x, y)
          await page.mouse.down()
          await page.mouse.move(x, y - 56, { steps: 10 })
          const pointer = Number(await minutes.getAttribute('data-trace-pointer'))
          await minutes.evaluate((node, pointer) => node.releasePointerCapture(pointer), pointer)
          await page.mouse.move(x, y - 65)
          await page.mouse.up()
        })
        await interaction(page, 'wheel-keyboard-takeover', async () => {
          await page.mouse.move(x, y)
          await page.mouse.down()
          await page.mouse.move(x, y - 56, { steps: 10 })
          await page.keyboard.press('ArrowDown')
          await page.mouse.move(x, y - 84, { steps: 4 })
          await page.mouse.up()
        })
        const value = await start.inputValue()
        const captured = await minutes.getAttribute('data-trace-lost')
        await interaction(page, 'wheel-escape', () => page.keyboard.press('Escape'))
        return { value, captured }
      })
    })

    test('disconnect-readback' + label, async ({ page, service }) => {
      await prepareWorkspace(page, service.url)
      await page.goto(service.url + '/settings?category=data')
      const connected = page.getByRole('button', { name: '已连接，刷新状态', exact: true })
      const unavailable = page.getByRole('button', { name: '服务不可用，刷新状态', exact: true })
      await connected.waitFor()
      const waitForSettings = process.env.PLANLOOM_TRACE_SETTLED_SETTINGS === '1'
      if (waitForSettings) {
        await page.getByRole('button', { name: '复制规划空间位置', exact: true }).waitFor()
        await page.getByRole('region', { name: 'AI 集成', exact: true }).getByRole('heading', { name: 'Codex', exact: true }).waitFor()
        await page.getByText('运行中（非受管进程）', { exact: true }).waitFor()
        await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== 'running'))
      }
      const observeStatus = process.env.PLANLOOM_TRACE_OBSERVE_CONNECTION === '1'
      const offline = signal()
      const recovered = signal()
      if (observeStatus) {
        await page.exposeBinding('reportPlanloomConnection', (_source, status: string) => {
          if (status === 'unavailable') offline.release()
          if (status === 'connected') recovered.release()
        })
        await connected.evaluate(initial => {
          const report = (window as unknown as { reportPlanloomConnection: (status: string) => Promise<void> })
            .reportPlanloomConnection
          let button: Element | null = initial
          let previous = button.getAttribute('data-status')
          let wasOffline = false
          const observer = new MutationObserver(records => {
            if (button?.isConnected && !records.some(record => record.target === button)) return
            button = document.querySelector('.topbar .connection')
            const status = button?.getAttribute('data-status')
            if (!status || status === previous) return
            previous = status
            performance.mark('planloom:connection-dom-' + status)
            if (status === 'unavailable') wasOffline = true
            if (status === 'connected' && !wasOffline) return
            void report(status)
            if (status === 'connected') observer.disconnect()
          })
          observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['data-status'] })
        })
      }
      await collect(page, 'disconnect-readback', rate, run, { date: today, mode: 'real service restart',
        ...(waitForSettings && { initialView: 'all settings initially read' }),
        ...(observeStatus && { statusWait: 'attribute observer' }) }, async () => {
        const previousPid = (await service.health()).pid
        const start = performance.now()
        await service.stopProcess()
        const stopMs = performance.now() - start
        await interaction(page, 'offline-indicator', () => observeStatus ? offline.pending : unavailable.waitFor())
        let restartMs = 0
        await interaction(page, 'recovery-readback', async () => {
          const restart = performance.now()
          await service.restartInitialized()
          restartMs = performance.now() - restart
          await (observeStatus ? recovered.pending : connected.waitFor())
        })
        return { changedPid: previousPid !== (await service.health()).pid, stopMs, restartMs }
      })
    })

    test('narrow-date-filter' + label, async ({ page, service }) => {
      const session = await goalTestSession(page, service)
      await addLongLists(session, 32)
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(service.url + '/day/' + today)
      const previous = page.getByRole('button', { name: '前一天', exact: true })
      await previous.waitFor()
      const directInput = process.env.PLANLOOM_TRACE_DIRECT_INPUT_BOUNDARIES === '1'
      const pilot = process.env.PLANLOOM_TRACE_PILOT === '1'
      const dayHeading = (day: number) => page.getByRole('heading', { level: 1, name: new RegExp(`^${day}日`) })
      const boundaries: Record<string, string> = {}
      if (pilot) {
        await dayHeading(19).waitFor()
        boundaries.initial = await dayHeading(19).innerText()
      }
      const goalList = page.getByRole('region', { name: '目标列表', exact: true })
      const includeArchived = page.getByRole('checkbox', { name: '包含已归档', exact: true })
      await collect(page, 'narrow-date-filter', rate, run, { goals: 32, tasks: 32, date: today,
        ...(directInput && { navigation: 'in-app link, then visible goals' }),
        ...(pilot && { boundaries: 'rendered DOM' }) }, async () => {
        await interaction(page, 'previous-day', async () => {
          await previous.press('Enter')
          await page.waitForURL('**/day/2026-11-18')
          if (pilot) boundaries.previousDay = await dayHeading(18).innerText()
        })
        await interaction(page, 'next-day', async () => {
          await page.getByRole('button', { name: '后一天', exact: true }).press('Enter')
          await page.waitForURL('**/day/' + today)
          if (pilot) boundaries.nextDay = await dayHeading(19).innerText()
        })
        const dayOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        if (directInput) {
          await interaction(page, 'goals-navigation', async () => {
            await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '目标', exact: true }).click()
            await goalList.locator('.goal-card-link').first().waitFor()
            if (pilot) boundaries.goalList = await goalList.getByRole('status').innerText()
          })
        } else {
          await page.goto(service.url + '/goals')
        }
        const filters = page.getByRole('button', { name: '筛选目标', exact: true })
        await interaction(page, 'goal-filter-open', async () => {
          await filters.click()
          if (pilot) {
            await includeArchived.waitFor()
            boundaries.filterBefore = String(await includeArchived.isChecked())
          }
        })
        await includeArchived.check()
        await interaction(page, 'goal-filter-apply', async () => {
          if (!directInput) return page.getByRole('button', { name: '应用筛选', exact: true }).click()
          const readback = page.waitForResponse(response => {
            const url = new URL(response.url())
            return url.pathname === '/api/goals' && url.searchParams.get('includeArchived') === 'true' && response.ok()
          })
          await page.getByRole('button', { name: '应用筛选', exact: true }).click()
          await readback
          await page.locator('.goal-list[aria-busy="false"] .goal-card-link').first().waitFor()
          if (pilot) {
            await includeArchived.waitFor({ state: 'hidden' })
            const chip = page.getByRole('group', { name: '已应用筛选', exact: true })
              .getByRole('button', { name: '移除归档筛选，包含已归档', exact: true })
            await chip.waitFor()
            boundaries.appliedFilter = await chip.innerText()
            boundaries.filteredList = await goalList.getByRole('status').innerText()
          }
        })
        return { dayOverflow, ...(pilot && { boundaries }) }
      })
    })

    test('stats-switch' + label, async ({ page, service }) => {
      await prepareWorkspace(page, service.url)
      seedStatsAnalysisBoard((await service.readWorkspace()).database.path)
      await page.goto(service.url + '/stats')
      const main = page.locator('.stats-main-plot')
      await main.waitFor()
      await collect(page, 'stats-switch', rate, run, { fixture: 'seedStatsAnalysisBoard', recordedMonthDays: 16, earlierMonths: 5 }, async () => {
        await interaction(page, 'open-stats-scope', () => page.getByRole('button', { name: '统计范围', exact: true }).click())
        await interaction(page, 'choose-stats-scope', () => page.getByRole('button', { name: 'Java 后端', exact: true }).click())
        await interaction(page, 'stats-day', async () => {
          await page.getByRole('button', { name: '日', exact: true }).click()
          await page.getByRole('heading', { name: '近 14 天投入', exact: true }).waitFor()
        })
        await interaction(page, 'stats-month', async () => {
          await page.getByRole('button', { name: '月', exact: true }).click()
          await page.getByRole('heading', { name: '近 6 个月投入', exact: true }).waitFor()
        })
      })
    })

    test('settings-anchor' + label, async ({ page, service }) => {
      await prepareWorkspace(page, service.url)
      await page.setViewportSize({ width: 735, height: 900 })
      const started = signal()
      const release = signal()
      await page.route('**/api/integrations', async route => {
        started.release()
        await release.pending
        await route.continue()
      })
      await page.goto(service.url + '/settings?category=data')
      await started.pending
      await page.getByRole('button', { name: '复制规划空间位置', exact: true }).waitFor()
      const anchor = () => page.locator('#settings-data').evaluate(node => Math.round(node.getBoundingClientRect().top))
      const directInput = process.env.PLANLOOM_TRACE_DIRECT_INPUT_BOUNDARIES === '1'
      try {
        await collect(page, 'settings-anchor', rate, run, { fromWidth: 735, toWidth: 390, delayed: '/api/integrations',
          ...(directInput && { input: 'separate pointer entry and wheel' }) }, async () => {
          await interaction(page, 'settings-resize', () => page.setViewportSize({ width: 390, height: 844 }))
          const beforeTop = await anchor()
          await interaction(page, 'settings-release-readback', async () => {
            release.release()
            await page.getByRole('region', { name: 'AI 集成', exact: true }).getByRole('heading', { name: 'Codex', exact: true }).waitFor()
          })
          const afterTop = await anchor()
          const afterScrollY = await page.evaluate(() => scrollY)
          if (directInput) await interaction(page, 'settings-pointer-entry', () => page.mouse.move(275, 430))
          await interaction(page, 'settings-user-scroll', async () => {
            if (!directInput) await page.mouse.move(275, 430)
            await page.mouse.wheel(0, -240)
            await page.waitForFunction(old => scrollY < old, afterScrollY)
          })
          return { beforeTop, afterTop }
        })
      } finally { release.release() }
    })

    test('pending-confirm' + label, async ({ page, service }) => {
      const { createGoal, data, mcp } = await goalTestSession(page, service)
      const { goal: { goal, milestones: [milestone] } } = await createGoal({
        name: '性能样本 · 交付订单服务',
        milestones: [{ clientRef: 'order', name: '完成订单接口', expectedDate: '2026-11-30' }],
      })
      const proposal = (await data('PATCH', '/milestones/' + milestone.milestoneId, {
        baseVersion: 0, expectedDate: '2026-12-20', aiNote: '等待接口测试结果。',
      }, mcp)).pendingChange
      await page.goto(service.url + '/goals/' + goal.goalId)
      await page.getByRole('button', { name: '待确认变更 1', exact: true }).press('Enter')
      const review = page.getByRole('region', { name: '待确认变更', exact: true })
      const confirm = review.getByRole('button', { name: '确认执行', exact: true })
      const busy = review.getByRole('button', { name: '执行中…', exact: true })
      await confirm.waitFor()
      const reached = signal()
      const release = signal()
      let backendMs: number | undefined
      await page.route('**/api/pending-changes/' + proposal.pendingChangeId + '/confirm', async route => {
        const start = performance.now()
        const response = await route.fetch()
        backendMs = performance.now() - start
        reached.release()
        await release.pending
        await route.fulfill({ response })
      })
      try {
        await collect(page, 'pending-confirm', rate, run, { pendingItems: 1 }, async () => {
          await interaction(page, 'pending-enter-to-busy', async () => { await confirm.press('Enter'); await busy.waitFor() })
          await reached.pending
          const settings = page.getByRole('link', { name: '设置', exact: true })
          const focused = () => settings.evaluate(node => node === document.activeElement)
          await interaction(page, 'pending-tab-to-focus', async () => {
            for (let steps = 0; steps < 40 && !(await focused()); steps++) await page.keyboard.press('Tab')
          })
          const beforeCompletion = await focused()
          await interaction(page, 'pending-release-to-result', async () => {
            release.release()
            await page.getByRole('status').filter({ hasText: /已执行.*完成订单接口/ }).waitFor()
          })
          return { beforeCompletion, afterCompletion: await focused(), backendMs }
        })
      } finally { release.release() }
    })

    test('version-reopen' + label, async ({ page, service }) => {
      const session = await goalTestSession(page, service)
      const draft = await addDraft(session, 20)
      await session.data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
      await page.goto(service.url + '/day/' + tomorrow)
      const trigger = page.getByRole('button', { name: '版本历史', exact: true })
      const panel = page.getByRole('region', { name: '版本历史', exact: true })
      await trigger.waitFor()
      const arrived = signal()
      const release = signal()
      let reads = 0
      await page.route('**/api/days/' + tomorrow + '/plan-versions*', async route => {
        reads++
        arrived.release()
        await release.pending
        await route.continue().catch(() => undefined)
      })
      try {
        await collect(page, 'version-reopen', rate, run, { planVersions: 1, planItems: 20 }, async () => {
          await interaction(page, 'versions-open', async () => { await trigger.press('Enter'); await panel.waitFor() })
          await arrived.pending
          await interaction(page, 'versions-escape', async () => {
            await page.keyboard.press('Escape')
            await panel.waitFor({ state: 'hidden' })
          })
          await interaction(page, 'versions-reopen', async () => { await trigger.press('Enter'); await panel.waitFor() })
          await interaction(page, 'versions-readback', async () => {
            release.release()
            await panel.getByText('由草稿发布 · 共 20 项', { exact: true }).waitFor()
          })
          return { reads, panels: await panel.count() }
        })
      } finally { release.release() }
    })

    test('publish-lost-receipt' + label, async ({ page, service }) => {
      const session = await goalTestSession(page, service)
      await addDraft(session, 20)
      await page.goto(service.url + '/day/' + tomorrow + '/draft')
      await page.getByRole('button', { name: '发布草稿', exact: true }).click()
      const confirm = page.getByRole('button', { name: '确认发布', exact: true })
      await confirm.waitFor()
      const attempts: { key: string | undefined, body: string | null, status: number }[] = []
      await page.route(/\/api\/drafts\/\d+\/publish$/, async route => {
        const response = await route.fetch()
        attempts.push({ key: route.request().headers()['idempotency-key'], body: route.request().postData(), status: response.status() })
        if (attempts.length === 1) await route.abort('failed')
        else await route.fulfill({ response })
      })
      await collect(page, 'publish-lost-receipt', rate, run, { draftItems: 20, date: tomorrow }, async () => {
        const read = page.getByRole('button', { name: '读取最新结果', exact: true })
        const destination = page.getByRole('button', { name: '版本历史', exact: true })
        const automatic = process.env.PLANLOOM_TRACE_PUBLISH_SIDE === 'after'
        await interaction(page, 'publish-withheld-response', async () => {
          await confirm.press('Enter')
          await (automatic ? destination : read.or(destination)).waitFor()
        })
        const readback = await read.isVisible()
        if (readback) await interaction(page, 'publish-readback', async () => {
          await read.press('Enter')
          await page.getByRole('button', { name: '已读取，可手动重试', exact: true }).or(destination).waitFor()
        })
        const retry = page.getByRole('button', { name: '按原请求重试', exact: true })
        const replay = await retry.isVisible()
        if (replay) await interaction(page, 'publish-baseline-replay', async () => {
          await retry.press('Enter')
          await destination.waitFor()
        })
        return { readback, replay, statuses: attempts.map(attempt => attempt.status),
          keysIdentical: attempts.length === 2 && attempts[0].key === attempts[1].key,
          bodiesIdentical: attempts.length === 2 && attempts[0].body === attempts[1].body }
      })
    })
  }
}
