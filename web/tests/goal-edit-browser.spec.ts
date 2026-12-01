import { expect } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

test('换进程后目标属性保稿、更新干净字段并保持编辑焦点', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const created = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'prepare-goal-restart' },
    data: { name: '待编辑目标', description: '原说明' },
  })
  if (!created.ok()) throw new Error(await created.text())
  const id = (await created.json()).data.goal.goal.goalId
  const api = service.url + '/api/goals/' + id
  await page.goto(service.url + '/goals/' + id)
  const attributes = page.getByRole('region', { name: '目标属性', exact: true })
  const edit = attributes.getByRole('button', { name: '编辑目标属性', exact: true })
  await edit.click()
  const editor = page.getByRole('dialog', { name: '编辑目标属性', exact: true })
  const name = editor.getByLabel('名称', { exact: true })
  await name.fill('保留目标草稿')
  await name.press('Shift+ArrowLeft')
  await name.press('Shift+ArrowLeft')
  const external = await request.patch(api, {
    headers: { ...mcp, 'Idempotency-Key': 'update-goal-description' },
    data: { baseVersion: 0, description: '另一端的新说明' },
  })
  if (!external.ok()) throw new Error(await external.text())

  const initialPid = (await service.health()).pid
  await service.stopProcess()
  await page.locator('.connection').filter({ hasText: '服务不可用' }).waitFor({ timeout: 24000 })
  const detailRead = page.waitForResponse(response => response.url() === api && response.ok())
  await service.restartInitialized()
  await detailRead
  await editor.waitFor({ timeout: 2500 }).catch(() => undefined)
  const resumed = await editor.isVisible() ? {
    name: await name.inputValue(), description: await editor.getByLabel('说明', { exact: true }).inputValue(),
    focus: await name.evaluate((input: HTMLInputElement) => ({ active: input === document.activeElement,
      selection: [input.selectionStart, input.selectionEnd] })),
  } : null
  let sent = null
  if (resumed) {
    const patch = page.waitForRequest(outgoing => outgoing.url() === api && outgoing.method() === 'PATCH')
    await editor.getByRole('button', { name: '保存', exact: true }).click()
    sent = (await patch).postDataJSON()
    await editor.waitFor({ state: 'hidden' })
  }
  const current = await request.get(api, { headers: { Authorization: 'Bearer ' + await service.mcpToken() } })
  if (!current.ok()) throw new Error(await current.text())
  const { name: savedName, description } = (await current.json()).data.goal
  expect(JSON.stringify({ differentPid: (await service.health()).pid !== initialPid, resumed, sent, savedName, description }, null, 2) + '\n')
    .toMatchSnapshot('goal-edit-reconnect.json')
})

test('阶段编辑在原面板保存并返回同一阶段', async ({ page, request, service }, info) => {
  await prepareWorkspace(page, service.url)
  const created = await request.post(service.url + '/api/goals', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': 'create' },
    data: { name: '练习演讲', phases: [{ clientRef: 'practice', name: '准备', description: '列出演讲主题' }] },
  })
  if (!created.ok()) throw new Error(await created.text())
  const { goal } = (await created.json()).data
  await page.goto(service.url + '/goals/' + goal.goal.goalId)
  await page.getByRole('button', { name: /^准备，/ }).click()
  const panel = page.getByRole('dialog', { name: '准备', exact: true })
  const edit = panel.getByRole('button', { name: '编辑名称与说明' })
  const before = await panel.elementHandle()
  await edit.click()
  const editor = page.getByRole('dialog', { name: '编辑阶段', exact: true })
  const samePanel = await editor.evaluate((node, previous) => node === previous, before)
  await editor.getByLabel('名称', { exact: true }).fill('排练准备')
  await editor.getByLabel('说明', { exact: true }).fill('准备演讲提纲')
  await page.screenshot({ path: info.outputPath('E6-阶段编辑.png') })
  await editor.getByRole('button', { name: '保存', exact: true }).click()
  const updated = page.getByRole('dialog', { name: '排练准备', exact: true })
  const saved = await updated.getByText('准备演讲提纲', { exact: true }).textContent()
  const focusReturned = await updated.getByRole('button', { name: '编辑名称与说明' })
    .evaluate(node => node === document.activeElement)
  await page.screenshot({ path: info.outputPath('E7-阶段保存.png') })
  await updated.getByRole('button', { name: '编辑名称与说明' }).click()
  await editor.getByLabel('名称', { exact: true }).fill('应丢弃的名称')
  await editor.getByRole('button', { name: '取消', exact: true }).click()
  const confirmation = page.getByRole('alertdialog', { name: '放弃未保存的修改？' })
  await confirmation.getByRole('button', { name: '放弃修改' }).click()
  const cancelled = { samePanel: await updated.evaluate((node, previous) => node === previous, before),
    name: await updated.getByRole('heading', { name: '排练准备' }).textContent(),
    focusReturned: await updated.getByRole('button', { name: '编辑名称与说明' })
      .evaluate(node => node === document.activeElement) }
  expect(JSON.stringify({ samePanel, saved, focusReturned, cancelled }, null, 2) + '\n').toMatchSnapshot('goal-phase-edit-browser.json')
})

test('目标详情提示影响，保留冲突草稿并阻止重复保存', async ({ page, request, service }, info) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() }
  const create = await request.post(service.url + '/api/goals', {
    headers: { ...bearer, 'Idempotency-Key': 'create' }, data: { name: '练习演讲',
      deadlineDate: '2026-11-29', milestones: [{ clientRef: 'practice', name: '模拟演讲' }] },
  })
  const seed = (await create.json()).data
  const id = seed.goal.goal.goalId
  const milestoneId = seed.idMappings[0].id
  const detailUrl = service.url + '/goals/' + id
  const api = service.url + '/api/goals/' + id
  await page.goto(detailUrl)
  const attributes = page.getByRole('region', { name: '目标属性', exact: true })
  const goalEdit = attributes.getByRole('button', { name: '编辑目标属性' })
  await goalEdit.click()
  const goalDialog = page.getByRole('dialog', { name: '编辑目标属性' })
  await goalDialog.waitFor()
  await page.screenshot({ path: info.outputPath('E1-目标属性.png') })
  await goalDialog.getByLabel('截止日期').fill('2026-12-02')
  await goalDialog.getByRole('button', { name: '保存', exact: true }).click()
  const impact = await page.getByText(/已保存.*未达成的里程碑/).textContent()
  await page.screenshot({ path: info.outputPath('E4-目标保存影响.png') })
  await goalEdit.click()
  await goalDialog.getByLabel('名称', { exact: true }).fill('我的演讲计划')
  await goalDialog.getByLabel('说明', { exact: true }).fill('每周练习')
  const conflictWriter = await request.patch(api, {
    headers: { ...bearer, 'Idempotency-Key': 'other-client' }, data: { baseVersion: 1, name: 'AI 演讲计划' },
  })
  if (!conflictWriter.ok()) throw new Error('无法准备并发修改')
  const conflictingRequest = page.waitForRequest(candidate => candidate.url() === api && candidate.method() === 'PATCH')
  await goalDialog.getByRole('button', { name: '保存', exact: true }).click()
  const rejected = await conflictingRequest
  const local = goalDialog.getByRole('button', { name: '保留我的值：我的演讲计划' })
  await local.waitFor()
  const comparison = await goalDialog.getByRole('status').filter({ hasText: '其他渠道修改' }).innerText()
  const dialogOverflow = await goalDialog.evaluate(node => node.scrollWidth - node.clientWidth)
  await page.screenshot({ path: info.outputPath('E2-同字段冲突.png') })
  await page.setViewportSize({ width: 390, height: 740 })
  const narrow = await goalDialog.evaluate(node => {
    const fields = node.querySelector('fieldset')!.parentElement!
    const actions = node.querySelector('footer')!
    return { dialogOverflow: node.scrollWidth - node.clientWidth, fieldsOverflow: fields.scrollWidth - fields.clientWidth,
      actionsVisible: actions.getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom,
      actionsOutsideScroll: actions.getBoundingClientRect().top >= fields.getBoundingClientRect().bottom }
  })
  await page.screenshot({ path: info.outputPath('E2-同字段冲突-390.png') })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.keyboard.press('Escape')
  const confirmation = page.getByRole('alertdialog', { name: '放弃未保存的修改？' })
  await confirmation.waitFor()
  await page.screenshot({ path: info.outputPath('E17-离开表单.png') })
  await confirmation.getByRole('button', { name: '继续编辑' }).click()
  const restored = [await goalDialog.getByLabel('名称', { exact: true }).inputValue(),
    await goalDialog.getByLabel('说明', { exact: true }).inputValue()]
  await local.click()

  let writes = 0
  let releaseWrite!: () => void
  const stalled = new Promise<void>(resolve => { releaseWrite = resolve })
  await page.route(api, async route => {
    if (route.request().method() === 'PATCH') {
      writes++
      await stalled
    }
    await route.continue()
  })
  const save = goalDialog.getByRole('button', { name: '保存', exact: true })
  const resolvedRequest = page.waitForRequest(candidate => candidate.url() === api && candidate.method() === 'PATCH')
  await save.click()
  const accepted = await resolvedRequest
  const decision = {
    previousBaseVersion: rejected.postDataJSON().baseVersion,
    resolvedBaseVersion: accepted.postDataJSON().baseVersion,
    newKey: (await rejected.allHeaders())['idempotency-key'] !== (await accepted.allHeaders())['idempotency-key'],
  }
  const pendingButton = goalDialog.getByRole('button', { name: '正在保存…' })
  await pendingButton.waitFor()
  const pendingDisabled = await pendingButton.isDisabled()
  await goalDialog.locator('form').evaluate(node => (node as HTMLFormElement).requestSubmit())
  releaseWrite()
  await goalDialog.waitFor({ state: 'hidden' })
  const focusReturned = await goalEdit.evaluate(async node => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return node === document.activeElement
  })

  const milestone = page.getByRole('button', { name: '里程碑「模拟演讲」更多操作' })
  await milestone.click()
  await page.getByRole('menuitem', { name: '编辑名称与说明' }).click()
  const milestoneDialog = page.getByRole('dialog', { name: '编辑里程碑' })
  await milestoneDialog.getByLabel('名称', { exact: true }).fill('小组演讲')
  await milestoneDialog.getByLabel('说明', { exact: true }).fill('准备讲义')
  const otherMilestone = await request.patch(service.url + '/api/milestones/' + milestoneId, {
    headers: { ...bearer, 'Idempotency-Key': 'other-milestone' }, data: { baseVersion: 0, name: '课堂演讲' },
  })
  if (!otherMilestone.ok()) throw new Error('无法准备里程碑并发修改')
  const milestoneSave = milestoneDialog.getByRole('button', { name: '保存', exact: true })
  await milestoneSave.click()
  await milestoneDialog.getByRole('button', { name: '保留当前值：课堂演讲' }).click()
  await milestoneSave.click()
  await milestoneDialog.waitFor({ state: 'hidden' })
  const milestoneDescription = await page.getByText('准备讲义', { exact: true }).textContent()
  const observed = { impact, comparison, focusReturned, restored, pendingDisabled, writes, decision,
    heading: await page.getByRole('heading', { level: 1 }).textContent(),
    milestone: await page.getByRole('button', { name: '里程碑「课堂演讲」更多操作' }).getAttribute('aria-label'),
    milestoneDescription,
    dialogOverflow, narrow,
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-edit-browser.json')
})

test('字段冲突后改回初始值，仍能把它选作要保存的值', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url)
  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() }
  const created = await request.post(service.url + '/api/goals', {
    headers: { ...bearer, 'Idempotency-Key': 'restore-original-goal-name' }, data: { name: '原目标名称' },
  })
  if (!created.ok()) throw new Error(await created.text())
  const goalId = (await created.json()).data.goal.goal.goalId
  const api = service.url + '/api/goals/' + goalId
  await page.goto(service.url + '/goals/' + goalId)
  await page.getByRole('button', { name: '编辑目标属性', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '编辑目标属性', exact: true })
  const name = editor.getByLabel('名称', { exact: true })
  await name.fill('本地草稿名称')
  const external = await request.patch(api, {
    headers: { ...bearer, 'Idempotency-Key': 'other-goal-name' }, data: { baseVersion: 0, name: '另一端的名称' },
  })
  if (!external.ok()) throw new Error(await external.text())
  const save = editor.getByRole('button', { name: '保存', exact: true })
  await save.click()
  await editor.getByRole('button', { name: '保留我的值：本地草稿名称' }).waitFor()
  await name.fill('原目标名称')
  await editor.getByRole('button', { name: '保留我的值：原目标名称' }).click({ timeout: 5000 })
  const retry = page.waitForRequest(candidate => candidate.url() === api && candidate.method() === 'PATCH')
  await save.click()
  const payload = (await retry).postDataJSON()
  await editor.waitFor({ state: 'hidden' })
  const heading = await page.getByRole('heading', { level: 1, name: '原目标名称' }).textContent()
  expect(JSON.stringify({ payload, heading }, null, 2) + '\n').toMatchSnapshot('goal-edit-original-value-conflict.json')
})

test('保存结果待核实时先读回，改动尚未保存才重试原请求', async ({ page, request, service }, info) => {
  await prepareWorkspace(page, service.url)
  const created = await request.post(service.url + '/api/goals', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': 'create' },
    data: { name: '练习演讲' },
  })
  if (!created.ok()) throw new Error(await created.text())
  const { goal } = (await created.json()).data
  const api = service.url + '/api/goals/' + goal.goal.goalId
  await page.goto(service.url + '/goals/' + goal.goal.goalId)
  const attributes = page.getByRole('region', { name: '目标属性', exact: true })
  const edit = attributes.getByRole('button', { name: '编辑目标属性' })
  await edit.click()

  const writes: { key: string; body: string | null }[] = []
  await page.route(api, async route => {
    const request = route.request()
    if (request.method() !== 'PATCH') return route.continue()
    writes.push({ key: (await request.allHeaders())['idempotency-key'], body: request.postData() })
    if (writes.length === 2 || writes.length === 4 || writes.length === 6) return route.continue()
    if (writes.length === 3) {
      const response = await route.fetch({ maxRetries: 0 })
      if (!response.ok()) throw new Error(await response.text())
    }
    await route.abort('connectionreset')
  })
  const editor = page.getByRole('dialog', { name: '编辑目标属性' })
  const save = editor.getByRole('button', { name: '保存', exact: true })
  const uncertain = page.getByRole('dialog', { name: '保存结果待核实' })
  const read = uncertain.getByRole('button', { name: '读取最新结果' })
  const awaitingRetry = page.getByRole('dialog', { name: '改动尚未保存' })

  await editor.getByLabel('名称', { exact: true }).fill('每周演讲练习')
  await save.click()
  await uncertain.waitFor()
  const retryBeforeReading = await uncertain.getByRole('button', { name: '按原请求重试' }).count()
  await page.screenshot({ path: info.outputPath('E15-保存结果待核实.png') })
  const firstRead = page.waitForResponse(response => response.url() === api && response.request().method() === 'GET')
  await read.click()
  const missedWrite = (await (await firstRead).json()).data.goal
  await awaitingRetry.waitFor()
  await page.screenshot({ path: info.outputPath('E16-按原请求重试.png') })
  await awaitingRetry.getByRole('button', { name: '按原请求重试' }).click()
  const retried = await page.getByRole('heading', { name: '每周演讲练习', exact: true }).textContent()

  await edit.click()
  await editor.getByLabel('名称', { exact: true }).fill('周末演讲练习')
  await save.click()
  await uncertain.waitFor()
  const secondRead = page.waitForResponse(response => response.url() === api && response.request().method() === 'GET')
  await read.click()
  const finishedWrite = (await (await secondRead).json()).data.goal
  await uncertain.waitFor({ state: 'hidden' })
  const matching = page.getByRole('dialog', { name: '保存结果仍待核实' })
  const equalRequiresRetry = await matching.isVisible()
  if (equalRequiresRetry) {
    await matching.getByRole('button', { name: '按原请求重试' }).click()
    await matching.waitFor({ state: 'hidden' })
  }
  const recoveredFeedback = await page.getByRole('status').filter({ hasText: /周末演讲练习|读回的当前值/ }).first().textContent()

  let competing = null
  if (equalRequiresRetry) {
    await edit.click()
    await editor.getByLabel('名称', { exact: true }).fill('同名练习')
    await save.click()
    await uncertain.waitFor()
    const external = await request.patch(api, {
      headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': 'same-value-other-request' },
      data: { baseVersion: finishedWrite.version, name: '同名练习' },
    })
    if (!external.ok()) throw new Error(await external.text())
    await read.click()
    await matching.waitFor()
    await matching.getByRole('button', { name: '按原请求重试' }).click()
    const conflict = editor.getByRole('status').filter({ hasText: '已被其他渠道修改' })
    await conflict.waitFor()
    competing = { name: await editor.getByLabel('名称', { exact: true }).inputValue(), conflict: await conflict.innerText(),
      sameReplay: writes[4].key === writes[5].key && writes[4].body === writes[5].body }
  }

  const observed = { retryBeforeReading, missedWrite: [missedWrite.name, missedWrite.version],
    replayedSameRequest: writes[0].key === writes[1].key && writes[0].body === writes[1].body,
    retried, finishedWrite: [finishedWrite.name, finishedWrite.version], equalRequiresRetry,
    recoveredFeedback, recoveredOriginalKey: writes[3] != null && writes[2].key === writes[3].key && writes[2].body === writes[3].body,
    competing, patchRequests: writes.length }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-edit-readback-browser.json')
})

test('里程碑保存后提示需要重新校验的提议', async ({ page, request, service }, info) => {
  await prepareWorkspace(page, service.url)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const created = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'create' },
    data: { name: '练习演讲', milestones: [{ clientRef: 'practice', name: '模拟演讲', expectedDate: '2026-11-30' }] },
  })
  if (!created.ok()) throw new Error(await created.text())
  const { goal, idMappings } = (await created.json()).data
  const proposed = await request.patch(service.url + '/api/milestones/' + idMappings[0].id, {
    headers: { ...mcp, 'Idempotency-Key': 'postpone' },
    data: { baseVersion: 0, expectedDate: '2026-12-02', aiNote: '预留两天排练' },
  })
  if (!proposed.ok()) throw new Error(await proposed.text())
  await page.goto(service.url + '/goals/' + goal.goal.goalId)
  await page.getByRole('button', { name: '里程碑「模拟演讲」更多操作' }).click()
  await page.getByRole('menuitem', { name: '编辑名称与说明' }).click()
  const editor = page.getByRole('dialog', { name: '编辑里程碑' })
  await editor.getByLabel('说明', { exact: true }).fill('带上讲义')
  await page.screenshot({ path: info.outputPath('E5-里程碑编辑.png') })
  await editor.getByRole('button', { name: '保存', exact: true }).click()
  const notice = page.getByRole('status').filter({ hasText: '已保存「模拟演讲」' })
  const impact = await notice.getByText(/待确认变更需重新校验/).textContent()
  const detail = await request.get(service.url + '/api/goals/' + goal.goal.goalId, { headers: mcp })
  const { pendingChanges, milestones } = (await detail.json()).data
  await page.screenshot({ path: info.outputPath('E21-里程碑保存.png') })
  const observed = { impact, status: pendingChanges[0].status, stale: pendingChanges[0].possiblyStale,
    date: milestones[0].expectedDate }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-edit-milestone-impact.json')
})
