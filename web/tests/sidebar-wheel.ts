import type { Page } from '@playwright/test'

const step = 100
const margin = 16

export async function sidebarFrame(page: Page, selector: string) {
  return page.locator(selector).evaluate(sidebar => {
    const parent = sidebar.parentElement!
    const region = parent.getBoundingClientRect()
    const main = parent.firstElementChild!.getBoundingClientRect()
    const box = sidebar.getBoundingClientRect()
    return {
      y: window.scrollY, limit: document.documentElement.scrollHeight - innerHeight, viewport: innerHeight,
      top: box.top, bottom: box.bottom, height: box.height,
      left: box.left, right: box.right, mainRight: main.right,
      mainTop: main.top, regionTop: region.top, regionBottom: region.bottom,
      internal: sidebar.scrollHeight - sidebar.clientHeight,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }
  })
}

async function frame(page: Page) {
  await page.evaluate(() => new Promise<void>(done =>
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))))
}

export async function sidebarWheel(page: Page, selector: string, direction: 'up' | 'down', steps = 80) {
  await page.mouse.move(24, 120)
  await frame(page)
  const first = await sidebarFrame(page, selector)
  const frames = [first]
  for (let i = 0; i < steps; i++) {
    const current = frames.at(-1)!
    if (direction === 'up' ? current.y <= 0 : current.y >= current.limit) break
    await page.mouse.wheel(0, direction === 'up' ? -step : step)
    await frame(page)
    frames.push(await sidebarFrame(page, selector))
  }
  return summarize()

  function summarize() {
    const near = (left: number, right: number) => Math.abs(left - right) <= 1
    const last = frames.at(-1)!
    const short = first.height <= first.viewport - 2 * margin
    const violations = frames.flatMap((item, index) => {
      const previous = frames[index - 1]
      const rules = []
      if (item.top < item.regionTop - 1 || item.bottom > item.regionBottom + 1) rules.push('边界')
      if (item.mainRight > item.left + 1 || !near(item.left, first.left) || !near(item.right, first.right)) rules.push('横向对齐')
      if (item.internal > 0 || item.overflow > 0) rules.push('溢出')
      if (short && !near(item.top, Math.min(Math.max(margin, item.regionTop), item.regionBottom - item.height))) rules.push('短栏吸顶')
      if (!short && direction === 'down' && item.bottom < Math.min(item.viewport - margin, item.regionBottom) - 1) rules.push('长栏吸底')
      if (!short && direction === 'up' && previous?.top != null && previous.top < margin
        && !near(item.top, Math.min(margin, previous.top + previous.y - item.y))) rules.push('长栏向上位移')
      if (previous && Math.abs(item.top - previous.top) > Math.abs(item.y - previous.y) + 1) rules.push('滚动连续性')
      return rules.map(rule => [index, rule])
    })
    return {
      short,
      moved: first.y !== last.y,
      atPageEdge: direction === 'down' ? last.y === last.limit : last.y === 0,
      atStartAligned: first.y === 0 ? near(first.top, first.mainTop) : null,
      topPinned: frames.some(item => near(item.top, margin) && item.regionTop < margin - 1),
      bottomPinned: frames.some(item => near(item.bottom, item.viewport - margin) && item.regionBottom > item.viewport - margin + 1),
      internalScroll: Math.max(...frames.map(item => item.internal)),
      overflow: Math.max(...frames.map(item => item.overflow)),
      violations,
    }
  }
}
