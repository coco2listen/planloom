import { readFile, writeFile } from 'node:fs/promises'
import { openDayExecution } from './day-plan-interactions';
import { join } from 'node:path'
import { expect, type Page } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

function nextPaint(page: Page) {
  return page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
}

function readNote(page: Page) {
  return page.getByRole('textbox', { name: '备注', exact: true }).evaluate(node => {
    const field = node as HTMLTextAreaElement
    return { text: field.value, selection: [field.selectionStart, field.selectionEnd], focused: field === document.activeElement }
  })
}

test('日计划备注遇到另一端同字段更新时保留本地文字、选区和焦点', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const work = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK')
  const date = '2026-11-19'
  const activity = await data('POST', '/days/' + date + '/unplanned-activities', {
    name: '核对记录', activityTagId: work.activityTagId,
  })
  const path = '/unplanned-activities/' + activity.unplannedActivityId
  const initial = await data('PATCH', path, { baseVersion: activity.version, note: '原备注' })
  const other = await page.context().browser()!.newContext()
  try {
    const otherPage = await other.newPage()
    await otherPage.goto(service.url + '/')
    const csrf = (await other.cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
    await page.goto(service.url + '/day/' + date)
    await page.getByRole('button', { name: '核对记录', exact: true }).click()
    const note = page.getByRole('textbox', { name: '备注', exact: true })
    await note.fill('正在编辑的本地备注')
    await note.evaluate(node => (node as HTMLTextAreaElement).setSelectionRange(2, 5))
    const update = await otherPage.request.patch(service.url + '/api' + path, {
      headers: { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value),
        'Idempotency-Key': crypto.randomUUID() },
      data: { baseVersion: initial.version, note: '另一个窗口已保存的备注' },
    })
    if (!update.ok()) throw new Error(await update.text())
    const pathname = '/api/days/' + date
    await page.waitForResponse(response => new URL(response.url()).pathname === pathname && response.request().method() === 'GET')
    await nextPaint(page)
    const inProgress = await readNote(page)
    expect(JSON.stringify({ inProgress, current: await page.getByText('另一个窗口已保存的备注', { exact: true }).isVisible(),
      useCurrent: await page.getByRole('button', { name: '使用当前值' }).isVisible(),
      keepMine: await page.getByRole('button', { name: '保留我的修改' }).isVisible(),
    }) + '\n').toMatchSnapshot('execution-note-keeps-local-edit.json')
  } finally { await other.close() }
})

test('日计划及复盘的计划内外备注按字段裁决，并允许用空值清除', async ({ page, service }) => {
  const { data, mcp, createTask } = await goalTestSession(page, service)
  const date = '2026-11-20'
  const day = '/days/' + date
  const work = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK')
  const task = await createTask({ name: '计划内记录', activityTagId: work.activityTagId })
  await data('PUT', '/schedule/template', { baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId: work.activityTagId, fixedOccupied: false }], weekdayOverrides: [] })
  const draft = await data('PUT', day + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{ kind: 'TASK', taskId: task, activityTagId: work.activityTagId, aiReason: null,
      timeRange: { start: { local: date + 'T09:00' }, end: { local: date + 'T10:00' } } }],
  }, mcp)
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  await service.setClock(date + 'T04:00:00Z')
  const activity = await data('POST', day + '/unplanned-activities', { name: '计划外记录', activityTagId: work.activityTagId, taskId: task, note: '最初的活动备注' })
  const planPath = '/plan-items/' + draft.items[0].planItemId + '/execution'
  const activityPath = '/unplanned-activities/' + activity.unplannedActivityId
  const scenarios = [
    { view: '', path: planPath, title: '计划内记录', decision: '保留我的修改', external: '第一处并发备注' },
    { view: '/review', path: planPath, title: '计划内记录', decision: '使用当前值', external: '第二处并发备注' },
    { view: '/review', path: activityPath, title: '计划外记录', decision: '保留我的修改', external: '第三处并发备注' },
  ]
  const readOwner = (model: string, activityOwner: boolean) => async () => {
    const projection = await data('GET', day + model)
    return activityOwner ? projection.unplannedActivities[0] : (projection.items[0].item ?? projection.items[0]).execution
  }
  const output = []
  for (const scenario of scenarios) {
    const activityOwner = scenario.path === activityPath
    const url = service.url + '/day/' + date + scenario.view
    await page.goto(url)
    await page.getByRole('button', { name: scenario.title, exact: true }).click()
    const note = page.getByRole('textbox', { name: '备注', exact: true })
    const save = page.getByRole('button', { name: '保存备注', exact: true })
    const owner = readOwner(scenario.view, activityOwner)
    const before = await owner()
    const local = '本次编辑 · ' + scenario.external
    await note.fill(local)
    await note.evaluate(node => (node as HTMLTextAreaElement).setSelectionRange(1, 4))
    const conflictRead = page.waitForResponse(async response => new URL(response.url()).pathname === '/api' + day + scenario.view
      && response.request().method() === 'GET' && response.ok() && (await response.text()).includes(scenario.external))
    await data('PATCH', scenario.path, { baseVersion: before.version, note: scenario.external })
    await conflictRead
    const choice = page.getByRole('button', { name: scenario.decision, exact: true })
    await choice.waitFor()
    const beforeChoice = await readNote(page)
    await choice.click()
    if (scenario.decision === '保留我的修改') {
      await save.click()
      await save.waitFor({ state: 'hidden' })
    }
    const chosen = await owner()
    const snapshot = { view: scenario.view || '/day', owner: scenario.title, beforeChoice, choice: scenario.decision, saved: chosen.note?.text }
    if (activityOwner) {
      await note.fill('  ')
      const unrelatedRead = page.waitForResponse(async response => new URL(response.url()).pathname === '/api' + day + scenario.view
        && response.request().method() === 'GET' && response.ok() && (await response.text()).includes('其他字段的执行事实'))
      await data('PATCH', scenario.path, { baseVersion: chosen.version, issue: '其他字段的执行事实' })
      await unrelatedRead
      await nextPaint(page)
      const conflictVisible = await page.getByRole('button', { name: '使用当前值', exact: true }).isVisible()
      await save.click()
      await save.waitFor({ state: 'hidden' })
      const latest = await owner()
      Object.assign(snapshot, { clear: { conflictVisible, note: latest.note ?? null, unrelated: latest.issue } })
    }
    output.push(snapshot)
  }
  expect(JSON.stringify(output, null, 2) + '\n').toMatchSnapshot('execution-note-view-choices.json')
})

test('复盘备注丢回执后用原请求归因，首次读取失败时保留原稿', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const date = '2026-11-19'
  const work = (await session.data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK')
  const activity = await session.data('POST', '/days/' + date + '/unplanned-activities', {
    name: '待核实的活动', activityTagId: work.activityTagId, note: '原备注',
  })
  const endpoint = '/unplanned-activities/' + activity.unplannedActivityId
  const url = service.url + '/api' + endpoint
  const writes: { key: string; body: string | null; status: number }[] = []
  const reads: { key: string; body: string | null; result: boolean | null }[] = []
  await page.route(url, async route => {
    const response = await route.fetch()
    writes.push({ key: route.request().headers()['idempotency-key'], body: route.request().postData(), status: response.status() })
    await route.abort('failed')
  })
  await page.route(url + '/result', async route => {
    const identity = { key: route.request().headers()['idempotency-key'], body: route.request().postData() }
    if (!reads.length) {
      reads.push({ ...identity, result: null })
      await route.abort('failed')
      return
    }
    const response = await route.fetch()
    reads.push({ ...identity, result: (await response.json()).data?.committed ?? false })
    await route.fulfill({ response })
  })
  await page.goto(service.url + '/day/' + date + '/review')
  await page.getByRole('button', { name: '待核实的活动', exact: true }).click()
  const note = page.getByRole('textbox', { name: '备注', exact: true })
  await note.fill('待核实的修改')
  await page.getByRole('button', { name: '保存备注', exact: true }).click()
  await page.getByText('读取失败：连接已中断，请检查本地服务。', { exact: true }).waitFor({ timeout: 8000 })
  const pending = await page.locator('textarea[aria-label="备注"]').inputValue()
  const retryDisabled = await page.getByRole('button', { name: '按原请求重试', exact: true }).isDisabled()
  await page.getByRole('button', { name: '读取最新结果', exact: true }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  const readBack = await session.data('GET', '/days/' + date + '/review')
  const savedRequest = JSON.parse(writes[0].body!)
  const unknown = await session.request('POST', endpoint + '/result', savedRequest, session.web, crypto.randomUUID())
  const wrongBody = await session.request('POST', endpoint + '/result', { ...savedRequest, note: '不同内容' }, session.web, writes[0].key)
  const wrongOwner = await session.request('POST', '/unplanned-activities/1/result', savedRequest, session.web, writes[0].key)
  const wrongChannel = await session.request('POST', endpoint + '/result', savedRequest, session.mcp, writes[0].key)
  const evidence = {
    pending, retryDisabled, UI: await note.inputValue(), saveVisible: await page.getByRole('button', { name: '保存备注', exact: true }).isVisible(),
    writes: writes.map(row => row.status), reads: reads.map(row => row.result),
    sameKey: Boolean(writes[0]?.key) && reads.every(row => row.key === writes[0].key),
    sameBody: reads.every(row => row.body === writes[0]?.body),
    web: readBack.unplannedActivities[0].note.text,
    independentKey: [unknown.status, unknown.body.data.committed],
    rejected: [wrongBody, wrongOwner, wrongChannel].map(response => [response.status, response.body.code]),
  }
  const voided = await session.data('POST', endpoint + '/void', { baseVersion: readBack.unplannedActivities[0].version })
  const preview = await session.data('POST', endpoint + '/deletion-preview')
  const query = new URLSearchParams({ baseVersion: String(voided.version), previewBasis: preview.previewBasis })
  await session.data('DELETE', endpoint + '?' + query)
  const removed = await session.request('POST', endpoint + '/result', savedRequest, session.web, writes[0].key)
  const latest = await session.data('GET', '/days/' + date + '/review')
  expect(JSON.stringify({ ...evidence, deletedReceipt: [removed.status, removed.body.data.committed, latest.unplannedActivities.length] }, null, 2) + '\n').toMatchSnapshot('execution-note-result.json')
})

test('执行反馈逐字段解决冲突，干净字段读回后保留另一端修改', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const date = '2026-11-19'
  const work = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK')
  const activity = await data('POST', '/days/' + date + '/unplanned-activities', { name: '并发反馈', activityTagId: work.activityTagId })
  const endpoint = '/unplanned-activities/' + activity.unplannedActivityId
  const initial = await data('PATCH', endpoint, { baseVersion: activity.version, executionPosition: '原位置', issue: '原问题' })
  await page.goto(service.url + '/day/' + date)
  await page.getByRole('button', { name: '并发反馈', exact: true }).click()
  await openDayExecution(page)
  await page.getByRole('button', { name: '编辑估计进度', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '编辑执行反馈' })
  const progress = dialog.getByRole('spinbutton', { name: '估计进度（%）' })
  const position = dialog.getByRole('textbox', { name: '执行位置', exact: true })
  const issue = dialog.getByRole('textbox', { name: '问题', exact: true })
  await progress.fill('0')
  await position.fill('本地位置')
  await position.evaluate(node => (node as HTMLTextAreaElement).setSelectionRange(1, 3))
  const dayPath = '/api/days/' + date
  const readBack = page.waitForResponse(async response => new URL(response.url()).pathname === dayPath
    && response.request().method() === 'GET' && response.ok()
    && (await response.json()).data.unplannedActivities[0].issue === ' 另一端的问题 ')
  await data('PATCH', endpoint, { baseVersion: initial.version, executionPosition: '另一端的位置', issue: ' 另一端的问题 ' })
  await readBack
  await nextPaint(page)
  const cleanField = await issue.inputValue()
  const dirtyField = await position.evaluate(node => {
    const field = node as HTMLTextAreaElement
    return { value: field.value, selection: [field.selectionStart, field.selectionEnd], focused: field === document.activeElement }
  })
  const save = dialog.getByRole('button', { name: '保存', exact: true })
  await save.click()
  const conflict = dialog.getByRole('group', { name: '执行位置冲突' })
  await conflict.waitFor({ timeout: 7000 })
  const competing = [await conflict.getByText('另一端的位置', { exact: true }).isVisible(),
    await conflict.getByText('本地位置', { exact: true }).isVisible()]
  await conflict.getByRole('button', { name: '使用当前值', exact: true }).click()
  const preservedProgress = await progress.inputValue()
  await save.click()
  await dialog.waitFor({ state: 'hidden' })
  const saved = (await data('GET', '/days/' + date + '/review')).unplannedActivities[0]
  expect(JSON.stringify({ cleanField, dirtyField, competing, preservedProgress,
    saved: { progress: saved.estimatedProgress, position: saved.executionPosition, issue: saved.issue },
  }, null, 2) + '\n').toMatchSnapshot('execution-feedback-field-conflict.json')
})

test('跨业务日的活动草稿经历新进程后按原请求重试，并从复盘和任务详情读回', async ({ page, service }) => {
  test.slow()
  const session = await goalTestSession(page, service)
  const date = '2026-11-19'
  const work = (await session.data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK')
  const taskId = await session.createTask({ name: '待补录的任务', activityTagId: work.activityTagId })
  await service.setClock('2026-11-20T04:00:00Z')
  const endpoint = '/days/' + date + '/unplanned-activities'
  const dayPage = service.url + '/day/' + date
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(dayPage)
  const create = page.getByRole('button', { name: '记录计划外活动', exact: true })
  const name = '跨业务日补录'
  const emptyState = page.getByText('暂无计划外活动', { exact: true })
  await emptyState.waitFor()
  const empty = await emptyState.isVisible()
  await create.click()
  const dialog = page.getByRole('dialog', { name: '记录计划外活动' })
  const start = dialog.getByLabel('开始时刻', { exact: true })
  const end = dialog.getByLabel('结束时刻', { exact: true })
  const save = dialog.getByRole('button', { name: '保存', exact: true })
  const note = dialog.getByRole('textbox', { name: '备注（选填）', exact: true })
  const activityName = dialog.getByRole('textbox', { name: '活动名称', exact: true })
  const linkedTask = dialog.getByRole('combobox', { name: '关联任务（选填）' })
  await activityName.fill(name)
  await linkedTask.selectOption(taskId)
  await start.fill('2026-11-20T03:50')
  await end.fill('2026-11-20T04:10')
  const draftNote = '保留跨日的活动备注'
  await note.fill(draftNote)
  for (let step = 0; step < draftNote.length - 2; step++) await note.press('ArrowLeft')
  for (let step = 0; step < 3; step++) await note.press('Shift+ArrowRight')
  const initialPid = (await service.health()).pid
  await service.stopProcess()
  await page.locator('button[aria-label="服务不可用，刷新状态"]').waitFor({ timeout: 15_000 })
  const offline = { blocked: await save.isDisabled(), value: await note.inputValue(), selection: await note.evaluate(node => {
    const input = node as HTMLTextAreaElement
    return [input.selectionStart, input.selectionEnd]
  }) }
  await service.restartInitialized()
  await page.locator('button[aria-label="已连接，刷新状态"]').waitFor({ timeout: 15_000 })
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(node => node.textContent === '保存')
    return button && !button.disabled
  }, undefined, { timeout: 12_000 })
  await nextPaint(page)
  const restored = {
    restarted: initialPid !== (await service.health()).pid,
    name: await activityName.inputValue(), linked: (await linkedTask.inputValue()) === taskId,
    times: [await start.inputValue(), await end.inputValue()],
    note: await note.evaluate(node => {
      const input = node as HTMLTextAreaElement
      return { value: input.value, selection: [input.selectionStart, input.selectionEnd], focused: input === document.activeElement }
    }),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }

  const requests: { key: string; body: string | null; result: string | number | boolean }[] = []
  await page.route(service.url + '/api' + endpoint, async route => {
    const identity = { key: route.request().headers()['idempotency-key'], body: route.request().postData() }
    if (!requests.length) {
      requests.push({ ...identity, result: '未发送' })
      await route.abort('failed')
      return
    }
    const response = await route.fetch()
    requests.push({ ...identity, result: response.status() })
    await route.fulfill({ response })
  })
  await page.route(service.url + '/api' + endpoint + '/result', async route => {
    const response = await route.fetch()
    requests.push({ key: route.request().headers()['idempotency-key'], body: route.request().postData(), result: (await response.json()).data.committed })
    await route.fulfill({ response })
  })
  await save.click()
  await dialog.getByRole('button', { name: '已读取，可手动重试', exact: true }).waitFor()
  const factsBeforeRetry = (await session.data('GET', '/days/' + date)).unplannedActivities.length
  await dialog.getByRole('button', { name: '按原请求重试', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name, exact: true }).waitFor()

  const activity = (await session.data('GET', '/days/' + date)).unplannedActivities[0]
  await page.goto(dayPage + '/review')
  await page.getByRole('button', { name, exact: true }).click()
  const review = (await session.data('GET', '/days/' + date + '/review')).unplannedActivities[0]
  await page.getByRole('link', { name: '待补录的任务', exact: true }).click()
  await page.getByRole('heading', { name: '待补录的任务', exact: true }).waitFor()
  const task = await session.data('GET', '/tasks/' + taskId)
  const logged = task.recentExecutionDays.find((entry: { businessDate: string }) => entry.businessDate === date)
  expect(JSON.stringify({ empty, offline, restored, factsBeforeRetry, sequence: requests.map(request => request.result),
    sameKey: Boolean(requests[0]?.key) && requests.every(row => row.key === requests[0].key),
    sameBody: requests.every(row => row.body === requests[0]?.body),
    day: [activity.name, activity.segments[0].businessDate, activity.actualSeconds],
    review: [review.unplannedActivityId === activity.unplannedActivityId, review.note.text, review.actualSeconds],
    task: [logged?.businessDate, logged?.entries.map((entry: { kind: string; actualSeconds: number }) => [entry.kind, entry.actualSeconds])],
  }, null, 2) + '\n').toMatchSnapshot('execution-activity-restart.json')
})

test('计划外活动表单只在原规划空间和日期恢复', async ({ page, service }) => {
  const original = await goalTestSession(page, service)
  const originalSpace = await service.readWorkspace()
  const date = '2026-11-19'
  const dayPage = service.url + '/day/' + date
  const create = page.getByRole('button', { name: '记录计划外活动', exact: true })
  const dialog = page.getByRole('dialog', { name: '记录计划外活动' })
  const name = dialog.getByRole('textbox', { name: '活动名称' })
  await page.goto(dayPage)
  await create.click()
  await name.fill('原空间的未提交活动')
  await original.data('POST', '/settings/planning-space/relocation', {
    mode: 'NEW', directory: join(service.userHome, 'execution-editor-space'), deleteOldDirectory: false,
  })
  await service.stopProcess()
  await page.locator('button[aria-label="服务不可用，刷新状态"]').waitFor({ timeout: 25_000 })
  await service.restartInitialized()
  await page.locator('button[aria-label="已连接，刷新状态"]').waitFor({ timeout: 25_000 })
  const setup = await page.context().newPage()
  const newSpace = await goalTestSession(setup, service)
  await page.waitForURL(dayPage)
  const oldFormVisibleInNewSpace = await dialog.isVisible()
  const differentSpace = (await service.readWorkspace()).database.path !== originalSpace.database.path
  await create.click()
  const newFormValue = await name.inputValue()
  await name.fill('新空间已记录活动')
  await dialog.getByLabel('活动标签', { exact: true }).selectOption({ label: '工作' })
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  const otherActivities = (await newSpace.data('GET', '/days/' + date)).unplannedActivities.map((row: { name: string }) => row.name)
  await setup.close()

  await service.stopProcess()
  const path = join(service.home, 'config.json')
  const config = JSON.parse(await readFile(path, 'utf8'))
  await writeFile(path, JSON.stringify({ ...config, workspace: originalSpace.directory }))
  await service.restartInitialized()
  await dialog.waitFor({ timeout: 25_000 })
  const originalActivities = (await original.data('GET', '/days/' + date)).unplannedActivities.length
  expect(JSON.stringify({ differentSpace, oldFormVisibleInNewSpace, newFormValue, otherActivities,
    returned: new URL(page.url()).pathname, retained: await name.inputValue(), originalActivities,
  }, null, 2) + '\n').toMatchSnapshot('execution-activity-space-isolation.json')
})
