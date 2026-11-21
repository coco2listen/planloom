import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { designEvidence } from './visual-evidence'
import { taskDetailFixture } from './task-detail-fixture'

test.use({ initialClock: '2026-11-16T14:00:00Z' })

test('任务详情用正式画板的任务、执行与投入记录两个视口的差异', async ({ page, service }, info) => {
  const { taskId } = await taskDetailFixture(page, service)
  const viewports = []
  let executionSummary: unknown
  const formal = []
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size)
    await page.goto(service.url + '/tasks/' + taskId)
    await page.getByRole('heading', { name: '刷 MySQL 面试题', exact: true }).waitFor()
    await page.evaluate(async () => { await document.fonts.ready })
    executionSummary ??= {
      investment: (await page.locator('.task-detail-investment > div').allTextContents()),
      estimate: await page.locator('.task-detail-estimate').innerText(),
      dates: await page.locator('.task-history-day time').allTextContents(),
      facts: await page.locator('.task-history-entry').allTextContents(),
      links: await page.getByRole('link', { name: '查看当日', exact: true }).count(),
    }
    const image = await page.screenshot({ animations: 'disabled' })
    const comparison = await designEvidence(info, 'task-detail', size.width, image, 56)
    formal.push({ width: size.width, withinTolerance: comparison.differingPixels <= 7_000 })
    const layout = await page.locator('.task-detail-grid').evaluate(node => {
      const main = node.firstElementChild!.getBoundingClientRect()
      const aside = node.lastElementChild!.getBoundingClientRect()
      return { columns: [main.width, aside.width], aligned: main.top === aside.top,
        overflow: document.documentElement.scrollWidth - innerWidth }
    })
    viewports.push({ size, layout })
  }
  expect(JSON.stringify(executionSummary, null, 2) + '\n').toMatchSnapshot('task-detail-execution-board.json')
  expect(JSON.stringify(viewports, null, 2) + '\n').toMatchSnapshot('task-detail-visual.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('task-detail-formal.json')
  }
})
