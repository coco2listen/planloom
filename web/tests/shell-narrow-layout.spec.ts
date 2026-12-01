import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { prepareWorkspace, test } from './isolated-server'

test('日计划、草稿、复盘、规则与决策和统计在导航断点两侧均无根水平溢出', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const nav = page.getByRole('navigation', { name: '主导航', exact: true })
  const viewports = [
    { width: 320, height: 844 }, { width: 360, height: 800 }, { width: 375, height: 800 }, { width: 390, height: 844 },
    { width: 700, height: 900 }, { width: 701, height: 900 }, { width: 735, height: 900 },
    { width: 539, height: 844 }, { width: 540, height: 844 },
    { width: 759, height: 900 }, { width: 760, height: 900 },
    { width: 1366, height: 768 }, { width: 1440, height: 900 },
  ]
  const views = [
    ['日计划', '/day/2026-11-19'], ['草稿', '/day/2026-11-19/draft'],
    ['复盘', '/day/2026-11-19/review'], ['规则与决策', '/rules'], ['统计', '/stats'],
  ]
  const results = []
  for (const [view, path] of views) {
    await page.goto(service.url + path)
    await nav.waitFor()
    const ready = path === '/rules' ? page.getByRole('main', { name: '规则与决策' }) : page.locator('h1').first()
    await ready.waitFor()
    const widths = []
    const activeLabels = new Set<string>()
    for (const size of viewports) {
      await page.setViewportSize(size)
      const overflow = await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(requestAnimationFrame)
        const root = document.documentElement
        return root.scrollWidth - root.clientWidth
      })
      widths.push(overflow)
      const label = nav.locator('[aria-current="page"] .topbar-nav-label')
      activeLabels.add(await label.isVisible() ? await label.innerText() : '')
    }
    results.push({ view, overflow: widths, activeLabels: [...activeLabels], landmarks: await page.getByRole('main').count() })
  }
  expect(JSON.stringify(results) + '\n').toMatchSnapshot('shell-narrow-root-overflow.json')
})

test('主导航 Tab 依视觉行顺序且在草稿页标记当日工作区', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const result = []
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto(service.url + '/day/2026-11-19/draft')
    await page.getByRole('navigation', { name: '主导航', exact: true }).waitFor()
    const stops = []
    for (let index = 0; index < 9; index++) {
      await page.keyboard.press('Tab')
      stops.push(await page.evaluate(() => {
        const item = document.activeElement!
        return [item.getAttribute('aria-label') ?? item.textContent?.trim(), item.getAttribute('aria-current'),
          item.matches(':focus-visible') && getComputedStyle(item).outlineStyle === 'solid']
      }))
    }
    result.push({ width, stops })
  }
  expect(JSON.stringify(result) + '\n').toMatchSnapshot('shell-navigation-tab-order.json')
})

test('切换页面时顶栏读取失败保留待确认数，恢复后更新', async ({ page, service }) => {
  let nextCount: number | undefined = 7
  await page.route('**/api/app-shell*', route => {
    if (nextCount === undefined) return route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      json: { type: 'about:blank', title: '服务暂不可用', status: 500, code: 'INTERNAL_ERROR' },
    })
    const projected = new URL(route.request().url()).searchParams.get('includeRunningTimer') === 'true'
    return route.fulfill({ json: { code: 'SUCCESS', message: '', data: {
      currentBusinessDate: '2026-11-19', pendingGoalChangeCount: nextCount, pendingTaskChangeCount: 0, pendingRuleChangeCount: 0,
      ...(projected ? { runningTimerRevision: '' } : {}),
    } } })
  })
  await prepareWorkspace(page, service.url)
  const goals = page.getByRole('link', { name: '目标', exact: true })
  await goals.locator('.pending-change-nav-badge').waitFor()
  const last = await goals.getAttribute('aria-description')
  nextCount = undefined
  const failed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/app-shell' && response.status() === 500)
  await goals.click()
  await page.waitForURL('**/goals')
  await failed
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const retained = await goals.getAttribute('aria-description')
  nextCount = 3
  await goals.getByText('3', { exact: true }).waitFor()
  const recovered = await goals.getAttribute('aria-description')
  nextCount = undefined
  const failedReturn = page.waitForResponse(response => response.url().endsWith('/api/app-shell') && response.status() === 500)
  await page.getByRole('link', { name: '日计划', exact: true }).click()
  await page.waitForURL('**/day/2026-11-19')
  await failedReturn
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const retainedOnReturn = await goals.getAttribute('aria-description')
  expect(JSON.stringify({ last, retained, recovered, retainedOnReturn }, null, 2) + '\n')
    .toMatchSnapshot('shell-app-shell-fallback.json')
})

test('当前日入口读取失败时可直接重试业务日期', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const endpoint = '**/api/settings/business-day'
  await page.route(endpoint, route => route.fulfill({ status: 500, contentType: 'text/plain', body: '' }))
  await page.goto(service.url + '/day')
  const main = page.getByRole('main')
  await main.getByRole('alert').waitFor()
  const failed = await main.ariaSnapshot()
  const connection = await page.locator('.topbar .connection').getAttribute('aria-label')
  await page.unroute(endpoint)
  const read = page.waitForResponse(endpoint)
  await main.getByRole('button', { name: '重新读取' }).click()
  await page.waitForURL('**/day/2026-11-19')
  expect(JSON.stringify({ failed, connection, status: (await read).status(), path: new URL(page.url()).pathname }, null, 2)
    + '\n').toMatchSnapshot('shell-business-day-retry.json')
})

test('已转交前端的未知路径可键盘返程，服务旧书签返回 HTTP 404', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const retired = await page.request.get(service.url + '/welcome', { headers: { Accept: 'text/html' } })
  const unmatched = await page.goto(service.url + '/day/2026-11-19/unmatched-view')
  const message = page.getByText(/^(Not Found|找不到这个页面)$/)
  await message.waitFor()
  const focus = await page.evaluate(() => [document.activeElement?.tagName, document.activeElement?.textContent?.trim()])
  const link = page.getByRole('link', { name: '返回日计划', exact: true }).last()
  const canReturn = await link.isVisible()
  if (canReturn) {
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await page.waitForURL('**/day/2026-11-19')
    await message.waitFor({ state: 'hidden' })
  }
  expect(JSON.stringify({ http: [retired.status(), retired.headers()['content-type'], (await retired.json()).code],
    spa: [unmatched?.status(), await message.count(), focus, canReturn, new URL(page.url()).pathname],
  }) + '\n').toMatchSnapshot('shell-error-return.json')
})

test('窄屏触点可打开日期浮层、辨认多位徽标和连接异常并切到规则', async ({ browser, service }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 360, height: 800 },
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai', deviceScaleFactor: 1 })
  try {
    const page = await context.newPage()
    const { data, mcp } = await goalTestSession(page, service)
    for (let index = 1; index <= 12; index++) {
      await data('POST', '/rules', { body: `第 ${index} 项安排。` + '安排优先任务并在日期交接时保留有效记录。'.repeat(12),
        goalIds: [], dateFrom: null, dateTo: null }, mcp)
    }
    await page.goto(service.url + '/day/2026-11-19')
    const nav = page.getByRole('navigation', { name: '主导航', exact: true })
    const rules = nav.getByRole('link', { name: '规则与决策', exact: true }).and(page.locator('[aria-description="12 项待处理"]'))
    const badge = page.locator('nav[aria-label="主导航"] a[href="/rules"] .pending-change-nav-badge')
    const date = page.getByRole('button', { name: '打开日期选择器', exact: true })
    const picker = page.getByRole('dialog', { name: '选择业务日期', exact: true })
    await rules.waitFor()
    await date.tap()
    await picker.waitFor()
    await context.setOffline(true)
    const offline = page.locator('button.connection[aria-label="服务不可用，刷新状态"]')
    await offline.waitFor()
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const paused = {
      overflow: await overflow(), picker: await picker.isVisible(), connection: await offline.textContent(),
      count: await badge.textContent(),
      countInsideLink: await badge.evaluate(node => {
        const link = node.closest('a')!.getBoundingClientRect()
        const count = node.getBoundingClientRect()
        return Math.round(count.left) >= Math.round(link.left) && Math.round(count.right) <= Math.round(link.right)
      }),
    }
    await context.setOffline(false)
    await page.locator('button.connection[aria-label="已连接，刷新状态"]').waitFor()
    await page.keyboard.press('Escape')
    await picker.waitFor({ state: 'hidden' })
    await rules.tap()
    await page.waitForURL('**/rules')
    await page.getByRole('main', { name: '规则与决策', exact: true }).waitFor()
    expect(JSON.stringify({ paused, rules: { overflow: await overflow(), current: await rules.getAttribute('aria-current') } }) + '\n')
      .toMatchSnapshot('shell-touch-badges-offline.json')
  } finally { await context.close() }
})

test('原设置入口、品牌和浏览器历史继续打开相应业务页面', async ({ page, service }) => {
  const location = () => {
    const { pathname, search } = new URL(page.url())
    return pathname + search
  }
  const nav = page.getByRole('navigation', { name: '主导航', exact: true })
  const brand = page.getByRole('link', { name: 'Planloom 首页', exact: true })
  const day = page.getByRole('heading', { name: '19日 星期四', exact: true })
  const data = page.getByRole('navigation', { name: '设置分类', exact: true }).getByRole('link', { name: '数据存储', exact: true })
  await page.goto(service.url + '/setup')
  await page.waitForURL('**/settings?category=data')
  await data.waitFor()
  await nav.waitFor()
  const old = { location: location(), section: await data.getAttribute('aria-current'), navigation: await nav.count() }
  await brand.focus()
  await page.keyboard.press('Enter')
  await day.waitFor()
  const home = location()
  await page.goBack()
  await data.and(page.locator('[aria-current="location"]')).waitFor()
  const back = { location: location(), section: await data.getAttribute('aria-current') }
  await page.goForward()
  await day.waitFor()
  const forward = location()
  await nav.getByRole('link', { name: '规则与决策', exact: true }).click()
  await page.getByRole('main', { name: '规则与决策', exact: true }).waitFor()
  const degradedBack = await service.withoutDatabase(async () => {
    await page.goBack()
    await page.waitForURL('**/settings?category=data')
    const unavailable = page.getByRole('main').getByRole('status').filter({ hasText: /^数据库不可用$/ })
    await unavailable.waitFor()
    return { location: location(), notice: await unavailable.textContent() }
  })

  expect(JSON.stringify({ old, home, back, forward, degradedBack }, null, 2) + '\n')
    .toMatchSnapshot('shell-entry-history.json')
})

test('无效业务日期保留 HTTP 错误语义，并能从页面键盘返回；未来复盘保留日期', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const headings = page.getByRole('heading', { name: '业务日期无效', exact: true })
  const day = page.getByRole('heading', { name: '19日 星期四', exact: true })
  const invalid = []
  for (const suffix of ['', '/draft', '/review']) {
    const address = '/day/2026-02-30' + suffix
    const response = await page.goto(service.url + address)
    await headings.waitFor()
    const focus = await page.evaluate(() => document.activeElement?.textContent?.trim())
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await day.waitFor()
    invalid.push({ address, document: response?.status(), focus, returned: new URL(page.url()).pathname })
  }
  const badDate = await page.request.get(service.url + '/api/days/2026-02-30',
    { headers: { 'Sec-Fetch-Site': 'same-origin', Origin: service.url } })
  await page.goto(service.url + '/day/2026-11-21/review')
  await page.waitForURL('**/day/2026-11-21')
  await page.getByRole('heading', { name: '21日 星期六', exact: true }).waitFor()
  expect(JSON.stringify({ invalid, http: [badDate.status(), badDate.headers()['content-type'], (await badDate.json()).code],
    future: new URL(page.url()).pathname }, null, 2) + '\n').toMatchSnapshot('shell-invalid-business-date.json')
})
