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

async function createPlan(request: APIRequestContext, hours: string[]) {
  const { date, activityTagId } = await nextMealDay(request)
  await data(await request.patch('/api/activity-tags/' + activityTagId, { data: { includeInPlan: true } }))
  const { items } = await data<{ items: { planItemId: string }[] }>(await request.post('/api/days/' + date + '/plan', {
    data: { items: hours.map(hour => ({
      kind: 'LIFE', activityTagId,
      timeRange: { start: { local: `${date}T${hour}:00` }, end: { local: `${date}T${hour}:30` } },
    })) },
  }), 201)
  return { date, items }
}

async function recordDetails(page: Page, selector: string, click: () => Promise<void>) {
  const recording = await page.evaluateHandle(selector => ({
    frames: new Promise<DetailFrame[]>(resolve => {
      document.addEventListener('click', () => {
        const frames: DetailFrame[] = []
        const start = performance.now()
        function sample(now: number) {
          const panel = document.querySelector(selector)
          const detail = panel?.querySelector('.day-selected-item')
          if (panel && detail) {
            const style = getComputedStyle(detail)
            frames.push({
              left: Math.round(panel.getBoundingClientRect().left),
              opacity: Number(style.opacity),
              translate: style.translate === 'none' ? 0 : Number.parseFloat(style.translate),
            })
          }
          if (now - start < 350) requestAnimationFrame(sample)
          else resolve(frames)
        }
        requestAnimationFrame(sample)
      }, { capture: true, once: true })
    }),
  }), selector)
  try {
    await click()
    const frames = await recording.evaluate(recording => recording.frames)
    expect(frames.at(-1)).toMatchObject({ opacity: 1, translate: 0 })
    return frames
  } finally {
    await recording.dispose()
  }
}

function expectContentTransition(frames: DetailFrame[]) {
  const start = frames[0]
  const hasIntermediateFrame = frames.some(({ opacity, translate }) =>
    opacity > start.opacity && opacity < 1 && translate > 0 && translate < start.translate,
  )
  expect(hasIntermediateFrame, '详情内容应淡入并从右侧移动').toBe(true)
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
          { activityTagId, startTime: '13:00', endTime: '13:30', fixedOccupied: false },
        ] },
      }))
      await page.goto('/day/' + date)
      const card = page.locator('article[data-schedule-item]').nth(1)
      const panel = page.getByRole('tabpanel', { name: '选中项详情' })
      await expect(panel.getByText(/12:00.*12:30/)).toBeVisible()
      const frames = await recordDetails(page, '.dic2-rail', () => card.click({ position: { x: 5, y: 10 } }))
      await expect(panel.getByText(/13:00.*13:30/)).toBeVisible()
      if (reducedMotion === 'reduce') {
        expectImmediateDetails(frames)
      } else {
        expect(new Set(frames.map(frame => frame.left)).size).toBe(1)
        expectContentTransition(frames)
      }
    })

    test('窄屏从时间轴切到计划详情', async ({ page, request }) => {
      await page.setViewportSize({ width: 680, height: 900 })
      const { date, items: [item] } = await createPlan(request, ['12'])
      await page.goto('/day/' + date)
      await page.getByRole('button', { name: '时间轴', exact: true }).click()
      const timeline = page.getByRole('dialog', { name: '时间轴' })
      const entry = timeline.locator('#day-track-item-' + item.planItemId)
      await expect(entry).toBeVisible()
      await timeline.evaluate(async panel => {
        await Promise.allSettled(panel.getAnimations().map(animation => animation.finished))
      })
      const frames = await recordDetails(page, '.day-details-drawer', () => entry.click())
      const panel = page.getByRole('dialog', { name: '计划详情' })
      await expect(panel.getByText(/12:00.*12:30/)).toBeVisible()
      if (reducedMotion === 'reduce') expectImmediateDetails(frames)
      else expectContentTransition(frames)
      await page.keyboard.press('Escape')
      await expect(panel).toBeHidden()
      await expect(page.locator(`#plan-item-${item.planItemId} .day-item-title`)).toBeFocused()
    })
  })
}

test('宽屏右栏已展开时直接点击另一张卡片', async ({ page, request }) => {
  const { date, items: [first, second] } = await createPlan(request, ['12', '13'])
  await page.goto('/day/' + date)
  const panel = page.getByRole('tabpanel', { name: '选中项详情' })
  await expect(panel.getByText(/12:00.*12:30/)).toBeVisible()
  await expect(page.locator('#plan-item-' + first.planItemId)).toHaveAttribute('data-selected', 'true')
  const card = page.locator('#plan-item-' + second.planItemId)
  const frames = await recordDetails(page, '.dic2-rail', () => card.click({ position: { x: 5, y: 10 } }))
  await expect(panel.getByText(/13:00.*13:30/)).toBeVisible()
  expect(new Set(frames.map(frame => frame.left)).size).toBe(1)
  expectContentTransition(frames)
})
