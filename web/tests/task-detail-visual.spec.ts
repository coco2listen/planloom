import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { taskDetailFixture } from './task-detail-fixture'

test.use({ initialClock: '2026-11-16T14:00:00Z' })

test('任务详情在分栏切换点保留投入和执行历史，页面无横向溢出', async ({ page, service }, info) => {
  const { taskId } = await taskDetailFixture(page, service)
  const viewports = []
  let executionSummary: unknown
  for (const size of [{ width: 1280, height: 880 }, { width: 681, height: 880 }, { width: 680, height: 880 },
    { width: 390, height: 880 }]) {
    await page.setViewportSize(size)
    await page.goto(service.url + '/tasks/' + taskId)
    await page.getByRole('heading', { name: '刷 MySQL 面试题', exact: true }).waitFor()
    await page.evaluate(async () => { await document.fonts.ready })
    await page.getByText('执行历史', { exact: true }).click()
    await page.getByRole('link', { name: '查看当日', exact: true }).first().waitFor()
    executionSummary ??= {
      investment: (await page.locator('.task-detail-investment > div').allTextContents()),
      dates: await page.locator('.task-history-day time').allTextContents(),
      facts: await page.locator('.task-history-entry').allTextContents(),
      links: await page.getByRole('link', { name: '查看当日', exact: true }).count(),
    }
    if (size.width === 1280 || size.width === 390) {
      await info.attach(`任务详情与执行历史 ${size.width}px`, {
        body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png',
      })
    }
    const layout = await page.locator('.task-detail-grid').evaluate(node => {
      const main = node.querySelector<HTMLElement>('.task-detail-main')!
      const aside = node.querySelector<HTMLElement>('.task-detail-sidebar')!
      // 点击执行历史可能已滚动页面。按分栏的布局位置判断对齐，排除侧栏跟随滚动的位移。
      return { columns: [Math.round(main.getBoundingClientRect().width), Math.round(aside.getBoundingClientRect().width)],
        aligned: main.offsetTop === aside.offsetTop,
        overflow: document.documentElement.scrollWidth - innerWidth }
    })
    viewports.push({ size, layout })
  }
  expect(JSON.stringify(executionSummary, null, 2) + '\n').toMatchSnapshot('task-detail-execution-board.json')
  expect(JSON.stringify(viewports, null, 2) + '\n').toMatchSnapshot('task-detail-visual.json')
})
