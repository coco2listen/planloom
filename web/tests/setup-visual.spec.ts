import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { designEvidence, pixelCalibration } from './visual-evidence'

test('初始化页双视口校准能够捕捉一个像素的偏移', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByRole('heading', { name: '初始化规划空间' }).waitFor()
  await page.getByText('该位置为空，将新建规划空间').waitFor()

  const samples = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    const display = await page.evaluate(async () => {
      await document.fonts.ready
      const root = document.documentElement
      return {
        pixelRatio: devicePixelRatio,
        overflow: root.scrollWidth - root.clientWidth,
        hasPingFang: document.fonts.check('400 14px "PingFang SC"', '初始化规划空间')
          && getComputedStyle(document.body).fontFamily.startsWith('"PingFang SC"'),
      }
    })
    const first = await page.screenshot({ animations: 'disabled' })
    const repeat = await page.screenshot({ animations: 'disabled' })
    await info.attach('setup-' + viewport.width, { body: first, contentType: 'image/png' })
    await designEvidence(info, 'setup', viewport.width, first)
    samples.push({ viewport, ...display, ...await pixelCalibration(info, first, repeat, viewport.width) })
  }

  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('setup-visual-calibration.json')
})
