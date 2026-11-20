import { expect, type Locator } from '@playwright/test'
import { test } from './isolated-server'
import { designEvidence, pixelCalibration } from './visual-evidence'

// 像素总量门槛独立于 pixelmatch 的单像素色差门槛。
const toleratedPixels = 7_000;

async function rectangle(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('初始化画板对应区域未显示');
  return [box.x, box.y, box.width, box.height].map(Math.round);
}

test('初始化页双视口与画板布局对齐，校准能够捕捉一个像素的偏移', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByRole('heading', { name: '初始化规划空间' }).waitFor()
  await page.getByText('该位置为空，将新建规划空间').waitFor()
  await page.getByText('Asia/Shanghai（UTC+08:00）', { exact: true }).waitFor()

  const samples = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    const display = await page.evaluate(async () => {
      await document.fonts.ready
      const root = document.documentElement
      return {
        pixelRatio: devicePixelRatio,
        overflow: root.scrollWidth - root.clientWidth,
        hasPingFang: [400, 500, 600].every(weight => document.fonts.check(weight + ' 14px "PingFang SC"', '初始化规划空间'))
          && getComputedStyle(document.body).fontFamily.startsWith('"PingFang SC"'),
      }
    })
    const first = await page.screenshot({ animations: 'disabled' })
    const repeat = await page.screenshot({ animations: 'disabled' })
    await info.attach('setup-' + viewport.width, { body: first, contentType: 'image/png' })
    const comparison = await designEvidence(info, 'setup', viewport.width, first)
    const panels = page.locator('main form > section');
    const boardGeometry = {
      planningSpace: await rectangle(panels.nth(0)),
      preferences: await rectangle(panels.nth(1)),
      create: await rectangle(page.getByRole('button', { name: '确认创建', exact: true })),
    };
    samples.push({
      viewport, ...display,
      ...await pixelCalibration(info, first, repeat, { board: 'setup', width: viewport.width, toleratedPixels, shiftPixels: 1 }),
      boardGeometry,
      withinBoardTolerance: comparison.differingPixels <= toleratedPixels,
    })
  }

  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('setup-visual-calibration.json')
})
