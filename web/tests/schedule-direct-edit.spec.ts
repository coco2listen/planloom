import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { goalTestSession } from './goal-detail-fixture'

test('作息滚轮丢捕获回中，键盘和滚动可接管旧指针', async ({ page, service }) => {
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
    const selectedOffset = () => minutes.getByRole('option', { selected: true }).evaluate(node =>
      Math.round(new DOMMatrix(getComputedStyle(node).transform).m42))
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
    const neighborRotates = await minutes.getByRole('option', { name: '29', exact: true }).evaluate(node =>
      Math.abs(new DOMMatrix(getComputedStyle(node).transform).m23) > 0.1)
    await minutes.press('End')
    const afterEnd = { value: await input.inputValue(), offset: await selectedOffset() }
    await input.fill('09:30')
    await minutes.focus()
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
    // B08 在松手前停顿，以隔离旧指针提交和惯性。
    await page.waitForTimeout(350)
    await page.mouse.up()
    const afterOldPointerRelease = await input.inputValue()
    await waitCentered('31')
    await minutes.focus()
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 56, { steps: 8 })
    await page.mouse.wheel(0, 28)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.mouse.move(x, y - 84, { steps: 4 })
    await page.mouse.up()
    const afterScrollTakeover = { value: await input.inputValue(), centered: await waitCentered('32') }
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 28)
    await page.mouse.up()
    const pickedAfterRelease = (await input.inputValue()).slice(3)
    await page.mouse.move(x, y)
    await minutes.evaluate(node => {
      const option = node.querySelector('[aria-selected="true"]')!
      const offset = () => new DOMMatrix(getComputedStyle(option).transform).m42
      let before: number
      document.addEventListener('pointerdown', () => { before = offset() }, { once: true, capture: true })
      document.addEventListener('pointerdown', () => {
        node.dataset.repressDisplacement = String(Math.round(offset() - before))
      }, { once: true })
    })
    await page.mouse.down()
    const repressDisplacement = await minutes.getAttribute('data-repress-displacement')
    await page.mouse.move(x - box.width * 2, y)
    await page.mouse.up()
    const rapidRepress = { advanced: Number(pickedAfterRelease) > 32, repressDisplacement,
      kept: (await input.inputValue()).slice(3) === pickedAfterRelease }
    await page.keyboard.press('Escape')
    await wheel.waitFor({ state: 'hidden' })
    const afterEscape = { open: await wheel.isVisible(), focus: await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) }
    results[reducedMotion] = { initialCentered, neighborRotates, afterEnd, hadCapture: Boolean(capture), lost: lost === 'true', beforeRelease, canceledCentered, afterLostCapture, afterArrow, afterOldPointerRelease, afterScrollTakeover, rapidRepress, afterEscape }
    await page.keyboard.press('Escape')
    await editor.waitFor({ state: 'hidden' })
  }

  await page.setViewportSize({ width: 390, height: 844 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  const openGrid = page.getByRole('button', { name: '打开时间网格' })
  if (await openGrid.isVisible()) await openGrid.click()
  const anchor = page.getByRole('button', { name: /^基础模板 09:00 –/ })
  await anchor.click()
  const sheet = page.getByRole('dialog', { name: '编辑作息格子' })
  const input = sheet.getByRole('textbox', { name: '开始时间' })
  await input.fill('09:30')
  const wheel = page.getByRole('dialog', { name: '开始时间滚轮' })
  const minutes = wheel.getByRole('listbox', { name: '分钟' })
  const option = minutes.getByRole('option', { name: '30', exact: true })
  const box = (await minutes.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const offset = () => option.evaluate(node => Math.round(new DOMMatrix(getComputedStyle(node).transform).m42))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  const offsets = []
  for (const distance of [3, 14, 28]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - distance }] })
    offsets.push(await offset())
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const value = await input.inputValue()
  await page.keyboard.press('Escape')
  await wheel.waitFor({ state: 'hidden' })
  const innerEscape = { sheetOpen: await sheet.isVisible(), focus: await input.evaluate(node => node === document.activeElement) }
  await page.keyboard.press('Escape')
  await sheet.waitFor({ state: 'hidden' })
  await anchor.and(page.locator(':focus')).waitFor()
  results.touch = { offsets, value, innerEscape, outerFocus: await anchor.evaluate(node => node === document.activeElement),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }
  expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('schedule-wheel-interruption.json')
})

test('未完成时间留在编辑器，非法区间和刷新都不创建配置版本', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const { items } = await data('GET', '/activity-tags')
  const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '10:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] })
  const version = async () => (await data('GET', '/schedule')).template.version.versionId
  const initial = await version()
  await page.goto(service.url + '/schedule')
  const cell = page.getByRole('button', { name: '基础模板 09:00 – 10:00 工作', exact: true })
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  const start = editor.getByRole('textbox', { name: '开始时间' })
  const complete = editor.getByRole('button', { name: '完成编辑', exact: true })
  await cell.click()
  await start.fill('09:')
  await start.press('Escape')
  await complete.click()
  const partial = { input: await start.inputValue(), sameVersion: await version() === initial }
  await start.fill('09:00')
  await start.press('End')
  await start.press('3')
  await start.press('Escape')
  await complete.click()
  const partialFromKeyboard = { input: await start.inputValue(), sameVersion: await version() === initial }

  await start.fill('10:30')
  await start.press('Escape')
  await complete.click()
  const invalid = { message: await editor.getByRole('alert').textContent(), sameVersion: await version() === initial }
  await page.reload()
  await cell.waitFor()
  const editorRestored = await editor.isVisible()
  await cell.click()
  const reloaded = { editorRestored, input: await start.inputValue(), sameVersion: await version() === initial }
  expect(JSON.stringify({ partial, partialFromKeyboard, invalid, reloaded }, null, 2) + '\n')
    .toMatchSnapshot('schedule-incomplete-time.json')
})

test('跨相邻时段的一次编辑从同一保存时刻生效', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const tags = (await data('GET', '/activity-tags')).items as { builtinCode: string; activityTagId: string }[]
  const work = tags.find(tag => tag.builtinCode === 'WORK')!
  const previous = await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '12:00', endTime: '13:00', activityTagId: work.activityTagId, fixedOccupied: false },
    { startTime: '13:00', endTime: '15:00', activityTagId: work.activityTagId, fixedOccupied: true },
  ], weekdayOverrides: [] })
  await service.setClock('2026-11-19T04:30:00Z')
  await page.goto(service.url + '/schedule')
  await page.getByRole('button', { name: '基础模板 12:00 – 13:00 工作', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await editor.getByRole('button', { name: '学习', exact: true }).click()
  await editor.getByRole('textbox', { name: '结束时间' }).fill('14:00')
  const response = page.waitForResponse(reply => reply.request().method() === 'PUT' && reply.url().endsWith('/api/schedule/template'))
  await editor.getByRole('button', { name: '完成编辑' }).click()
  const { data: receipt } = await (await response).json()
  await page.getByText('已保存', { exact: true }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: '基础模板 12:00 – 14:00 学习', exact: true }).waitFor()
  const { template } = await data('GET', '/schedule')
  const { days } = await data('GET', '/schedule/effective?from=2026-11-19&to=2026-11-20')
  const today = days[0].slots.filter((slot: { activityTag: object | null }) => slot.activityTag)
    .map((slot: { startLocal: string; endLocal: string; activityTag: { name: string }; fixedOccupied: boolean }) =>
      [slot.startLocal.slice(11, 16), slot.endLocal.slice(11, 16), slot.activityTag.name, slot.fixedOccupied])
  const slots = template.baseSlots.map((slot: { startTime: string; endTime: string; activityTag: { name: string }; fixedOccupied: boolean }) =>
    [slot.startTime, slot.endTime, slot.activityTag.name, slot.fixedOccupied])
  expect(JSON.stringify({
    previousEffective: previous.effectiveAt,
    effective: receipt.effectiveAt,
    newVersion: receipt.versionId !== previous.versionId,
    sameVersionAfterReload: template.version.versionId === receipt.versionId,
    slots, today,
  }, null, 2) + '\n').toMatchSnapshot('schedule-atomic-edit.json')
})

test('矩阵范围选择可取消，视口换位保留键盘选区', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  const base = page.getByRole('group', { name: '基础模板', exact: true })
  const cell = (hour: string) => base.getByRole('button', { name: new RegExp('^基础模板 ' + hour + ' –') })
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  const selected = () => page.locator('.schedule-matrix [data-selected="true"]').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('aria-label')?.match(/\d{2}:\d{2}/)?.[0]))
  const center = async (hour: string) => {
    const box = (await cell(hour).boundingBox())!
    return [box.x + box.width / 2, box.y + box.height / 2] as const
  }
  const result: Record<string, unknown> = {}
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion })
    await page.setViewportSize({ width: 1201, height: 900 })
    await cell('11:00').scrollIntoViewIfNeeded()
    await page.evaluate(() => window.scrollTo(0, 0))
    const grip = page.locator('.schedule-matrix-body')
    await grip.evaluate(node => {
      node.addEventListener('gotpointercapture', event => { node.setAttribute('data-captured', String((event as PointerEvent).pointerId)) })
    })
    const ranges: unknown[] = []
    for (const cancel of ['Escape', 'pointercancel', 'lostpointercapture', 'blur'] as const) {
      const start = await center('09:00')
      const end = await center('11:00')
      await page.mouse.move(...start)
      await page.mouse.down()
      await page.mouse.move(...end, { steps: 5 })
      await page.mouse.move(end[0], end[1] - 1) // 让原生 gotpointercapture 生效。
      const before = await selected()
      if (cancel === 'Escape') await page.keyboard.press('Escape')
      if (cancel === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')))
      if (cancel === 'pointercancel') await grip.dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', bubbles: true })
      let nativeCapture: boolean | undefined
      if (cancel === 'lostpointercapture') {
        nativeCapture = await grip.evaluate(node => {
          const id = Number(node.getAttribute('data-captured'))
          if (!node.hasPointerCapture(id)) return false
          node.releasePointerCapture(id)
          return true
        })
        await page.mouse.move(end[0], end[1] - 2)
      }
      await page.mouse.up()
      ranges.push({ cancel, before, after: await selected(), editor: await editor.isVisible(), nativeCapture })
    }
    await cell('09:00').focus()
    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Shift+ArrowDown')
    const viewports: unknown[] = []
    for (const [width, height] of [[1280, 720], [768, 620], [390, 620]]) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const editorOpen = await editor.isVisible()
      viewports.push({
        width, height, side: editorOpen ? await editor.getAttribute('data-side') : null,
        title: editorOpen ? await editor.getByRole('heading', { name: '已选 3 格' }).textContent() : null,
        selected: await selected(),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      })
    }
    await cell('11:00').press('Enter')
    await editor.waitFor()
    const rangeTitle = await editor.getByRole('heading', { name: '已选 3 格' }).textContent()
    await page.keyboard.press('Escape')
    await editor.waitFor({ state: 'hidden' })
    await page.evaluate(() => new Promise(requestAnimationFrame))
    const afterEscape = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
    result[reducedMotion] = { ranges, viewports, rangeTitle, afterEscape }
  }
  await page.setViewportSize({ width: 390, height: 620 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  await page.getByRole('button', { name: '选择多格', exact: true }).click()
  async function tap(hour: string) {
    await cell(hour).scrollIntoViewIfNeeded()
    const [x, y] = await center(hour)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await tap('09:00')
  await tap('11:00')
  await editor.waitFor()
  const touchSelected = await selected()
  const touchOpen = await editor.isVisible()
  let writes = 0
  page.on('request', request => { if (request.url().endsWith('/api/schedule/template') && request.method() === 'PUT') writes += 1 })
  if (touchOpen) {
    await editor.getByRole('button', { name: '工作', exact: true }).click()
    await editor.getByRole('button', { name: '完成 3 格编辑' }).click()
    await page.getByText('已保存', { exact: true }).waitFor()
  }
  const persisted = (await data('GET', '/schedule')).template.baseSlots.map(
    (slot: { startTime: string, endTime: string }) => [slot.startTime, slot.endTime])
  expect(JSON.stringify({ result, touchSelected, touchOpen, writes, persisted }, null, 2) + '\n')
    .toMatchSnapshot('schedule-matrix-interruption.json')
})

test('单日可切换到继承的星期，格子输入与焦点跨视口续接', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const { items } = await data('GET', '/activity-tags')
  const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '10:00', activityTagId: work.activityTagId, fixedOccupied: false },
    { startTime: '11:00', endTime: '12:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] })
  for (const index of Array.from({ length: 16 }, (_, index) => index + 1)) {
    await data('POST', '/activity-tags', { name: `需要集中时间的活动标签 ${index}`, category: 'TASK', colorKey: 'work' })
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 620 })
  await page.goto(service.url + '/schedule')
  const visibleDays = () => page.locator('.schedule-matrix-body [role="group"]:visible').evaluateAll(columns =>
    columns.map(column => column.getAttribute('aria-label')))
  const day = page.getByRole('combobox', { name: '显示日期' })
  const saturdayCell = page.getByRole('button', { name: '星期六 09:00 – 10:00 工作' })
  await day.waitFor()
  await page.getByRole('button', { name: '打开时间网格' }).click()
  const initial = { value: await day.inputValue(), days: await visibleDays() }
  await day.selectOption({ label: '周六' })
  await saturdayCell.waitFor()
  const saturday = { value: await day.inputValue(), days: await visibleDays() }

  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  const start = editor.getByRole('textbox', { name: '开始时间' })
  const wheel = page.getByRole('dialog', { name: '开始时间滚轮' })
  const apply = editor.getByRole('button', { name: '完成编辑', exact: true })
  await saturdayCell.press('Enter')
  const editorTitle = await editor.getByRole('heading', { name: '周六', exact: true }).textContent()
  await start.fill('09:15')
  await start.press('End')
  await start.press('Shift+ArrowLeft')
  const readInput = () => start.evaluate((input: HTMLInputElement) => ({
    value: input.value, focused: document.activeElement === input,
    selection: [input.selectionStart, input.selectionEnd],
  }))
  const inSheet = await readInput()
  async function resize(width: number, height: number) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await editor.waitFor()
    return readInput()
  }
  const inPopover = await resize(768, 620)
  const returnedToSheet = await resize(390, 620)
  await start.press('ArrowRight')
  await wheel.waitFor()
  await start.press('Escape')
  await wheel.waitFor({ state: 'hidden' })
  const afterClosingWheel = await readInput()
  const content = editor.locator('.schedule-editor-body')
  const beforeScroll = (await apply.boundingBox())!
  const contentScrolled = await content.evaluate(element => {
    element.scrollTop = element.scrollHeight
    return element.scrollTop > 0
  })
  const afterScroll = (await apply.boundingBox())!
  const footer = { contentScrolled, staysAtSameHeight: beforeScroll.y === afterScroll.y,
    withinViewport: afterScroll.y + afterScroll.height <= 620 }
  await page.keyboard.press('Escape')
  await editor.waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())))
  const afterClosingEditor = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))

  await day.selectOption({ label: '基础模板' })
  const returnedToBase = await visibleDays()
  await day.selectOption({ label: '周六' })
  await saturdayCell.click()
  const getTemplate = async () => (await data('GET', '/schedule')).template
  const beforeSave = (await getTemplate()).weekdayOverrides.length
  await editor.getByRole('button', { name: '清空未安排', exact: true }).click()
  await editor.waitFor({ state: 'hidden' })
  const cleared = await page.getByRole('button', { name: '星期六 09:00 – 10:00 未安排' }).getAttribute('aria-label')
  await page.getByText('已保存', { exact: true }).waitFor()
  const { baseSlots, weekdayOverrides } = await getTemplate()
  const times = (slots: { startTime: string, endTime: string }[]) => slots.map(slot => [slot.startTime, slot.endTime])
  const saved = { base: times(baseSlots), overrides: weekdayOverrides.map(({ weekday, slots }: {
    weekday: number, slots: { startTime: string, endTime: string }[],
  }) => [weekday, times(slots)]) }
  await page.reload()
  await day.selectOption({ label: '周六' })
  await page.getByRole('button', { name: '打开时间网格' }).click()
  const reloaded = await page.getByRole('button', { name: '星期六 09:00 – 10:00 未安排' }).getAttribute('aria-label')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(JSON.stringify({ initial, saturday, editorTitle, inSheet, inPopover, returnedToSheet, afterClosingWheel, afterClosingEditor,
    footer, returnedToBase, cleared, beforeSave, saved, reloaded, overflow }, null, 2) + '\n')
    .toMatchSnapshot('schedule-single-day-edit.json')
})

test('当前格有并发改动时并列显示值，处理后保留另一格和其他字段', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const { items } = await data('GET', '/activity-tags')
  const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
  const template = (start: string) => ({ baseSlots: [
    { startTime: start, endTime: '10:00', activityTagId: work.activityTagId, fixedOccupied: false },
    { startTime: '10:00', endTime: '11:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] })
  await data('PUT', '/schedule/template', template('09:00'))
  await page.goto(service.url + '/schedule')
  const base = page.getByRole('group', { name: '基础模板', exact: true })
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await base.getByRole('button', { name: /^基础模板 10:00 –/ }).click()
  await editor.getByRole('switch', { name: '固定占用' }).click()
  await editor.getByRole('button', { name: '完成编辑', exact: true }).click()
  await base.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
  await editor.getByRole('button', { name: '学习', exact: true }).click()
  await editor.getByLabel('开始时间', { exact: true }).fill('09:20')
  await editor.getByLabel('结束时间', { exact: true }).fill('09:50')
  await editor.getByLabel('结束时间', { exact: true }).press('Escape')
  const concurrent = template('09:10')
  concurrent.baseSlots[1].fixedOccupied = true
  await data('PUT', '/schedule/template', concurrent)
  await page.getByRole('button', { name: '已连接，刷新状态' }).click()
  const recover = page.getByRole('button', { name: '读回作息', exact: true })
  await recover.click()
  const comparison = editor.getByRole('region', { name: '当前格子的改动' })
  const conflict = await comparison.innerText({ timeout: 2500 })
    .then(text => text.split('\n').filter(Boolean), () => null)
  const atConflict = conflict && {
    completeDisabled: await editor.getByRole('button', { name: '完成编辑', exact: true }).isDisabled(),
    otherEnd: await editor.getByLabel('结束时间', { exact: true }).inputValue(),
    otherTag: await editor.getByRole('button', { pressed: true }).allTextContents(),
    recoveryBarVisible: await page.getByRole('region', { name: '保存作息' }).isVisible(),
  }
  if (conflict) {
    await comparison.getByRole('button', { name: '使用当前值' }).click()
    await editor.getByRole('button', { name: '完成编辑', exact: true }).click()
    await page.getByText('已保存', { exact: true }).waitFor()
  }
  const saved = (await data('GET', '/schedule')).template.baseSlots.map(
    (slot: { startTime: string, endTime: string, activityTag: { name: string }, fixedOccupied: boolean }) =>
      [slot.startTime, slot.endTime, slot.activityTag.name, slot.fixedOccupied])
  expect(JSON.stringify({ conflict, atConflict, saved }, null, 2) + '\n')
    .toMatchSnapshot('schedule-cell-conflict.json')
})

test('作息实际提交后收到空回执，读回失败保留草稿且不再写入', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  await page.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await editor.getByRole('button', { name: '工作', exact: true }).click()
  const writes: number[] = []
  let readsFailed = 0
  await page.route('**/api/schedule/template', async route => {
    const upstream = await route.fetch()
    writes.push(upstream.status())
    await route.fulfill({ response: upstream, json: { code: 'SUCCESS', message: '成功', data: null } })
  })
  await page.route('**/api/schedule', route => {
    if (writes.length) {
      readsFailed += 1
      return route.fulfill({ status: 500, contentType: 'application/problem+json', json: {
        type: 'urn:planloom:problem:internal-error', status: 500, title: '内部错误', detail: '测试中的读回失败。', code: 'INTERNAL_ERROR',
      } })
    }
    return route.continue()
  })
  const saveBar = page.getByRole('region', { name: '保存作息' })
  await editor.getByRole('button', { name: '完成编辑', exact: true }).click()
  const confirm = saveBar.getByRole('button', { name: '读回作息', exact: true })
  const canRead = await confirm.waitFor({ timeout: 2500 }).then(() => true, () => false)
  if (canRead) {
    await confirm.click()
    await page.getByText('测试中的读回失败。', { exact: true }).waitFor()
  }
  const pending = {
    status: await page.locator('main > header .ui-status-pill').allTextContents(),
    bar: await saveBar.getByText('结果待核实', { exact: true }).isVisible(),
    draft: await page.getByRole('button', { name: /^基础模板 09:00 – 10:00 工作/ }).isVisible(),
    readFailed: readsFailed > 0,
  }
  await page.unroute('**/api/schedule')
  if (canRead) await confirm.click()
  const candidate = canRead ? await page.getByText('当前模板与草稿一致，原请求结果仍待核实。', { exact: true }).innerText() : null
  const saved = (await data('GET', '/schedule')).template.baseSlots.map(
    (slot: { startTime: string, endTime: string }) => [slot.startTime, slot.endTime])
  expect(JSON.stringify({ pending, writes, saved, candidate }, null, 2) + '\n').toMatchSnapshot('schedule-null-receipt.json')
})

test('保存回执存在但读回失败时保留待核实，随后读回确认只写一次', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  await page.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await editor.getByRole('button', { name: '工作', exact: true }).click()
  let puts = 0
  let readsFailed = 0
  await page.route('**/api/schedule/template', async route => {
    const upstream = await route.fetch()
    puts += 1
    await route.fulfill({ response: upstream })
  })
  await page.route('**/api/schedule', route => {
    if (puts) {
      readsFailed += 1
      return route.fulfill({ status: 500, contentType: 'application/problem+json', json: {
        type: 'urn:planloom:problem:internal-error', status: 500, title: '内部错误', detail: '测试中的读回失败。', code: 'INTERNAL_ERROR',
      } })
    }
    return route.continue()
  })
  const saveBar = page.getByRole('region', { name: '保存作息' })
  await editor.getByRole('button', { name: '完成编辑', exact: true }).click()
  const confirm = saveBar.getByRole('button', { name: '读回作息', exact: true })
  await confirm.waitFor({ timeout: 2500 }).catch(() => undefined)
  const pending = {
    status: await page.locator('main > header .ui-status-pill').allTextContents(),
    bar: await saveBar.getByText('结果待核实', { exact: true }).isVisible(),
    draft: await page.getByRole('button', { name: /^基础模板 09:00 – 10:00 工作/ }).isVisible(),
    readFailed: readsFailed > 0,
  }
  await page.unroute('**/api/schedule')
  if (await confirm.isVisible()) await confirm.click()
  await page.getByText('已保存', { exact: true }).waitFor()
  const saved = (await data('GET', '/schedule')).template.baseSlots.map(
    (slot: { startTime: string, endTime: string }) => [slot.startTime, slot.endTime])
  expect(JSON.stringify({ pending, puts, saved }, null, 2) + '\n').toMatchSnapshot('schedule-read-back-required.json')
})

test('待核实的原请求只在原规划空间恢复', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await page.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
  await editor.getByRole('button', { name: '工作', exact: true }).click()
  await page.route('**/api/schedule/template', route => route.abort('failed'), { times: 1 })
  await editor.getByRole('button', { name: '完成编辑', exact: true }).click()
  await page.getByText('结果待核实', { exact: true }).waitFor()
  const original = await service.readWorkspace()
  const nextDirectory = join(service.userHome, 'second-workspace')
  await data('POST', '/settings/planning-space/relocation', {
    mode: 'NEW', directory: nextDirectory, deleteOldDirectory: false,
  })
  await service.stopProcess()
  await page.getByText('连接已断开，页面暂为只读。').waitFor({ timeout: 25000 })
  await service.restartInitialized()
  await page.getByText('未配置', { exact: true }).first().waitFor({ timeout: 25000 })
  await page.getByRole('button', { name: '采用建议', exact: true }).waitFor()
  const newSpace = {
    different: (await service.readWorkspace()).database.path !== original.database.path,
    editor: await editor.isVisible(),
    uncertain: await page.getByText('结果待核实', { exact: true }).isVisible(),
  }
  // 隔离夹具通过配置重新打开保留的旧数据库，测试原标签页往返。
  await service.stopProcess()
  await page.getByText('连接已断开，页面暂为只读。').waitFor({ timeout: 25000 })
  const configPath = join(service.home, 'config.json')
  const config = JSON.parse(await readFile(configPath, 'utf8'))
  await writeFile(configPath, JSON.stringify({ ...config, workspace: original.directory }))
  await service.restartInitialized()
  await page.getByText('结果待核实', { exact: true }).waitFor()
  const originalSpace = {
    same: (await service.readWorkspace()).database.path === original.database.path,
    uncertain: await page.getByText('结果待核实', { exact: true }).isVisible(),
    editor: await editor.isVisible(),
  }
  expect(JSON.stringify({ newSpace, originalSpace }, null, 2) + '\n').toMatchSnapshot('schedule-pending-space-switch.json')
})

test('手机作息定位晚间精确格，完成活动标签编辑后自动保存', async ({ page, service }, info) => {
  const { data } = await goalTestSession(page, service)
  const { items } = await data('GET', '/activity-tags')
  const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
  const free = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'FREE')
  const common = { startTime: '00:00', endTime: '07:00', activityTagId: free.activityTagId, fixedOccupied: false }
  await data('PUT', '/schedule/template', {
    baseSlots: [common, { startTime: '19:00', endTime: '21:00', activityTagId: work.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [{ weekday: 6, slots: [common,
      { startTime: '19:15', endTime: '21:00', activityTagId: free.activityTagId, fixedOccupied: false }] }],
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(service.url + '/schedule')
  const shortcut = page.getByRole('button', { name: '周六覆盖', exact: true })
  await shortcut.click()
  const changes = page.getByRole('region', { name: '覆盖时段' })
  const overview = page.getByRole('region', { name: '全天概览' })
  const grid = page.locator('.schedule-matrix-body')
  const before = { rows: await changes.getByRole('button').allInnerTexts(),
    overviewCount: await overview.getByRole('button').count(), gridOpen: await grid.isVisible() }
  await page.screenshot({ path: info.outputPath('schedule-mobile-overview.png'), animations: 'disabled' })
  await changes.getByRole('button', { name: '定位 19:15–21:00 自由', exact: true }).press('Enter')
  const cell = grid.getByRole('button', { name: '星期六 19:15 – 21:00 自由', exact: true })
  await cell.and(page.locator(':focus')).waitFor()
  const proportions = await cell.evaluate(node => ({
    height: Math.round(node.getBoundingClientRect().height),
    fullDay: Math.round(node.parentElement!.getBoundingClientRect().height),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }))
  await cell.press('Enter')
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  const time = await Promise.all(['开始时间', '结束时间'].map(name => editor.getByRole('textbox', { name }).inputValue()))
  await editor.getByRole('button', { name: '工作', exact: true }).click()
  await editor.getByRole('button', { name: '完成编辑', exact: true }).click()
  await page.getByText('已保存', { exact: true }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: '周六覆盖', exact: true }).click()
  await page.getByRole('button', { name: '定位 19:15–21:00 工作', exact: true }).waitFor()
  const latest = await data('GET', '/schedule')
  const slots = latest.template.weekdayOverrides[0].slots.map((slot: {
    startTime: string, endTime: string, activityTag: { builtinCode: string },
  }) => [slot.startTime, slot.endTime, slot.activityTag.builtinCode])
  expect(JSON.stringify({ before, proportions, time, slots }, null, 2) + '\n')
    .toMatchSnapshot('schedule-mobile-overview.json')
})

test('活动标签响应丢失后，即使后来停用也能读取同名候选并保留输入', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/schedule')
  await page.getByRole('button', { name: '活动标签', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '活动标签', exact: true })
  await dialog.getByRole('button', { name: '新建活动标签' }).click()
  const name = dialog.getByRole('textbox', { name: '名称' })
  await name.fill('休息散步')
  const writes: { key: string | null; status: number }[] = []
  await page.route('**/api/activity-tags', async route => {
    const response = await route.fetch()
    writes.push({ key: route.request().headers()['idempotency-key'] ?? null, status: response.status() })
    await route.abort('failed')
  })
  const create = dialog.getByRole('button', { name: '新建', exact: true })
  await create.click()
  const recover = dialog.getByRole('button', { name: '读回活动标签' })
  await recover.waitFor()
  const { items } = await data('GET', '/activity-tags')
  const tag = items.find((item: { name: string }) => item.name === '休息散步')
  await data('POST', '/activity-tags/' + tag.activityTagId + '/disable', { baseVersion: tag.version })
  const read = page.waitForRequest(request => request.url().endsWith('/api/activity-tags?includeDisabled=true'))
  await recover.click()
  const readMethod = (await read).method()
  const observed = dialog.getByText('已读到同名标签「休息散步」。原请求结果仍待核实。', { exact: true })
  await observed.waitFor()
  expect(JSON.stringify({
    readMethod, writes, draft: await name.inputValue(), createDisabled: await create.isDisabled(),
    evidence: await observed.innerText(), overflow: await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }, null, 2) + '\n').toMatchSnapshot('schedule-activity-tag-unknown.json')
})
