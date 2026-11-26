import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { prepareWorkspace, test } from './isolated-server'

test('日计划、草稿、复盘、规则与决策和统计在导航断点两侧均无根水平溢出', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const nav = page.getByRole('navigation', { name: '主导航', exact: true })
  const viewports = [
    { width: 360, height: 800 }, { width: 375, height: 800 }, { width: 390, height: 844 },
    { width: 700, height: 900 }, { width: 701, height: 900 }, { width: 735, height: 900 },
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
    await page.locator('h1').first().waitFor()
    const widths = []
    for (const size of viewports) {
      await page.setViewportSize(size)
      const overflow = await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(requestAnimationFrame)
        const root = document.documentElement
        return root.scrollWidth - root.clientWidth
      })
      widths.push(overflow)
    }
    results.push([view, widths])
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

test('已转交前端的未知路径可键盘返程，服务未匹配路径仍返回 Problem', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const unknown = await page.request.get(service.url + '/unknown-workbench', { headers: { Accept: 'text/html' } })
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
  expect(JSON.stringify({ http: [unknown.status(), unknown.headers()['content-type'], (await unknown.json()).code],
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
    const rules = nav.getByRole('link', { name: /规则与决策.*12/ })
    const date = page.getByRole('button', { name: '打开日期选择器', exact: true })
    const picker = page.getByRole('dialog', { name: '选择业务日期', exact: true })
    await rules.waitFor()
    await date.tap()
    await picker.waitFor()
    await context.setOffline(true)
    const offline = page.getByRole('button', { name: '服务不可用，刷新状态', exact: true })
    await offline.waitFor()
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const paused = {
      overflow: await overflow(), picker: await picker.isVisible(), connection: await offline.textContent(),
      count: await rules.locator('.pending-change-nav-badge').textContent(),
      countInsideLink: await rules.evaluate(node => {
        const link = node.getBoundingClientRect()
        const count = node.lastElementChild!.getBoundingClientRect()
        return Math.round(count.left) >= Math.round(link.left) && Math.round(count.right) <= Math.round(link.right)
      }),
    }
    await context.setOffline(false)
    await page.getByRole('button', { name: '已连接，刷新状态', exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await picker.waitFor({ state: 'hidden' })
    await rules.tap()
    await page.waitForURL('**/rules')
    await page.getByRole('heading', { name: '规则与决策', exact: true }).waitFor()
    expect(JSON.stringify({ paused, rules: { overflow: await overflow(), current: await rules.getAttribute('aria-current') } }) + '\n')
      .toMatchSnapshot('shell-touch-badges-offline.json')
  } finally { await context.close() }
})
