import { expect } from '@playwright/test'
import { test } from '../../../../web/tests/isolated-server'
import { goalTestSession } from '../../../../web/tests/goal-detail-fixture'

test('observe physical mouse and competing wheel inputs', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const { items } = await data('GET', '/activity-tags')
  const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '10:00', activityTagId: work.activityTagId, fixedOccupied: false },
    { startTime: '10:00', endTime: '11:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] })
  const results: Record<string, unknown> = {}
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion, colorScheme: 'light' })
    await page.goto(service.url + '/schedule')
    const base = page.getByRole('group', { name: '基础模板', exact: true })
    const open = base.getByRole('button', { name: /^基础模板 09:00 –/ })
    const editor = page.getByRole('dialog', { name: '编辑作息格子' })
    const input = editor.getByRole('textbox', { name: '开始时间' })
    const wheel = page.getByRole('dialog', { name: '开始时间滚轮' })
    const minutes = wheel.getByRole('listbox', { name: '分钟', exact: true })
    await open.click()
    await input.fill('09:30')
    await input.click({ position: { x: 34, y: 15 } })
    await minutes.waitFor()
    await minutes.focus()
    const waitCentered = (value: string) => minutes.getByRole('option', { name: value, exact: true }).evaluate(async node => {
      const deadline = performance.now() + 1500
      while (performance.now() < deadline) {
        const style = getComputedStyle(node).transform
        if (style === 'none' || Math.abs(new DOMMatrix(style).m42) < 0.2) return true
        await new Promise(requestAnimationFrame)
      }
      return false
    })
    const initialCentered = await waitCentered('30')
    const box = (await minutes.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await minutes.evaluate(node => {
      node.addEventListener('gotpointercapture', event => node.dataset.gotCapture = String((event as PointerEvent).pointerId))
      node.addEventListener('lostpointercapture', () => node.dataset.lostCapture = 'true')
    })
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 56, { steps: 8 })
    const capture = await minutes.getAttribute('data-got-capture')
    await minutes.evaluate((el, pointerId) => el.releasePointerCapture(pointerId), Number(capture))
    await page.mouse.move(x, y - 65)
    const lost = await minutes.getAttribute('data-lost-capture')
    const beforeRelease = await input.inputValue()
    const canceledCentered = await waitCentered('30')
    await page.mouse.move(x - box.width * 2, y - 65)
    await page.mouse.up()
    const afterLostCapture = await input.inputValue()
    await minutes.focus()
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 56, { steps: 8 })
    await page.keyboard.press('ArrowDown')
    const afterArrow = await input.inputValue()
    await page.mouse.move(x, y - 84, { steps: 4 })
    await page.waitForTimeout(350)
    await page.mouse.up()
    const afterOldPointerRelease = await input.inputValue()
    await page.keyboard.press('Escape')
    const afterEscape = { open: await wheel.isVisible(), focus: await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) }
    results[reducedMotion] = { initialCentered, hadCapture: Boolean(capture), lost: lost === 'true', beforeRelease, canceledCentered, afterLostCapture, afterArrow, afterOldPointerRelease, afterEscape }
  }
  expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('motion.json')
})

test('observe lightweight state changes under both preferences', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const { items } = await data('GET', '/activity-tags')
  const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '10:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  const base = page.getByRole('group', { name: '基础模板', exact: true })
  await base.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await editor.getByRole('checkbox', { name: '固定占用' }).check()
  await editor.getByRole('button', { name: '完成', exact: true }).click()
  let release = () => {}
  const hold = new Promise<void>(resolve => { release = resolve })
  const template = /\/api\/schedule\/template$/
  await page.route(template, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    await hold
    return route.continue()
  })
  const screen: Record<string, unknown> = {}
  const save = page.getByRole('region', { name: '保存作息' })
  await save.getByRole('button', { name: '保存作息', exact: true }).click()
  try {
    await save.getByText('正在保存').waitFor()
    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
      await page.emulateMedia({ reducedMotion, colorScheme: 'light' })
      screen['save::' + reducedMotion] = await save.locator('svg.animate-spin').evaluate(el => ({
        animation: getComputedStyle(el).animationName, duration: getComputedStyle(el).animationDuration,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      }))
    }
  } finally {
    release()
  }
  await save.getByText('正在保存').waitFor({ state: 'hidden' })
  const sampleToggle = async (route: string, name: string, open?: string) => {
    await page.goto(service.url + route)
    if (open) await page.getByRole('button', { name: open, exact: true }).click()
    const toggle = page.getByRole('switch', { name, exact: true })
    await toggle.waitFor()
    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
      await page.emulateMedia({ reducedMotion, colorScheme: 'light' })
      screen[name + '::' + reducedMotion] = await toggle.evaluate(el => ({
        property: getComputedStyle(el, '::before').transitionProperty,
        duration: getComputedStyle(el, '::before').transitionDuration,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      }))
    }
  }
  await sampleToggle('/tasks', '包含已归档')
  await sampleToggle('/day/2026-11-19', '标记为复习', '记录计划外活动')
  expect(JSON.stringify(screen, null, 2) + '\n').toMatchSnapshot('reduced-states.json')
})
