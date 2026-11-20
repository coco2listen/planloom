import { expect, type Locator } from '@playwright/test'
import { test } from './isolated-server'
import { designEvidence, pixelCalibration } from './visual-evidence'

const toleratedPixels = 5_200;

test.use({ initialClock: '2026-11-10T04:00:00Z' })

async function rectangle(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('设置画板对应区域未显示')
  return [box.x, box.y, box.width, box.height].map(Math.round)
}

test('业务日期设置用画板日期和双视口核验内容区布局', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/2026-11-10$/)
  await service.setClock('2026-11-16T04:00:00Z')
  await page.goto(service.url + '/settings')
  const category = page.getByRole('region', { name: '业务日期', exact: true })
  await category.getByText('11月10日', { exact: true }).waitFor()
  await category.getByText(/11月16日 04:00.*11月17日 04:00/).waitFor()
  const samples = [];

  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const screen = await page.screenshot({ animations: 'disabled' })
    // 正式顶栏含后续切片入口，当前仅比较 S1 的设置工作区。
    const repeat = await page.screenshot({ animations: 'disabled' });
    const comparison = await designEvidence(info, 'settings', viewport.width, screen, 56);
    samples.push({
      viewport,
      navigation: await rectangle(page.getByRole('navigation', { name: '设置分类', exact: true })),
      settings: await rectangle(category.locator('.settings-panel')),
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ...await pixelCalibration(info, screen, repeat, { board: 'settings', width: viewport.width, toleratedPixels, shiftPixels: 4, top: 56 }),
      withinBoardTolerance: comparison.differingPixels <= toleratedPixels,
    })
  }
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('settings-visual.json')
})
