import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { businessDays, data, test } from './isolated-server'

type DetailFrame = { left: number; opacity: number; translate: number }

async function nextMealDay(request: APIRequestContext) {
  const { nextBusinessDay } = await businessDays(request)
  const { items } = await data<{ items: { activityTagId: string; builtinCode: string }[] }>(
    await request.get('/api/activity-tags'),
  )
  const meal = items.find(tag => tag.builtinCode === 'MEAL')!
  return { date: nextBusinessDay.businessDate, activityTagId: meal.activityTagId }
}

async function createPlan(request: APIRequestContext, ranges: [string, string][]) {
  const { date, activityTagId } = await nextMealDay(request)
  await data(await request.patch('/api/activity-tags/' + activityTagId, { data: { includeInPlan: true } }))
  const { items } = await data<{ items: { planItemId: string }[] }>(await request.post('/api/days/' + date + '/plan', {
    data: { items: ranges.map(([start, end]) => ({
      kind: 'LIFE', activityTagId,
      timeRange: { start: { local: `${date}T${start}` }, end: { local: `${date}T${end}` } },
    })) },
  }), 201)
  return { date, items }
}

async function recordDetails(page: Page, selector: string, trigger: () => Promise<void>, { keyboard = false, sheet = false } = {}) {
  const recording = await page.evaluateHandle(({ selector, keyboard, sheet }) => ({
    frames: new Promise<DetailFrame[]>(resolve => {
      document.addEventListener(keyboard ? 'keydown' : 'click', () => {
        const frames: DetailFrame[] = []
        const start = performance.now()
        function sample(now: number) {
          const panel = document.querySelector(selector)
          const detail = sheet ? panel : panel?.querySelector('.day-selected-item')
          if (panel && detail) {
            const style = getComputedStyle(detail)
            frames.push({
              left: Math.round(panel.getBoundingClientRect().left),
              opacity: Number(style.opacity),
              translate: style.translate === 'none' ? 0 : Number.parseFloat(style.translate.split(' ')[sheet ? 1 : 0] ?? '0'),
            })
          }
          if (now - start < 350) requestAnimationFrame(sample)
          else resolve(frames)
        }
        requestAnimationFrame(sample)
      }, { capture: true, once: true })
    }),
  }), { selector, keyboard, sheet })
  try {
    await trigger()
    const frames = await recording.evaluate(recording => recording.frames)
    expect(frames.at(-1)).toMatchObject({ opacity: 1, translate: 0 })
    return frames
  } finally {
    await recording.dispose()
  }
}

function expectContentTransition(frames: DetailFrame[], direction = 1) {
  const start = frames[0]
  const hasIntermediateFrame = frames.some(({ opacity, translate }) =>
    opacity > start.opacity && opacity < 1 && translate * direction > 0 && translate * direction < start.translate * direction,
  )
  expect(hasIntermediateFrame, '详情内容应沿切换方向淡入').toBe(true)
}

function expectImmediateDetails(frames: DetailFrame[]) {
  expect(new Set(frames.map(frame => frame.left)).size).toBe(1)
  expect(frames.every(frame => frame.opacity === 1 && frame.translate === 0)).toBe(true)
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(reducedMotion === 'reduce' ? '减少动态效果' : '普通动效', () => {
    test.use({ reducedMotion })

    test('宽屏切换作息卡片时常驻右栏保持位置', async ({ page, request }) => {
      const { date, activityTagId } = await nextMealDay(request)
      await data(await request.put('/api/schedule/template', {
        data: { baseSlots: [
          { activityTagId, startTime: '12:00', endTime: '12:30', fixedOccupied: false },
          { activityTagId, startTime: '13:00', endTime: '13:45', fixedOccupied: false },
        ] },
      }))
      await page.goto('/day/' + date)
      const card = page.locator('article[data-schedule-item]').nth(1)
      const panel = page.getByRole('tabpanel', { name: '选中项' })
      await expect(panel.getByRole('definition').filter({ hasText: /^30 分钟$/ })).toBeVisible()
      const frames = await recordDetails(page, '.day-inspector', () => card.click({ position: { x: 5, y: 10 } }))
      await expect(panel.getByRole('definition').filter({ hasText: /^45 分钟$/ })).toBeVisible()
      if (reducedMotion === 'reduce') {
        expectImmediateDetails(frames)
      } else {
        expect(new Set(frames.map(frame => frame.left)).size).toBe(1)
        expectContentTransition(frames)
      }
    })

    test('窄屏从卡片打开自适应时段详情并归还焦点', async ({ page, request }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      const { date, items: [item] } = await createPlan(request, [['12:00', '12:30']])
      await page.goto('/day/' + date)
      await expect(page.getByRole('button', { name: '时间轴', exact: true })).toHaveCount(0)
      const entry = page.locator(`#plan-item-${item.planItemId} .day-item-title`)
      const frames = await recordDetails(page, '.day-details-sheet', () => entry.click(), { sheet: true })
      const panel = page.getByRole('dialog', { name: '时段详情' })
      await expect(panel.getByRole('heading', { name: '用餐', exact: true })).toBeVisible()
      await expect(panel.getByRole('definition').filter({ hasText: /^30 分钟$/ })).toBeVisible()
      await expect(panel.getByRole('button', { name: '关闭', exact: true })).toBeVisible()
      if (reducedMotion === 'reduce') expectImmediateDetails(frames)
      else expectContentTransition(frames)
      const exit = await panel.evaluateHandle(element => ({
        mountedOnNextFrame: new Promise<boolean>(resolve => {
          document.addEventListener('keydown', () => {
            requestAnimationFrame(() => resolve(element.isConnected))
          }, { once: true })
        }),
      }))
      try {
        await page.keyboard.press('Escape')
        expect(await exit.evaluate(recording => recording.mountedOnNextFrame)).toBe(reducedMotion === 'no-preference')
      } finally {
        await exit.dispose()
      }
      await expect(panel).toHaveCount(0)
      await expect(entry).toBeFocused()
    })
  })
}

test('宽屏右栏已展开时直接点击另一张卡片', async ({ page, request }) => {
  const { date, items: [first, second] } = await createPlan(request, [['12:00', '12:30'], ['13:00', '13:45']])
  await page.goto('/day/' + date)
  const panel = page.getByRole('tabpanel', { name: '选中项' })
  await expect(panel.getByRole('definition').filter({ hasText: /^30 分钟$/ })).toBeVisible()
  await expect(page.locator('#plan-item-' + first.planItemId)).toHaveAttribute('data-selected', 'true')
  const card = page.locator('#plan-item-' + second.planItemId)
  const frames = await recordDetails(page, '.day-inspector', () => card.click({ position: { x: 5, y: 10 } }))
  await expect(panel.getByRole('definition').filter({ hasText: /^45 分钟$/ })).toBeVisible()
  expect(new Set(frames.map(frame => frame.left)).size).toBe(1)
  expectContentTransition(frames)

  const title = card.locator('.day-item-title')
  await title.focus()
  const keyboardFrames = await recordDetails(page, '.day-inspector', () => title.press('ArrowUp'), { keyboard: true })
  await expect(panel.getByRole('definition').filter({ hasText: /^30 分钟$/ })).toBeVisible()
  expectContentTransition(keyboardFrames, -1)

  const detailTab = page.getByRole('tab', { name: '选中项' })
  const notesTab = page.getByRole('tab', { name: '当日备注' })
  await detailTab.focus()
  await detailTab.press('ArrowRight')
  await expect(notesTab).toBeFocused()
  await expect(notesTab).toHaveAttribute('aria-selected', 'true')
})
