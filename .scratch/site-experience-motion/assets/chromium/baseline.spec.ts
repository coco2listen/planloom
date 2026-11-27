import { expect, type Page } from '@playwright/test'
import { test } from '../../../../web/tests/isolated-server'
import { goalTestSession } from '../../../../web/tests/goal-detail-fixture'

const viewports = [[1440, 900], [1366, 768], [1366, 900], [735, 900], [390, 900], [390, 844], [390, 768], [390, 740], [375, 800], [360, 800]]
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' })
const urlPath = (page: Page) => new URL(page.url()).pathname.replace(/\/(goals|tasks)\/\d+/, '/$1/:id')
const navNames = ['日计划', '目标', '任务', '作息', '规则与决策', '统计']
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n'

test('记录打包版入口、尺寸、主题和弹层的可观察基线', async ({ page, service, browser }, info) => {
  await page.goto(service.url + '/')
  await heading(page, '欢迎使用 Planloom').waitFor()
  const freshHome = urlPath(page)
  const freshLayout: Record<string, number> = {}
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height })
    freshLayout[`${width}×${height}`] = await overflow(page)
  }
  const { createGoal, createTask } = await goalTestSession(page, service)
  const goalId = (await createGoal({ name: '覆盖盘点目标' })).goal.goal.goalId
  const taskId = await createTask({ name: '覆盖盘点任务', attributions: [{ goalId }] })
  await page.goto(service.url + '/')
  await heading(page, /19日/).waitFor()
  const currentHome = urlPath(page)
  const nav = page.getByRole('navigation', { name: '主导航' })
  const shellLinks = await nav.getByRole('link').allTextContents()
  const panels: Record<string, unknown> = {}
  for (const [name, path] of [...navNames.map(name => [name, '']), ['设置', ''], ['覆盖盘点目标', '/goals/' + goalId],
    ['覆盖盘点任务', '/tasks/' + taskId], ['草稿', '/day/2026-11-19/draft'], ['复盘', '/day/2026-11-19/review']]) {
    await page.setViewportSize({ width: 1440, height: 900 })
    if (path) await page.goto(service.url + path)
    else if (name === '设置') await page.locator('.topbar-actions').getByRole('link', { name }).click()
    else await nav.getByRole('link', { name, exact: true }).click()
    await heading(page, ['日计划', '草稿', '复盘'].includes(name) ? /19日/ : new RegExp(name)).waitFor()
    if (name === '统计') await page.getByLabel('统计口径').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const observed: Record<string, number> = {}
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      observed[`${width}×${height}`] = await overflow(page)
    }
    panels[name] = { path: urlPath(page), overflow: observed }
    if (['日计划', '规则与决策', '统计', '作息'].includes(name)) {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.screenshot({ path: info.outputPath(name + '-390.png'), animations: 'disabled' })
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  const routeSamples: Record<string, unknown> = {}
  for (const path of ['/setup', '/settings?category=data-snapshot', '/settings?category=unknown',
    '/goals?status=unknown&sort=unknown', '/tasks?started=unknown&status=unknown',
    '/stats?period=unknown&date=nonsense', '/__coverage_missing__', '/day/2026-11-19/unknown', '/day/not-a-date',
    '/day/not-a-date/draft', '/day/not-a-date/review', '/goals/99999999?review=unknown', '/tasks/99999999']) {
    const response = await page.goto(service.url + path)
    if (response?.ok()) {
      await page.locator('.topbar, #root').first().waitFor()
      if (!path.endsWith('/unknown')) await nav.waitFor()
    }
    if (path.includes('not-a-date') || path.includes('99999999')) {
      await page.getByText(/日期格式|无效|不存在|未找到|无法读取|错误/).last().waitFor({ timeout: 3500 }).catch(() => undefined)
    }
    if (path.startsWith('/settings') || path === '/setup') await heading(page, '设置').waitFor()
    if (path.startsWith('/stats')) await heading(page, '统计').waitFor()
    const main = page.locator('main').first()
    routeSamples[path] = { path: new URL(page.url()).pathname + new URL(page.url()).search, documentStatus: response?.status(),
      main: await main.count() ? (await main.innerText()).split('\n').map(line => line.trim()).filter(Boolean).slice(0, 6)
        : (await page.locator('body').innerText()).split('\n').map(line => line.trim()).filter(Boolean).at(-1),
      activeSettings: await page.locator('[aria-current="location"]').allTextContents() }
  }

  await nav.getByRole('link', { name: '作息', exact: true }).click()
  await page.getByRole('button', { name: '时长与偏好', exact: true }).click()
  const prefs = page.getByRole('dialog', { name: '时长与偏好' })
  const toggle = prefs.getByRole('switch')
  await toggle.waitFor()
  if (await toggle.getAttribute('aria-checked') !== 'true') await toggle.click()
  const theme: Record<string, unknown> = {}
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    theme[colorScheme] = await toggle.evaluate(async node => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      await Promise.allSettled(node.getAnimations({ subtree: true }).map(animation => animation.finished))
      const thumb = node.querySelector('[data-slot="switch-thumb"]')!
      const style = getComputedStyle(node)
      const body = getComputedStyle(document.body)
      const input = node.closest('[role="dialog"]')?.querySelector('input')
      return { checked: node.getAttribute('aria-checked'), osDark: matchMedia('(prefers-color-scheme: dark)').matches,
        rootClass: document.documentElement.className, scheme: body.colorScheme, background: body.backgroundColor,
        foreground: body.color, switchBackground: style.backgroundColor, switchThumb: getComputedStyle(thumb).backgroundColor,
        switchTransition: style.transitionProperty,
        dialogAnimation: getComputedStyle(node.closest('[role="dialog"]')!).animationName,
        inputBackground: input ? getComputedStyle(input).backgroundColor : null }
    })
  }
  await page.keyboard.press('Escape')
  await prefs.waitFor({ state: 'hidden' })
  await page.goto(service.url + '/goals/' + goalId)
  await page.getByRole('button', { name: '目标更多操作' }).click()
  await page.getByRole('menuitem', { name: '删除目标' }).click()
  const alert = page.getByRole('alertdialog')
  await alert.waitFor()
  const alertAnimation = await alert.evaluate(node => getComputedStyle(node).animationName)
  await page.goto(service.url + '/goals/' + goalId)
  const badge = page.getByRole('region', { name: '关联任务' }).getByText('待办', { exact: true })
  await badge.waitFor()
  const reuiBadge: Record<string, unknown> = {}
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    reuiBadge[colorScheme] = await badge.evaluate(node => {
      const style = getComputedStyle(node)
      return { color: style.color, background: style.backgroundColor, border: style.borderColor }
    })
  }
  const browserVersion = browser.version()
  expect(json({ browserVersion, freshHome, freshLayout, currentHome, shellLinks, panels, routeSamples, theme, reuiBadge, alertAnimation }))
    .toMatchSnapshot('entry-layout-theme.json')
})

test('记录作息取消手势、后台刷新保留表单、焦点和成功提示到期跳转', async ({ page, service }) => {
  const { data, createGoal, createTask } = await goalTestSession(page, service)
  const { items } = await data('GET', '/activity-tags')
  const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '10:00', activityTagId: work.activityTagId, fixedOccupied: false },
    { startTime: '10:00', endTime: '11:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] })

  const gestures: Record<string, unknown> = {}
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion, colorScheme: 'light' })
    await page.goto(service.url + '/schedule')
    const monday = page.getByRole('group', { name: '星期一', exact: true })
    const first = monday.getByRole('button', { name: /^星期一 09:00 –/ })
    const second = monday.getByRole('button', { name: /^星期一 10:00 –/ })
    await first.scrollIntoViewIfNeeded()
    const from = (await first.boundingBox())!
    const to = (await second.boundingBox())!
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
    const selected = () => monday.locator('[data-selected="true"]').count()
    const during = await selected()
    await second.dispatchEvent('pointercancel', { bubbles: true, pointerId: 1, pointerType: 'mouse' })
    await page.mouse.move(to.x, to.y, { steps: 2 })
    await page.mouse.up()
    const editor = page.getByRole('dialog', { name: '编辑作息格子' })
    const afterCancel = { selected: await selected(), editor: await editor.isVisible(),
      override: await page.getByRole('button', { name: '星期一已单独设置' }).count() }
    const base = page.getByRole('group', { name: '基础模板', exact: true })
    await base.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
    const input = editor.getByRole('textbox', { name: '开始时间' })
    await input.fill('09:30')
    await input.click({ position: { x: 34, y: 15 } })
    const wheel = page.getByRole('dialog', { name: '开始时间滚轮' })
    const minutes = wheel.getByRole('listbox', { name: '分钟', exact: true })
    await minutes.waitFor()
    const option = minutes.getByRole('option', { name: '30', exact: true })
    const transform = () => option.evaluate(node => getComputedStyle(node).transform)
    const nearby = () => minutes.getByRole('option', { name: '31', exact: true }).evaluate(node => getComputedStyle(node).transform)
    const before = await input.inputValue()
    const beforeTransform = await transform()
    const nearbyTransform = await nearby()
    await minutes.evaluate(node => node.addEventListener('pointerdown', event => {
      node.setAttribute('data-observed-pointer', String((event as PointerEvent).pointerId))
    }, { once: true }))
    const box = (await minutes.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 56, { steps: 8 })
    const movedWithPointer = await transform() !== beforeTransform
    const pointerId = Number(await minutes.getAttribute('data-observed-pointer'))
    await minutes.dispatchEvent('pointercancel', { bubbles: true, pointerId, pointerType: 'mouse' })
    await page.mouse.up()
    const returnedToCenter = await option.evaluate(async node => {
      const deadline = performance.now() + 1500
      while (performance.now() < deadline) {
        const style = getComputedStyle(node).transform
        if (style === 'none' || Math.abs(new DOMMatrix(style).m42) < 0.2) return true
        await new Promise(requestAnimationFrame)
      }
      return false
    })
    const cancelled = await input.inputValue()
    await minutes.press('ArrowDown')
    const next = await input.inputValue()
    await input.press('Enter')
    const close = { wheel: await wheel.isVisible(), focus: await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) }
    gestures[reducedMotion] = { during, afterCancel, editorReopens: await editor.isVisible(), before, movedWithPointer, cancelled, returnedToCenter,
      next, close, nearbyRotates: nearbyTransform.startsWith('matrix3d(') }
    await page.reload()
  }

  const goalId = (await createGoal({ name: '刷新盘点目标', description: '初始说明' })).goal.goal.goalId
  await page.goto(service.url + '/goals/' + goalId)
  await page.getByRole('button', { name: '目标属性', exact: true }).click()
  const trigger = page.getByRole('button', { name: '编辑目标属性' })
  await trigger.click()
  const goalEdit = page.getByRole('dialog', { name: '编辑目标属性' })
  const name = goalEdit.getByLabel('名称', { exact: true })
  const description = goalEdit.getByLabel('说明', { exact: true })
  await name.fill('保留我的名称')
  await description.fill('保留我的说明')
  await page.waitForTimeout(5200) // useQuery 在 5 秒后将详情标为过期。
  const backgroundRefresh = (async () => {
    const response = page.waitForResponse(candidate =>
      candidate.url().endsWith('/api/goals/' + goalId) && candidate.request().method() === 'GET')
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
    return (await response).status()
  })()
  const refreshStatus = await backgroundRefresh
  const retained = { name: await name.inputValue(), description: await description.inputValue(),
    descriptionFocused: await description.evaluate(node => node === document.activeElement) }
  await page.keyboard.press('Escape')
  const discard = page.getByRole('alertdialog', { name: '放弃未保存的修改？' })
  await discard.getByRole('button', { name: '继续编辑' }).click()
  await page.keyboard.press('Escape')
  await discard.getByRole('button', { name: '放弃修改' }).click()
  await goalEdit.waitFor({ state: 'hidden' })
  const focusAfterDiscard = await trigger.evaluate(async node => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return { originalTrigger: node === document.activeElement, activeTag: document.activeElement?.tagName }
  })

  await createTask({ name: '覆盖盘点删除样本' })
  await page.goto(service.url + '/tasks?q=覆盖盘点')
  await page.getByRole('link', { name: /^覆盖盘点删除样本 / }).click()
  await page.getByRole('button', { name: '更多操作' }).click()
  await page.getByRole('button', { name: '永久删除' }).click()
  const deletion = page.getByRole('dialog', { name: '永久删除任务「覆盖盘点删除样本」？' })
  await deletion.getByRole('button', { name: '永久删除' }).click()
  const toast = page.getByRole('status').filter({ hasText: '已永久删除「覆盖盘点删除样本」' })
  await toast.waitFor()
  const shown = { path: urlPath(page), closeButton: await toast.getByRole('button').count(), visible: await toast.isVisible() }
  await page.waitForURL(url => url.pathname === '/tasks')
  await heading(page, '任务').waitFor()
  const after = { path: urlPath(page), focus: await page.evaluate(() => document.activeElement?.tagName), query: new URL(page.url()).searchParams.get('q'), toastVisible: await toast.isVisible() }
  expect(json({ gestures, inputAfterRefresh: { status: refreshStatus, retained, focusAfterDiscard }, deletion: { shown, after } }))
    .toMatchSnapshot('interrupt-refresh-focus.json')
})

test('记录两个编辑器在连接恢复和同字段后台更新时保留或丢失的内容', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const { items } = await data('GET', '/activity-tags')
  const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '10:00', activityTagId: work.activityTagId, fixedOccupied: false },
    { startTime: '10:00', endTime: '11:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] })
  await page.goto(service.url + '/schedule')
  const base = page.getByRole('group', { name: '基础模板', exact: true })
  const editor = page.getByRole('dialog', { name: '编辑作息格子' })
  await base.getByRole('button', { name: /^基础模板 10:00 –/ }).click()
  await editor.getByRole('checkbox', { name: '固定占用' }).check()
  await editor.getByRole('button', { name: '完成', exact: true }).click()
  const cell = base.getByRole('button', { name: /^基础模板 09:00 –/ })
  const save = page.getByRole('region', { name: '保存作息' })
  const dirty = () => save.getByText(/\d+ 处未保存/).innerText()
  await cell.click()
  const start = editor.getByRole('textbox', { name: '开始时间' })
  await start.fill('09:20')
  const before = { start: await start.inputValue(), dirty: await dirty() }
  await service.stopProcess()
  await page.getByText('连接已断开，页面暂为只读。').waitFor({ timeout: 22000 })
  await editor.waitFor({ state: 'hidden' })
  const offline = { matrix: await base.isVisible(), editor: await editor.isVisible(), cellDisabled: await cell.isDisabled() }
  await service.restartInitialized()
  await page.getByText('连接已恢复，已重新读取。').waitFor({ timeout: 22000 })
  await cell.click()
  const restored = { start: await start.inputValue(), dirty: await dirty() }
  await page.getByRole('button', { name: '关闭格子编辑' }).click()
  await save.getByRole('button', { name: '放弃', exact: true }).click()

  const date = '2026-11-19'
  const activity = await data('POST', '/days/' + date + '/unplanned-activities', {
    name: '备注样本', activityTagId: work.activityTagId,
  })
  const path = '/unplanned-activities/' + activity.unplannedActivityId
  const initial = await data('PATCH', path, { baseVersion: activity.version, note: '原备注' })
  await page.goto(service.url + '/day/' + date)
  await page.getByRole('button', { name: '备注样本', exact: true }).click()
  const note = page.getByRole('textbox', { name: '备注', exact: true })
  await note.fill('浏览器正在编辑的备注')
  const draft = { text: await note.inputValue(), focused: await note.evaluate(node => node === document.activeElement) }
  const refresh = page.waitForResponse(response => response.url().endsWith('/api/days/' + date)
    && response.request().method() === 'GET')
  await data('PATCH', path, { baseVersion: initial.version, note: '另一个窗口已保存的备注' })
  await refresh
  await page.waitForFunction(() =>
    document.querySelector<HTMLTextAreaElement>('textarea[aria-label="备注"]')?.value === '另一个窗口已保存的备注')
  const readBack = { text: await note.inputValue(), focused: await note.evaluate(node => node === document.activeElement),
    saveVisible: await page.getByRole('button', { name: '保存备注' }).isVisible() }
  expect(json({ schedule: { before, offline, restored }, note: { draft, readBack } }))
    .toMatchSnapshot('draft-preservation.json')
})
