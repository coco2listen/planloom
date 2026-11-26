import { expect } from '@playwright/test'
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
