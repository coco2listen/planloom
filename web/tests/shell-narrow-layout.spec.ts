import { expect } from '@playwright/test'
import { businessDays, test } from './isolated-server'

test('核心入口可直接打开，移动端和桌面端均无横向溢出', async ({ page, request }) => {
  const { currentBusinessDay } = await businessDays(request)
  const day = '/day/' + currentBusinessDay.businessDate
  for (const path of [day, day + '/review', '/rules', '/stats']) {
    await page.goto(path)
    await expect(page.getByRole('main')).toBeVisible()
    await expect(page.getByRole('navigation', { name: '主导航' })).toBeVisible()
    for (const width of [320, 390, 759, 760, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await expect.poll(() => page.evaluate(async () => {
        await document.fonts.ready
        const root = document.documentElement
        return root.scrollWidth - root.clientWidth
      })).toBe(0)
    }
  }
})

test('业务日期首次读取失败可以从日计划入口重试', async ({ page }) => {
  const endpoint = '**/api/settings/business-day'
  await page.route(endpoint, route => route.fulfill({ status: 503 }))
  await page.goto('/day')
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
  await page.unroute(endpoint)
  await page.getByRole('button', { name: '重新读取' }).click()
  await expect(page).toHaveURL(/\/day\/\d{4}-\d{2}-\d{2}$/)
})

test('服务断连后可切换到从未打开的业务页面', async ({ context, page, request }) => {
  const { currentBusinessDay } = await businessDays(request)
  await page.goto('/day/' + currentBusinessDay.businessDate)
  const navigation = page.getByRole('navigation', { name: '主导航' })
  await expect(navigation).toBeVisible()
  await context.setOffline(true)
  await navigation.getByRole('link', { name: '统计' }).click()
  await expect(page).toHaveURL(/\/stats$/)
  await expect(page.getByRole('region', { name: '统计筛选' })).toBeVisible()
})
