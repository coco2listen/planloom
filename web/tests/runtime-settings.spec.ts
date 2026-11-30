import { createHash } from 'node:crypto'
import { chmod, mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { expect, type Page, type Route } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

test('从当前服务和 macOS 配置读取独立的运行状态与启动方式', async ({ request, service }) => {
  const response = await request.get(service.url + '/api/settings/runtime', {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  })
  const { data } = await response.json()
  expect(JSON.stringify({
    status: response.status(),
    processKind: data?.processKind,
    sameProcess: data?.pid === service.pid,
    launchMode: data?.launchMode,
    launchModeIssue: data?.launchModeIssue,
    lastExit: data?.lastExit,
  }, null, 2) + '\n').toMatchSnapshot('runtime-settings-before-setup.json')
})

test('用键盘切换启动方式并等待实际配置写入', async ({ page, service }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const plist = await launchAgentPath(service.home)
  await openRuntime(page, service.url)
  const panel = runtimePanel(page)
  const manual = panel.getByRole('radio', { name: '手动启动', exact: true })
  const login = panel.getByRole('radio', { name: '登录后自动启动', exact: true })
  const requestBodies = []
  let release = () => {}
  const responseGate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/settings/runtime/launch-mode', async route => {
    requestBodies.push(route.request().postDataJSON())
    const response = await forwardRuntime(route)
    await responseGate
    await route.fulfill({ response })
  })
  let pending
  try {
    await manual.focus()
    await page.keyboard.press('ArrowRight')
    await login.and(page.locator(':focus')).waitFor()
    const keyboardTarget = await panel.locator(':focus').textContent()
    await page.keyboard.press('Space')
    await panel.getByRole('status', { name: '正在切换为登录后自动启动' }).waitFor()
    const animation = () => login.locator('svg').evaluate(icon => getComputedStyle(icon).animationName)
    const moving = await animation()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    pending = { keyboardTarget, manualSelected: await manual.getAttribute('aria-checked'),
      loginSelected: await login.getAttribute('aria-checked'), manualDisabled: await manual.isDisabled(),
      loginDisabled: await login.isDisabled(), dialogs: await page.getByRole('alertdialog').count(),
      animation: [moving, await animation()] }
  } finally {
    release()
  }
  await login.and(page.locator('[aria-checked=true]')).waitFor()
  await login.press('Enter')
  const realMode = await readLaunchMode(page)
  const configuration = await readFile(plist, 'utf8')
  const layouts = []
  const modes = panel.getByRole('radiogroup', { name: '启动方式' })
  for (const width of [320, 390, 700, 701, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    layouts.push({ width, ...await modes.evaluate(group => {
      const selected = group.querySelector('[aria-checked="true"]')
      return {
        overflow: group.scrollWidth - group.clientWidth,
        rightGap: Math.round(group.closest('dd')!.getBoundingClientRect().right - group.getBoundingClientRect().right),
        outerRadius: getComputedStyle(group).borderRadius,
        selectedRadius: selected && getComputedStyle(selected).borderRadius,
        selectedFill: selected && getComputedStyle(selected).backgroundColor,
      }
    }) })
  }
  expect(JSON.stringify({ pending, requestBodies, realMode, loginFocused: await login.evaluate(
    element => document.activeElement === element),
  runAtLoad: /<key>RunAtLoad<\/key>\s*<true\s*\/>/.test(configuration),
  processStillRunning: (await service.health()).pid === service.pid, layouts }, null, 2) + '\n')
    .toMatchSnapshot('runtime-settings-success.json')
})

test('响应丢失后仅重新读回，失败和 UNKNOWN 都保留待核实状态', async ({ page, service }) => {
  await launchAgentPath(service.home)
  await openRuntime(page, service.url)
  const panel = runtimePanel(page)
  const manual = panel.getByRole('radio', { name: '手动启动', exact: true, includeHidden: true })
  const login = panel.getByRole('radio', { name: '登录后自动启动', exact: true, includeHidden: true })
  await manual.and(page.locator('[aria-checked=true]')).waitFor()
  let writes = 0
  await page.route('**/api/settings/runtime/launch-mode', async route => {
    writes++
    await forwardRuntime(route)
    await route.abort()
  })
  let reads = 0
  await page.route('**/api/settings/runtime', async route => {
    reads++
    if (reads === 1) {
      await route.fulfill({ status: 500, contentType: 'application/problem+json', json: {
        type: 'urn:planloom:problem:internal-error', status: 500, title: '内部错误', code: 'INTERNAL_ERROR', detail: '测试读回失败',
      } })
    } else if (reads === 2) {
      const response = await forwardRuntime(route)
      const result = await response.json()
      result.data.launchMode = 'UNKNOWN'
      result.data.launchModeIssue = null
      await route.fulfill({ response, json: result })
    } else {
      await route.continue()
    }
  })
  await login.click()
  const pill = panel.getByRole('button', { name: '待核实', exact: true, includeHidden: true })
  await pill.click()
  const dialog = page.getByRole('alertdialog', { name: '启动方式切换结果待核实' })
  const recheck = dialog.getByRole('button', { name: '重新检查' })
  const warning = await dialog.ariaSnapshot()
  const attempts = []
  for (const status of [500, 200]) {
    const response = page.waitForResponse(response =>
      response.url().endsWith('/api/settings/runtime') && response.status() === status)
    await recheck.click()
    await response
    await recheck.and(page.locator(':enabled')).waitFor()
    attempts.push({
      httpStatus: status, pending: await pill.isVisible(),
      manual: { selected: await manual.getAttribute('aria-checked'), disabled: await manual.isDisabled() },
      login: { selected: await login.getAttribute('aria-checked'), disabled: await login.isDisabled() },
    })
  }
  await dialog.getByRole('button', { name: '关闭' }).click()
  await panel.getByRole('button', { name: '刷新', exact: true }).click()
  await login.and(page.locator('[aria-checked=true]')).waitFor()
  expect(JSON.stringify({ warning, attempts, reads, writes, pendingAfterReadback: await pill.count(),
    loginEnabled: await login.isEnabled(), realMode: await readLaunchMode(page) }, null, 2) + '\n')
    .toMatchSnapshot('runtime-settings-uncertain.json')
})

test('本地服务分别显示加载、读取失败和重试恢复', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  let rejectRead = () => {}
  const failure = new Promise<void>(resolve => { rejectRead = resolve })
  await page.route('**/api/settings/runtime', async route => {
    await failure
    await route.fulfill({ status: 500, contentType: 'application/problem+json', json: {
      type: 'urn:planloom:problem:internal-error', status: 500, title: '内部错误', code: 'INTERNAL_ERROR', detail: '测试读取失败',
    } })
  }, { times: 1 })
  await page.goto(service.url + '/settings?category=local-service')
  const panel = runtimePanel(page)
  const manual = panel.getByRole('radio', { name: '手动启动', exact: true })
  const captures = []
  try {
    await panel.getByLabel('正在读取运行配置', { exact: true }).waitFor()
    await capture('本地服务加载中')
    rejectRead()
    await panel.getByRole('alert').filter({ hasText: '无法读取运行配置。' }).waitFor()
    await capture('本地服务读取失败')
    await panel.getByRole('button', { name: '重试', exact: true }).click()
    await manual.and(page.locator('[aria-checked=true]')).waitFor()
    await capture('本地服务')
  } finally {
    rejectRead()
  }
  expect(JSON.stringify(captures, null, 2) + '\n').toMatchSnapshot('runtime-settings-sections.json')

  async function capture(board: string) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      captures.push({
        board, width: viewport.width, manualOptions: await manual.count(),
        aria: (await panel.ariaSnapshot()).replaceAll(String(service.pid), '<PID>'),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      });
    }
  }
})

test('权限失败直接显示配置路径，实际方式读回后才能重试', async ({ page, service }) => {
  const plist = await launchAgentPath(service.home)
  const agents = join(service.home, 'LaunchAgents')
  await openRuntime(page, service.url)
  const panel = runtimePanel(page)
  const manual = panel.getByRole('radio', { name: '手动启动', exact: true, includeHidden: true })
  const login = panel.getByRole('radio', { name: '登录后自动启动', exact: true, includeHidden: true })
  await manual.and(page.locator('[aria-checked=true]')).waitFor()
  const writes = []
  page.on('request', request => {
    if (request.url().endsWith('/api/settings/runtime/launch-mode')) writes.push(request.postDataJSON())
  })
  let release = () => {}
  const readGate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/settings/runtime', async route => {
    await readGate
    await route.continue()
  }, { times: 1 })
  await chmod(agents, 0o500)
  const dialog = page.getByRole('alertdialog', { name: '没有写入权限' })
  const retry = dialog.getByRole('button', { name: '重试' })
  let failure
  try {
    await login.click()
    await dialog.waitFor()
    failure = {
      title: await dialog.getByRole('heading').textContent(),
      correctPath: (await dialog.getByRole('listitem').textContent()) === '~/' + relative(service.userHome, plist),
      manualSelected: await manual.getAttribute('aria-checked'),
      loginDisabled: await login.isDisabled(),
      retryDisabled: await retry.isDisabled(),
    }
  } finally {
    await chmod(agents, 0o700)
    release()
  }
  await retry.click()
  await login.and(page.locator('[aria-checked=true]')).waitFor()
  expect(JSON.stringify({ failure, writes, realMode: await readLaunchMode(page),
    processStillRunning: (await service.health()).pid === service.pid }, null, 2) + '\n')
    .toMatchSnapshot('runtime-settings-switch.json')
})

test('冲突直接显示实际启动方式，确认后才恢复损坏的配置', async ({ page, service }) => {
  const plist = await launchAgentPath(service.home)
  await openRuntime(page, service.url)
  const panel = runtimePanel(page)
  const manual = panel.getByRole('radio', { name: '手动启动', exact: true, includeHidden: true })
  const login = panel.getByRole('radio', { name: '登录后自动启动', exact: true, includeHidden: true })
  await manual.and(page.locator('[aria-checked=true]')).waitFor()
  await writeFile(plist, 'invalid plist')
  const writes = []
  page.on('request', request => {
    if (request.url().endsWith('/api/settings/runtime/launch-mode')) writes.push(request.postDataJSON())
  })
  const conflictResponse = page.waitForResponse(response =>
    response.url().endsWith('/api/settings/runtime/launch-mode') && response.status() === 409)
  await login.click()
  const conflict = page.getByRole('alertdialog', { name: '启动方式已在别处更改' })
  await conflict.waitFor()
  const reported = await (await conflictResponse).json()
  const conflictResult = {
    dialog: await conflict.ariaSnapshot(), realMode: reported.actualLaunchMode,
    selected: [await manual.getAttribute('aria-checked'), await login.getAttribute('aria-checked')],
  }
  await conflict.getByRole('button', { name: '关闭' }).click()
  await panel.getByRole('button', { name: '无法识别', exact: true }).click()
  const warning = page.getByRole('alertdialog', { name: '启动配置无法识别' })
  const issue = {
    title: await warning.getByRole('heading').textContent(),
    correctPath: (await warning.getByRole('listitem').textContent()) === '~/' + relative(service.userHome, plist),
    actions: await warning.getByRole('button').allTextContents(),
  }
  await warning.getByRole('button', { name: '关闭' }).click()
  const recovery = page.getByRole('dialog', { name: '重写系统启动配置？' })
  await manual.click()
  const confirmation = await recovery.ariaSnapshot()
  await recovery.getByRole('button', { name: '取消' }).click()
  await manual.and(page.locator(':focus')).waitFor()
  const afterCancel = { unchangedPlist: await readFile(plist, 'utf8'), manualFocused: await manual.evaluate(
    element => document.activeElement === element), writes: writes.length }
  await manual.press('Enter')
  await recovery.getByRole('button', { name: '确认恢复' }).click()
  await manual.and(page.locator('[aria-checked=true]')).waitFor()
  expect(JSON.stringify({ conflictResult, issue, confirmation, afterCancel, writes, realMode: await readLaunchMode(page),
    processStillRunning: (await service.health()).pid === service.pid }, null, 2) + '\n')
    .toMatchSnapshot('runtime-settings-recovery.json')
})

test('UNKNOWN 禁用两个选项，刷新只读取现有启动方式', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  await page.route('**/api/settings/runtime', async route => {
    const response = await forwardRuntime(route)
    const result = await response.json()
    result.data.launchMode = 'UNKNOWN'
    result.data.launchModeIssue = null
    await route.fulfill({ response, json: result })
  }, { times: 1 })
  let writes = 0
  page.on('request', request => {
    if (request.url().endsWith('/api/settings/runtime/launch-mode')) writes++
  })
  await page.goto(service.url + '/settings?category=local-service')
  const panel = runtimePanel(page)
  const pill = panel.getByRole('button', { name: '无法确认', exact: true })
  await pill.waitFor()
  const before = await panel.getByRole('radiogroup', { name: '启动方式' }).ariaSnapshot()
  await pill.click()
  const dialog = page.getByRole('alertdialog', { name: '无法确认启动方式' })
  const warning = await dialog.ariaSnapshot()
  await dialog.getByRole('button', { name: '刷新' }).click()
  await dialog.waitFor({ state: 'hidden' })
  const recovered = panel.getByRole('radio', { name: '手动启动', exact: true }).and(page.locator('[aria-checked=true]'))
  await recovered.waitFor()
  const refresh = panel.getByRole('button', { name: '刷新', exact: true })
  await refresh.and(page.locator(':focus')).waitFor()
  expect(JSON.stringify({ before, warning, manualEnabled: await recovered.isEnabled(),
    focusAfterRefresh: await panel.locator(':focus').textContent(), writes }, null, 2) + '\n')
    .toMatchSnapshot('runtime-settings-unknown.json')
})

test('写入失败、launchctl 失败和超时各自显示原因与实际方式', async ({ page, service }) => {
  await openRuntime(page, service.url)
  const panel = runtimePanel(page)
  const manual = panel.getByRole('radio', { name: '手动启动', exact: true, includeHidden: true })
  const login = panel.getByRole('radio', { name: '登录后自动启动', exact: true, includeHidden: true })
  const refresh = panel.getByRole('button', { name: '刷新', exact: true })
  await manual.and(page.locator('[aria-checked=true]')).waitFor()
  const configFile = { path: join(service.home, 'test.plist'), displayPath: '~/app/test.plist' }
  const cases = [
    { reason: 'WRITE_FAILED', actualMode: 'LOGIN' },
    { reason: 'LAUNCHCTL_FAILED', actualMode: 'MANUAL' },
    { reason: 'TIMEOUT', actualMode: 'UNKNOWN' },
  ] as const
  const observations = []
  let writes = 0
  for (const { reason, actualMode } of cases) {
    await page.route('**/api/settings/runtime/launch-mode', route => {
      writes++
      return route.fulfill({ status: 500, contentType: 'application/problem+json', json: {
        type: 'urn:planloom:problem:launch-mode-update-failed', status: 500, title: '启动方式更新失败',
        code: 'LAUNCH_MODE_UPDATE_FAILED', launchModeFailure: { reason, actualMode, ...(actualMode !== 'UNKNOWN' ? { path: configFile } : {}) },
      } })
    })
    const stopReadBack = (route: Route) => route.abort()
    await page.route('**/api/settings/runtime', stopReadBack)
    await login.click()
    const dialog = page.getByRole('alertdialog')
    const retry = dialog.getByRole('button', { name: '重试' })
    await retry.and(page.locator(':enabled')).waitFor()
    observations.push({
      reason, dialog: await dialog.ariaSnapshot(), manualSelected: await manual.getAttribute('aria-checked'),
      loginSelected: await login.getAttribute('aria-checked'),
    })
    if (actualMode === 'UNKNOWN') {
      const readFailed = page.waitForEvent('requestfailed', { predicate: request =>
        request.url().endsWith('/api/settings/runtime') })
      await retry.click()
      await readFailed
    }
    await dialog.getByRole('button', { name: '关闭' }).click()
    await page.unroute('**/api/settings/runtime', stopReadBack)
    await page.unroute('**/api/settings/runtime/launch-mode')
    await refresh.click()
    await manual.and(page.locator('[aria-checked=true]')).and(page.locator(':enabled')).waitFor()
  }
  expect(JSON.stringify({ observations, writes }, null, 2) + '\n')
    .toMatchSnapshot('runtime-settings-failure-reasons.json')
})

test('用键盘打开和关闭服务诊断，复制日志目录的绝对路径', async ({ page, service }) => {
  await openRuntime(page, service.url)
  const panel = runtimePanel(page)
  const trigger = panel.getByRole('button', { name: '服务诊断', exact: true })
  const details = page.getByRole('dialog', { name: '服务诊断', exact: true })
  const log = (await service.readWorkspace()).logDirectory
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: service.url })
  const entry = await trigger.ariaSnapshot()
  await trigger.press('Enter')
  const copy = details.getByRole('button', { name: '复制日志目录' })
  await copy.waitFor()
  const expanded = (await details.ariaSnapshot())
    .replaceAll(/\d{1,2}月\d{1,2}日\s+\d{2}:\d{2}/g, '<时间>')
    .replaceAll(service.url, '<服务地址>')
  await copy.press('Enter')
  await details.getByText('已复制', { exact: true }).waitFor()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  const sizes = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    sizes.push({
      width: viewport.width,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    })
  }
  await page.keyboard.press('Escape')
  await details.waitFor({ state: 'hidden' })
  await trigger.and(page.locator(':focus')).waitFor()
  expect(JSON.stringify({ entry, expanded, copiedAbsolutePath: clipboard === log.path, sizes,
    dialogAfterClose: await details.count(), restoredFocus: await trigger.evaluate(
      element => element === document.activeElement) }, null, 2) + '\n')
    .toMatchSnapshot('runtime-settings-details.json')
})

function runtimePanel(page: Page) {
  return page.getByRole('region', { name: '本地服务', exact: true, includeHidden: true })
}

async function openRuntime(page: Page, url: string) {
  await prepareWorkspace(page, url, 'Asia/Shanghai', '04:00')
  await page.goto(url + '/settings?category=local-service')
}

async function launchAgentPath(home: string) {
  const label = 'com.planloom.test.' + createHash('sha256').update(home).digest('hex').slice(0, 16)
  const agents = join(home, 'LaunchAgents')
  const actualJar = process.env.PLANLOOM_TEST_JAR
  if (!actualJar) throw new Error('缺少打包服务的路径')
  await symlink(resolve(actualJar), join(home, 'server.jar'))
  await mkdir(agents)
  return join(agents, label + '.plist')
}

async function readLaunchMode(page: Page) {
  const response = await page.request.get(new URL('/api/settings/runtime', page.url()).href, {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  })
  return (await response.json()).data.launchMode
}

function forwardRuntime(route: Route) {
  return route.fetch({ headers: { ...route.request().headers(), 'Sec-Fetch-Site': 'same-origin' } })
}
