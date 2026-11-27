import { expect } from '@playwright/test'
import { test } from '../../../../web/tests/isolated-server'
import { goalTestSession } from '../../../../web/tests/goal-detail-fixture'
test('设计审查隔离观测', async ({ page, service }) => {
  const { createTask } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '整理电脑文件' })
  await page.setViewportSize({ width: 390, height: 844 })
  const result: unknown[] = []
  for (const path of ['/day/2026-11-19', '/day/2026-11-19/draft', '/day/2026-11-19/review', '/rules', '/stats', '/goals']) {
    await page.goto(service.url + path)
    const topbar = page.locator('header.topbar')
    await topbar.waitFor()
    await page.evaluate(() => document.fonts.ready)
    result.push(await page.evaluate(path => {
      const get = (selector: string) => {
        const e = document.querySelector(selector)
        if (!e) return null
        const rect = e.getBoundingClientRect()
        return [Math.round(rect.left), Math.round(rect.right), e.scrollWidth]
      }
      return { path, compact: document.querySelector('.topbar')?.hasAttribute('data-compact-navigation'),
        page: document.documentElement.scrollWidth, topbar: get('.topbar'), nav: get('.topbar nav'),
        actions: get('.topbar-actions'), content: get('.page-frame') }
    }, path))
    await topbar.evaluate(e => e.setAttribute('data-compact-navigation', 'true'))
    result.push(await page.evaluate(() => ([document.documentElement.scrollWidth, document.querySelector('.page-frame')?.scrollWidth])))
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(service.url + '/tasks/' + taskId)
  await page.getByRole('button', { name: '更多操作' }).click()
  await page.getByRole('button', { name: '永久删除' }).click()
  const dialog = page.getByRole('dialog', { name: '永久删除任务「整理电脑文件」？' })
  await dialog.getByRole('button', { name: '永久删除' }).waitFor()
  result.push({ dialog: await dialog.ariaSnapshot(), size: await dialog.evaluate(node => {
    const { width, height } = node.getBoundingClientRect()
    return [Math.round(width), Math.round(height)]
  }) })
  expect(JSON.stringify(result, null, 2) + '\n').toMatchSnapshot('shell-layout.json')
})
