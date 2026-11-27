import { writeFile } from 'node:fs/promises'
import { prepareWorkspace, test } from '../../../../../web/tests/isolated-server'

test('记录连接变化时设置区块的位置和局部状态', async ({ page, service }) => {
  const width = Number(process.env.PLANLOOM_GEOMETRY_WIDTH ?? 1440)
  await page.setViewportSize({ width, height: width === 1440 ? 900 : 800 })
  await prepareWorkspace(page, service.url)
  await page.goto(service.url + '/settings?category=data')
  const connected = page.getByRole('button', { name: '已连接，刷新状态', exact: true })
  const unavailable = page.getByRole('button', { name: '服务不可用，刷新状态', exact: true })
  await connected.waitFor()
  await page.getByRole('button', { name: '更换位置', exact: true }).waitFor()
  await page.locator('.runtime-launch-controls').waitFor()
  await page.evaluate(() => {
    const out: object[] = []
    Object.assign(window, { geometryShifts: out })
    new PerformanceObserver(list => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { value: number, hadRecentInput: boolean,
        sources: { node: Element, previousRect: DOMRect, currentRect: DOMRect }[] }>) {
        out.push({ value: entry.value, hadRecentInput: entry.hadRecentInput, sources: entry.sources.map(source => ({
          node: source.node?.id || source.node?.className || source.node?.nodeName,
          previous: [source.previousRect.top, source.previousRect.height],
          current: [source.currentRect.top, source.currentRect.height],
        })) })
      }
    }).observe({ type: 'layout-shift', buffered: false })
  })
  const snapshot = () => page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const sections = Array.from(document.querySelectorAll('.settings-sections > section'), (element) => {
      const rect = element.getBoundingClientRect()
      return [element.id, Math.round(rect.top), Math.round(rect.height),
        element.querySelector('.feedback')?.textContent?.split('上次读取')[0]?.trim()]
    })
    return { y: scrollY, documentHeight: document.documentElement.scrollHeight, sections,
      onboarding: Boolean(document.querySelector('.settings-welcome-breadcrumb')) }
  })
  const before = await snapshot()
  const proof = process.env.PLANLOOM_GEOMETRY_PROOF!
  if (process.env.PLANLOOM_GEOMETRY_IMAGES) await page.screenshot({ path: proof.replace('.json', '-online.png') })
  await service.stopProcess()
  await unavailable.waitFor({ timeout: 25000 })
  const offline = await snapshot()
  if (process.env.PLANLOOM_GEOMETRY_IMAGES) {
    await page.screenshot({ path: proof.replace('.json', '-offline.png') })
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: proof.replace('.json', '-offline-header.png') })
    await page.getByRole('link', { name: '数据', exact: true }).click()
  }
  await service.restartInitialized()
  await connected.waitFor({ timeout: 25000 })
  const reconnect = await snapshot()
  await writeFile(process.env.PLANLOOM_GEOMETRY_PROOF!, JSON.stringify({ before, offline, reconnect,
    shifts: await page.evaluate(() => (window as unknown as { geometryShifts: object[] }).geometryShifts) }, null, 2) + '\n')
})
