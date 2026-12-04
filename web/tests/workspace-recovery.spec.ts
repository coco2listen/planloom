import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { prepareWorkspace, test } from './isolated-server'

test('阶段中的成果证明保持草稿、选区与原面板直到同一规划空间重新连接', async ({ page, service }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { createGoal, data, mcp } = await goalTestSession(page, service)
  const { goal } = await createGoal({ name: '成果证明重启核验', phases: [
    { clientRef: 'practice', name: '项目实践', exitConditions: [{ content: '提交项目文档' }] },
  ] })
  const path = '/goals/' + goal.goal.goalId
  const proposal = await data('POST', path + '/phase-switches', {
    baseVersion: goal.goal.version, completePhaseIds: [], startPhaseIds: [goal.phases[0].phaseId],
  }, mcp)
  await data('POST', '/pending-changes/' + proposal.pendingChangeId + '/confirm')
  await page.goto(service.url + path)
  const connection = page.locator('.connection')
  const phase = page.getByRole('button', { name: /^项目实践，/ })
  const form = page.getByRole('dialog', { name: '记录成果证明', exact: true })
  async function openEvidence() {
    await phase.click()
    await page.getByRole('dialog', { name: '项目实践', exact: true }).getByRole('button', { name: '记录成果证明' }).click()
  }
  const writes: string[] = []
  let observingAdmission = false
  let readsDuringAdmission = 0
  page.on('request', request => {
    if (request.method() === 'PUT' && /\/api\/outcome-conditions\/\d+\/evidence$/.test(request.url())) writes.push(request.method())
    if (observingAdmission && request.method() === 'GET' && new URL(request.url()).pathname === '/api' + path) readsDuringAdmission++
  })
  await openEvidence()
  const notes = form.getByLabel('说明', { exact: true })
  const attachment = form.getByLabel('链接', { exact: true })
  await notes.fill('保留阶段证明草稿')
  await form.getByRole('button', { name: '添加佐证' }).click()
  await attachment.fill('https://example.test/proof')
  await notes.press('End')
  await notes.press('Shift+ArrowLeft')
  await notes.press('Shift+ArrowLeft')
  const snapshotDraft = async () => ({
    notes: await notes.inputValue(), link: await attachment.count() ? await attachment.inputValue() : null,
    focus: await notes.evaluate((node: HTMLTextAreaElement) => ({ active: node === document.activeElement,
      selection: [node.selectionStart, node.selectionEnd] })),
  })
  const original = await form.elementHandle()
  const first = await snapshotDraft()
  const pid = (await service.health()).pid
  const workspace = (await service.readWorkspace()).database.path
  await page.context().setOffline(true)
  await connection.filter({ hasText: '服务不可用' }).waitFor({ timeout: 24000 })
  const offline = { draft: await snapshotDraft(), blocked: await form.getByRole('button', { name: '保存证明' }).isDisabled() }
  await page.context().setOffline(false)
  await connection.filter({ hasText: '已连接' }).waitFor({ timeout: 24000 })
  const firstReturn = { sameProcess: (await service.health()).pid === pid, draft: await snapshotDraft() }

  const degraded = await service.withoutDatabase(async () => {
    await connection.getByText('服务异常', { exact: true }).waitFor({ timeout: 15000 })
    const inPlace = await original.evaluate(node => node.isConnected)
    return { inPlace, samePath: new URL(page.url()).pathname === path,
      draft: inPlace ? await snapshotDraft() : null,
      blocked: inPlace && await form.getByRole('button', { name: '保存证明' }).isDisabled() }
  })
  if (new URL(page.url()).pathname !== path) {
    await page.goto(service.url + path)
    await openEvidence()
    await notes.fill(first.notes)
    await form.getByRole('button', { name: '添加佐证' }).click()
    await attachment.fill(first.link!)
    await notes.press('End')
    await notes.press('Shift+ArrowLeft')
    await notes.press('Shift+ArrowLeft')
  }
  await connection.getByText('已连接', { exact: true }).waitFor({ timeout: 24000 })
  const beforeRestart = await form.elementHandle()
  await service.stopProcess()
  await connection.filter({ hasText: '服务不可用' }).waitFor({ timeout: 24000 })
  const arrival = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  await page.route(service.url + '/api/settings/planning-space', async route => {
    if (route.request().headers()['x-planloom-service-pid'] === String(pid)) return route.fallback()
    observingAdmission = true
    arrival.resolve()
    await release.promise
    await route.continue()
  }, { times: 1 })
  await service.restartInitialized()
  await arrival.promise
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const duringAdmission = {
    samePath: new URL(page.url()).pathname === path,
    readingScreen: await page.getByText('正在读取规划空间…', { exact: true }).isVisible(),
    originalMounted: await beforeRestart.evaluate(node => node.isConnected),
    blocked: await form.isVisible() && await form.getByRole('button', { name: '保存证明' }).isDisabled(),
    announced: await form.getByText('连接并核对规划空间后可继续保存。', { exact: true }).isVisible(),
    businessReads: readsDuringAdmission,
  }
  observingAdmission = false
  const updated = page.waitForResponse(response => response.ok() && new URL(response.url()).pathname === '/api' + path)
  release.resolve()
  await connection.getByText('已连接', { exact: true }).waitFor({ timeout: 24000 })
  await updated
  await page.locator('h1').filter({ hasText: '成果证明重启核验' }).waitFor()
  const openAfterRestart = await form.isVisible()
  if (!openAfterRestart) await openEvidence()
  const afterRestart = { openAfterRestart, draft: await snapshotDraft(),
    canSave: await form.getByRole('button', { name: '保存证明' }).isEnabled(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }
  expect(JSON.stringify({ first, offline, firstReturn, degraded, duringAdmission,
    changedProcess: (await service.health()).pid !== pid, sameWorkspace: (await service.readWorkspace()).database.path === workspace,
    afterRestart, writes }, null, 2) + '\n').toMatchSnapshot('workspace-evidence-recovery.json')
})
test('浏览器尚未读到新 PID 时，旧任务草稿不能写入新规划空间', async ({ page, browser, request, service }) => {
  const { createGoal } = await goalTestSession(page, service)
  await createGoal({ name: '原规划空间的目标' })
  const oldSpace = (await service.readWorkspace()).database.path
  await page.goto(service.url + '/tasks')
  const connection = page.locator('.connection')
  await connection.getByText('已连接', { exact: true }).waitFor()
  await page.getByRole('button', { name: '新建任务' }).click()
  const dialog = page.getByRole('dialog', { name: '新建任务' })
  const draft = '原规划空间的未提交任务'
  await dialog.getByRole('textbox', { name: '名称（必填）' }).fill(draft)
  await dialog.getByRole('checkbox', { name: '原规划空间的目标', exact: true }).check()
  const planningSpaceUrl = service.url + '/api/settings/planning-space'
  const rootTaskUrl = service.url + '/api/tasks/root'
  const writes: string[] = []
  const release = Promise.withResolvers<void>()
  await page.route(service.url + '/api/**', async route => {
    const intercepted = route.request()
    const method = intercepted.method()
    if (method === 'POST' && intercepted.url() === rootTaskUrl) writes.push(method)
    if (!['GET', 'HEAD'].includes(method)) return route.fallback()
    if (intercepted.url() !== planningSpaceUrl) await release.promise
    await route.continue().catch(() => {})
  })
  try {
    await service.restartUninitialized()
    const second = await browser.newPage()
    try {
      await prepareWorkspace(second, service.url)
    } finally {
      await second.close()
    }
    const list = async () => {
      const response = await request.get(service.url + '/api/tasks', { headers: { 'Sec-Fetch-Site': 'same-origin' } })
      if (!response.ok()) throw new Error('新规划空间任务读取失败，HTTP ' + response.status())
      return (await response.json()).data.items.map((item: { name: string }) => item.name)
    }
    const newSpace = (await service.readWorkspace()).database.path
    const before = { sameOrigin: new URL(page.url()).origin === service.url,
      newPid: (await service.health()).pid !== service.pid, differentDatabase: newSpace !== oldSpace,
      presentedConnection: await connection.innerText(), tasks: await list() }
    const preflight = page.waitForResponse(response => response.url() === planningSpaceUrl
      && response.request().method() === 'GET', { timeout: 8000 })
    await dialog.getByRole('button', { name: '新建', exact: true }).press('Enter')
    const response = await preflight
    const error = await dialog.getByRole('alert').textContent()
    const retainedUntilAdmission = await dialog.getByRole('textbox', { name: '名称（必填）' }).inputValue()
    release.resolve()
    await dialog.waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: '新建任务' }).click()
    const newDraft = await dialog.getByRole('textbox', { name: '名称（必填）' }).inputValue()
    expect(JSON.stringify({ before,
      preflight: { status: response.status(), readNewDatabase: (await response.json()).data.database.path === newSpace },
      error, retainedUntilAdmission, newDraft, writes, tasks: await list() }, null, 2) + '\n')
      .toMatchSnapshot('new-workspace-stale-health.json')
  } finally {
    release.resolve()
  }
})

test('旧页面在核实新规划空间前不会显示新库任务', async ({ page, browser, service }) => {
  await prepareWorkspace(page, service.url)
  await page.goto(service.url + '/tasks')
  await page.getByRole('button', { name: '新建任务', exact: true }).waitFor()
  const release = Promise.withResolvers<void>()
  const taskReads = Promise.withResolvers<void>()
  await page.route(service.url + '/api/**', async route => {
    if (route.request().method() !== 'GET') return route.fallback()
    const path = new URL(route.request().url()).pathname
    await (path === '/api/tasks' ? taskReads.promise : release.promise)
    await route.continue().catch(() => {})
  })
  try {
    await service.restartUninitialized()
    const next = await browser.newPage()
    const taskName = '新规划空间的独立任务'
    try {
      const { createTask } = await goalTestSession(next, service)
      await createTask({ name: taskName })
    } finally {
      await next.close()
    }
    const result = page.waitForResponse(response => new URL(response.url()).pathname === '/api/tasks' &&
      response.request().method() === 'GET', { timeout: 20000 })
    taskReads.resolve()
    const response = await result
    const newTask = page.getByText(taskName, { exact: true })
    if (response.ok()) await newTask.first().waitFor()
    const staleView = {
      status: response.status(),
      code: (await response.json()).code,
      matchedOriginalPid: response.request().headers()['x-planloom-service-pid'] === String(service.pid),
      disclosed: await newTask.count() > 0,
    }
    release.resolve()
    await newTask.first().waitFor()
    expect(JSON.stringify({ staleView, newSpaceAdmitted: await newTask.first().isVisible() }, null, 2) + '\n')
      .toMatchSnapshot('new-workspace-stale-business-read.json')
  } finally {
    taskReads.resolve()
    release.resolve()
  }
})

test('旧设置页在尚未读到新 PID 时不能为新规划空间安排搬迁', async ({ page, browser, service }) => {
  await prepareWorkspace(page, service.url)
  await page.goto(service.url + '/settings?category=data')
  const firstSpace = await service.readWorkspace()
  const target = await mkdtemp(join(service.userHome, 'relocate-target-'))
  const data = page.getByRole('region', { name: '数据存储', exact: true })
  await data.getByRole('button', { name: '更换位置', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '更换规划空间位置', exact: true })
  await dialog.getByRole('textbox', { name: '新位置', exact: true }).fill(target)
  const release = Promise.withResolvers<void>()
  await page.route(service.url + '/api/**', async route => {
    if (!['GET', 'HEAD'].includes(route.request().method())) return route.fallback()
    await release.promise
    await route.continue().catch(() => {})
  })
  try {
    await service.restartUninitialized()
    const next = await browser.newPage()
    try {
      await prepareWorkspace(next, service.url)
    } finally {
      await next.close()
    }
    await dialog.getByRole('textbox', { name: '新位置', exact: true }).fill(target)
    const posting = page.waitForResponse(response => response.url().endsWith('/settings/planning-space/relocation') &&
      response.request().method() === 'POST')
    await dialog.getByRole('button', { name: '确认更换', exact: true }).press('Enter')
    const response = await posting
    const nextSpace = await service.readWorkspace()
    const staleAction = {
      status: response.status(),
      code: (await response.json()).code,
      matchedOriginalPid: response.request().headers()['x-planloom-service-pid'] === String(service.pid),
      differentWorkspace: nextSpace.database.path !== firstSpace.database.path,
      nextWorkspaceHasPendingRelocation: nextSpace.pendingRelocation != null,
    }
    release.resolve()
    let newTarget: string | null = null
    if (response.status() === 409) {
      await dialog.waitFor({ state: 'hidden' })
      await page.getByRole('button', { name: '已连接，刷新状态', exact: true }).waitFor()
      await data.getByRole('button', { name: '更换位置', exact: true }).click()
      newTarget = await dialog.getByRole('textbox', { name: '新位置', exact: true }).inputValue()
    }
    expect(JSON.stringify({ staleAction, newTarget }, null, 2) + '\n')
      .toMatchSnapshot('new-workspace-stale-relocation.json')
  } finally {
    release.resolve()
  }
})

test('设置未读到新 PID 时，旧业务日期表单不能写入新规划空间', async ({ page, browser, request, service }) => {
  const release = Promise.withResolvers<void>()
  const path = '/api/settings/business-day'
  const businessDay = page.getByRole('region', { name: '业务日期', exact: true })
  await page.goto(service.url + '/settings')
  await businessDay.getByRole('combobox', { name: '业务时区', exact: true, disabled: false })
    .and(page.locator('input:not([readonly])')).waitFor()
  await businessDay.getByRole('combobox', { name: '日界（整点）', exact: true }).selectOption('06:00')

  await page.route(service.url + '/api/**', async route => {
    if (route.request().method() !== 'GET') return route.fallback()
    await release.promise
    await route.continue().catch(() => {})
  })
  try {
    await service.restartUninitialized()
    const next = await browser.newPage()
    try {
      await prepareWorkspace(next, service.url)
    } finally {
      await next.close()
    }
    const result = page.waitForResponse(response => response.url().endsWith(path) && response.request().method() === 'PUT')
    await businessDay.getByRole('button', { name: '保存', exact: true, disabled: false }).press('Enter')
    const response = await result
    const current = await request.get(service.url + path, { headers: { 'Sec-Fetch-Site': 'same-origin' } })
    expect(JSON.stringify({ status: response.status(), code: (await response.json()).code,
      matchedOriginalPid: response.request().headers()['x-planloom-service-pid'] === String(service.pid),
      newSpaceSavedBoundary: (await current.json()).data.lastSaved.boundaryTime }, null, 2) + '\n')
      .toMatchSnapshot('new-workspace-stale-initial-settings.json')
  } finally {
    release.resolve()
  }
})

test('数据库降级时从设置恢复，重启后同一设置页可进入新规划空间', async ({ page, service }) => {
  const old = await service.health()
  const target = join(service.userHome, 'replacement')
  const retained = join(service.workspace, 'notes.txt')
  await writeFile(retained, '用户文件')
  const path = () => {
    const { pathname, search } = new URL(page.url())
    return pathname + search
  }
  const nav = page.getByRole('navigation', { name: '主导航', exact: true })
  const change = page.getByRole('button', { name: '更换位置', exact: true })
  const degraded = await service.withoutDatabase(async () => {
    await page.goto(service.url + '/schedule')
    await page.waitForURL('**/settings?category=data')
    const data = page.getByRole('region', { name: '数据存储', exact: true })
    await data.getByRole('button', { name: '数据库不可用', exact: true }).waitFor()
    const entry = { path: path(), mainNavigation: await nav.count() }
    await change.click()
    const form = page.getByRole('dialog', { name: '更换规划空间位置' })
    const options = {
      moveDisabled: await form.getByRole('radio', { name: '搬迁当前数据' }).isDisabled(),
      newSelected: await form.getByRole('radio', { name: '在新位置新建' }).isChecked(),
      deleteOld: await form.getByRole('checkbox').count(),
    }
    await form.getByRole('textbox', { name: '新位置' }).fill(target)
    const scheduled = page.waitForResponse(response => response.url().endsWith('/relocation') && response.request().method() === 'POST')
    await form.getByRole('button', { name: '确认更换' }).click()
    const write = await scheduled
    await page.getByRole('dialog', { name: '现在重启 Planloom？' }).waitFor()
    return { ...entry, options, write: [write.status(), write.request().postDataJSON().mode, write.request().postDataJSON().deleteOldDirectory] }
  })

  const lifecycle = await page.locator('main.settings-frame').elementHandle()
  // 隔离夹具替换进程，位置更换仍使用真实服务与数据库。
  await page.route('**/api/settings/runtime/restart', route => route.abort(), { times: 1 })
  await page.getByRole('button', { name: '现在重启' }).click()
  const retry = page.getByRole('button', { name: '立即重试', exact: true })
  await retry.waitFor()
  await service.restartInitialized()
  const replacement = await service.health()
  await retry.waitFor({ state: 'hidden' })
  await page.getByText('~/replacement', { exact: true }).waitFor()
  await change.and(page.locator(':enabled')).waitFor()
  await nav.waitFor()
  const recovered = {
    path: path(), updatedPid: replacement.pid !== old.pid, mainNavigation: await nav.count(),
    sameSettingsPage: await lifecycle.evaluate(node => node === document.querySelector('main.settings-frame')),
    canRelocate: await change.isEnabled(),
    retained: await readFile(retained, 'utf8'),
  }
  await nav.getByRole('link', { name: '日计划', exact: true }).click()
  await page.getByRole('heading', { name: '19日 星期四', exact: true }).waitFor()
  expect(JSON.stringify({ degraded, recovered, currentDay: path() }, null, 2) + '\n')
    .toMatchSnapshot('workspace-degraded-recovery.json')
})
