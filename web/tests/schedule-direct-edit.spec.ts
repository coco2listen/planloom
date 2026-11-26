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
    await page.mouse.down()
    const centeredOnRepress = await waitCentered(pickedAfterRelease)
    await page.mouse.move(x - box.width * 2, y)
    await page.mouse.up()
    const rapidRepress = { advanced: Number(pickedAfterRelease) > 32, centeredOnRepress,
      kept: (await input.inputValue()).slice(3) === pickedAfterRelease }
    await page.keyboard.press('Escape')
    const afterEscape = { open: await wheel.isVisible(), focus: await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) }
    results[reducedMotion] = { initialCentered, neighborRotates, hadCapture: Boolean(capture), lost: lost === 'true', beforeRelease, canceledCentered, afterLostCapture, afterArrow, afterOldPointerRelease, afterScrollTakeover, rapidRepress, afterEscape }
  }
  expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('schedule-wheel-interruption.json')
})

test('同一规划空间重连、换进程和重载后保留两层草稿及输入焦点', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const { items } = await data('GET', '/activity-tags')
  const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '10:00', activityTagId: work.activityTagId, fixedOccupied: false },
    { startTime: '10:00', endTime: '11:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  const base = page.getByRole('group', { name: '基础模板', exact: true })
  const cell = base.getByRole('button', { name: /^基础模板 09:00 –/ })
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  const bar = page.getByRole('region', { name: '保存作息' })
  const start = editor.getByRole('textbox', { name: '开始时间' })
  const split = editor.getByRole('textbox', { name: '拆分时间' })
  await base.getByRole('button', { name: /^基础模板 10:00 –/ }).click()
  await editor.getByRole('checkbox', { name: '固定占用' }).check()
  await editor.getByRole('button', { name: '完成', exact: true }).click()
  await cell.click()
  await editor.getByRole('button', { name: '学习', exact: true }).click()
  await editor.getByRole('checkbox', { name: '固定占用' }).check()
  await start.fill('09:20')
  await start.press('Escape')
  await editor.getByRole('button', { name: '拆分', exact: true }).click()
  await split.fill('09:37')
  await split.press('Escape')
  await split.press('Shift+ArrowLeft')
  await split.press('Shift+ArrowLeft')
  const draft = async () => ({
    start: await start.inputValue(), split: await split.inputValue(),
    tag: await editor.getByRole('button', { pressed: true }).allTextContents(),
    fixed: await editor.getByRole('checkbox', { name: '固定占用' }).isChecked(),
    grid: await bar.getByText('1 处未保存', { exact: true }).textContent(),
    focus: await split.evaluate((input: HTMLInputElement) => ({
      active: input === document.activeElement, selection: [input.selectionStart, input.selectionEnd],
    })),
  })
  const before = await draft()
  const pidBeforeNetworkLoss = (await service.health()).pid
  const settings = page.locator('.topbar-actions').getByRole('link', { name: '设置', exact: true })
  await page.context().setOffline(true)
  await page.getByText('连接已断开，页面暂为只读。').waitFor({ timeout: 25000 })
  await settings.focus()
  await page.context().setOffline(false)
  await page.getByText('连接已恢复，已重新读取。').waitFor({ timeout: 25000 })
  const sameProcess = {
    samePid: (await service.health()).pid === pidBeforeNetworkLoss,
    start: await start.inputValue(),
    focusStayed: await settings.evaluate(link => document.activeElement === link),
  }
  await split.focus()
  await split.press('Escape')
  await split.press('End')
  await split.press('Shift+ArrowLeft')
  await split.press('Shift+ArrowLeft')
  const interruptions = []
  for (let round = 0; round < 2; round += 1) {
    const oldPid = (await service.health()).pid
    await service.stopProcess()
    await page.getByText('连接已断开，页面暂为只读。').waitFor({ timeout: 25000 })
    const offline = { disabled: await cell.isDisabled(), editor: await editor.isVisible() }
    await service.restartInitialized()
    await page.getByText('连接已恢复，已重新读取。').waitFor({ timeout: 25000 })
    await editor.waitFor({ timeout: 2000 }).catch(() => undefined)
    interruptions.push({ differentPid: (await service.health()).pid !== oldPid, offline,
      resumed: await editor.isVisible() ? await draft() : null })
  }
  await page.reload()
  await editor.waitFor({ timeout: 2000 }).catch(() => undefined)
  const reloaded = await editor.isVisible() ? await draft() : null
  if (reloaded) await bar.getByRole('button', { name: '放弃', exact: true }).click()
  await page.reload()
  await cell.waitFor()
  const discarded = { editor: await editor.isVisible(), changes: await bar.getByText(/处未保存/).count() }
  expect(JSON.stringify({ before, sameProcess, interruptions, reloaded, discarded }, null, 2) + '\n')
    .toMatchSnapshot('schedule-draft-reconnect.json')
})

test('矩阵范围选择可取消，视口换位保留键盘选区', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  const base = page.getByRole('group', { name: '基础模板', exact: true })
  const cell = (hour: string) => base.getByRole('button', { name: new RegExp('^基础模板 ' + hour + ' –') })
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  const selected = () => base.locator('[data-selected="true"]').evaluateAll(nodes =>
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
    for (const width of [1201, 1200, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      viewports.push({
        width, axis: await editor.getAttribute('data-side', { timeout: 1000 }).then(
          side => side === 'top' || side === 'bottom' ? 'vertical' : 'horizontal', () => null),
        selected: await selected(),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      })
    }
    await page.keyboard.press('Escape')
    await editor.waitFor({ state: 'hidden' })
    await page.evaluate(() => new Promise(requestAnimationFrame))
    const afterEscape = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
    result[reducedMotion] = { ranges, viewports, afterEscape }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  const start = await center('09:00')
  const end = await center('11:00')
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', [x, y]: readonly number[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await touch('touchStart', start)
  await touch('touchMove', end)
  await touch('touchEnd', end)
  const touchSelected = await selected()
  const touchOpen = await editor.isVisible()
  let writes = 0
  page.on('request', request => { if (request.url().endsWith('/api/schedule/template') && request.method() === 'PUT') writes += 1 })
  if (touchOpen) {
    await editor.getByRole('button', { name: '工作', exact: true }).click()
    await editor.getByRole('button', { name: '应用到 3 格' }).click()
    await page.getByRole('button', { name: '保存作息', exact: true }).click()
    await page.getByText('已保存', { exact: true }).waitFor()
  }
  const persisted = (await data('GET', '/schedule')).template.baseSlots.map(
    (slot: { startTime: string, endTime: string }) => [slot.startTime, slot.endTime])
  expect(JSON.stringify({ result, touchSelected, touchOpen, writes, persisted }, null, 2) + '\n')
    .toMatchSnapshot('schedule-matrix-interruption.json')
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
  await editor.getByRole('checkbox', { name: '固定占用' }).check()
  await editor.getByRole('button', { name: '完成', exact: true }).click()
  await base.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
  await editor.getByRole('button', { name: '学习', exact: true }).click()
  await editor.getByLabel('开始时间', { exact: true }).fill('09:20')
  await editor.getByLabel('结束时间', { exact: true }).fill('09:50')
  await editor.getByLabel('结束时间', { exact: true }).press('Escape')
  await data('PUT', '/schedule/template', template('09:10'))
  await page.getByRole('button', { name: '已连接，刷新状态' }).click()
  const recover = page.getByRole('button', { name: '读回作息', exact: true })
  await recover.click()
  const comparison = editor.getByRole('region', { name: '当前格子的改动' })
  const conflict = await comparison.innerText({ timeout: 2500 })
    .then(text => text.split('\n').filter(Boolean), () => null)
  const atConflict = conflict && {
    completeDisabled: await editor.getByRole('button', { name: '完成', exact: true }).isDisabled(),
    otherEnd: await editor.getByLabel('结束时间', { exact: true }).inputValue(),
    otherTag: await editor.getByRole('button', { pressed: true }).allTextContents(),
    matrix: await page.getByText('1 处未保存', { exact: true }).count(),
  }
  if (conflict) {
    await comparison.getByRole('button', { name: '使用当前值' }).click()
    await editor.getByRole('button', { name: '完成', exact: true }).click()
    await page.getByRole('button', { name: '保存作息', exact: true }).click()
    await page.getByText('已保存', { exact: true }).waitFor()
  }
  const saved = (await data('GET', '/schedule')).template.baseSlots.map(
    (slot: { startTime: string, endTime: string, activityTag: { name: string }, fixedOccupied: boolean }) =>
      [slot.startTime, slot.endTime, slot.activityTag.name, slot.fixedOccupied])
  expect(JSON.stringify({ conflict, atConflict, saved }, null, 2) + '\n')
    .toMatchSnapshot('schedule-cell-conflict.json')
})

test('保存回执存在但读回失败时保留待核实，随后读回确认只写一次', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  await page.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await editor.getByRole('button', { name: '工作', exact: true }).click()
  await editor.getByRole('button', { name: '完成', exact: true }).click()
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
        status: 500, title: '内部错误', detail: '测试中的读回失败。', code: 'INTERNAL_ERROR',
      } })
    }
    return route.continue()
  })
  const saveBar = page.getByRole('region', { name: '保存作息' })
  await saveBar.getByRole('button', { name: '保存作息', exact: true }).click()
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

test('实际更换规划空间隔离草稿，回到原空间的同一标签页仍可续作', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await page.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
  await editor.getByLabel('开始时间', { exact: true }).fill('09:20')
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
    draft: await page.getByText('格内有未应用改动', { exact: true }).count(),
  }
  // 隔离夹具通过配置重新打开保留的旧数据库，测试原标签页往返。
  await service.stopProcess()
  await page.getByText('连接已断开，页面暂为只读。').waitFor({ timeout: 25000 })
  const configPath = join(service.home, 'config.json')
  const config = JSON.parse(await readFile(configPath, 'utf8'))
  await writeFile(configPath, JSON.stringify({ ...config, workspace: original.directory }))
  await service.restartInitialized()
  await editor.waitFor({ timeout: 10000 }).catch(() => undefined)
  const originalSpace = {
    same: (await service.readWorkspace()).database.path === original.database.path,
    restored: await editor.isVisible() ? await editor.getByLabel('开始时间', { exact: true }).inputValue() : null,
  }
  expect(JSON.stringify({ newSpace, originalSpace }, null, 2) + '\n').toMatchSnapshot('schedule-draft-space-switch.json')
})
