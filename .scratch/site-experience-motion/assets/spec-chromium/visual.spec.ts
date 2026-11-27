import { expect } from '@playwright/test'
import { prepareWorkspace, test } from '../../../../web/tests/isolated-server'

test('观察旧月视图保留期间按下日周期的前一个周期', async ({page, service}) => {
  await prepareWorkspace(page, service.url)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(service.url + '/stats')
  const scope = page.getByRole('button', {name:'统计范围', exact:true})
  const nextDay = page.getByRole('button',{name:'日',exact:true})
  const previous = page.getByRole('button',{name:'上一个周期',exact:true})
  await scope.waitFor()
  const requested = new Promise<void>(started => {
    let resume!: () => void
    const blocked = new Promise<void>(released => {resume = released})
    let shouldBlock = true
    void page.route('**/api/stats?period=DAY', async route => {
      if (shouldBlock) {
        shouldBlock = false
        started()
        await blocked
      }
      await route.continue().catch(() => {})
    })
    page.once('close', ()=>resume())
  })
  const state = () => page.evaluate(() => {
    const chart = document.querySelector('.stats-main-plot')?.parentElement
    const chartLayout = document.querySelector('.stats-main-plot') as HTMLElement | null
    const analysis = document.querySelector('.stats-analysis')?.getBoundingClientRect()
    const rect = chart?.getBoundingClientRect()
    return {
      search: decodeURIComponent(location.search),
      period: document.querySelector('.stats-segmented button[aria-pressed=true]')?.textContent,
      date: document.querySelector('.stats-date-controls button[aria-label="打开日期选择器"]')?.textContent?.trim(),
      active: (document.activeElement as HTMLElement)?.getAttribute('aria-label') ?? document.activeElement?.tagName,
      status: Array.from(document.querySelectorAll('[role=status]')).map(element=>element.textContent?.trim()).filter(text=>text),
      chart: rect && { top: Math.round(rect.top + scrollY), height: Math.round(rect.height), bucketCount: chartLayout?.dataset.bucketCount },
      analysisTop: analysis && Math.round(analysis.top + scrollY),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })
  let releaseTimeZone!: () => void
  const timeZone = new Promise<void>(resolve => { releaseTimeZone = resolve })
  await page.route('**/api/days/2026-10-01', async route => {
    await timeZone
    await route.continue()
  })
  const month = await state()
  await nextDay.click()
  await requested
  const dayWaiting = await state()
  const eventual = page.waitForResponse(resp => new URL(resp.url()).pathname === '/api/stats' && new URL(resp.url()).searchParams.has('anchor'))
  await previous.press('Enter')
  const response = await eventual
  const payload = (await response.json()).data
  await page.getByText(/10月1日/).first().waitFor()
  const dayArrived = await state()
  releaseTimeZone()
  await page.locator('.stats-main-plot').waitFor()
  const zoneArrived = await state()
  expect(JSON.stringify({month,dayWaiting,dayArrived,zoneArrived,requestedDay:payload.range.startDate},null,2)+'\n').toMatchSnapshot('stats-pending-geometry.json')
})

test('观察设置数据区锚点跨过 700px 断点和上方区块读回', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  await page.setViewportSize({ width: 735, height: 900 })
  let started!: () => void
  let release!: () => void
  const holding = new Promise<void>(resolve => { started = resolve })
  const waiting = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/integrations', async request => {
    started()
    await waiting
    await request.continue()
  })
  await page.goto(service.url + '/settings?category=data')
  await holding
  await page.getByRole('button',{name:'复制规划空间位置', exact:true}).waitFor()
  const sample = () => page.evaluate(async () => {
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    const data = document.querySelector('#settings-data')
    const nav = document.querySelector('.settings-nav')!
    return {
      viewportWidth: innerWidth,
      navPosition: getComputedStyle(nav).position,
      activeCategory: nav.querySelector('[aria-current="location"] > span')?.textContent,
      scroll: Math.round(scrollY),
      documentHeight: document.documentElement.scrollHeight,
      sectionTop: Math.round(data!.getBoundingClientRect().top),
      headingInViewport: data!.getBoundingClientRect().top >= 0 && data!.getBoundingClientRect().top < innerHeight,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })
  const widePending = await sample()
  await page.setViewportSize({ width: 390, height: 844 })
  const narrowPending = await sample()
  release()
  await page.getByRole('region',{name:'AI 集成', exact:true}).getByRole('heading',{name:'Codex', exact:true}).waitFor()
  const narrowReady = await sample()
  await page.mouse.wheel(0, -240)
  await page.waitForFunction(old => scrollY < old, narrowReady.scroll)
  const manuallyScrolled = await sample()
  expect(JSON.stringify({widePending,narrowPending,narrowReady,manuallyScrolled},null,2)+'\n').toMatchSnapshot('settings-async-anchor.json')
})
