import { join } from 'node:path'
import { expect } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'

test('换进程后目标属性保稿、更新干净字段并保持编辑焦点', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const created = await request.post(service.url + '/api/goals', {
    headers: mcp,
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
    headers: mcp,
    data: { baseVersion: 0, description: '另一端的新说明' },
  })
  if (!external.ok()) throw new Error(await external.text())

  const initialPid = (await service.health()).pid
  await service.stopProcess()
  await page.locator('.connection').filter({ hasText: '服务不可用' }).waitFor({ timeout: 24000 })
  const detailRead = page.waitForResponse(response => response.url() === api && response.ok(), { timeout: 35_000 })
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
    headers: { Authorization: 'Bearer ' + await service.mcpToken() },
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
  const phaseId = goal.phases[0].phaseId
  const phaseWrite = await withGoalMcp(service.home, call =>
    call('update_phase', { phaseId, description: '准备演讲提纲' }))
  await refreshGoal(page, service.url + '/api/goals/' + goal.goal.goalId)
  const inProgress = [await editor.getByLabel('名称', { exact: true }).inputValue(),
    await editor.getByLabel('说明', { exact: true }).inputValue()]
  const write = page.waitForRequest(outgoing => outgoing.url().endsWith('/phases/' + phaseId + '/info')
    && outgoing.method() === 'PATCH')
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
  expect(JSON.stringify({ samePanel, phaseWrite: phaseWrite.outcome, inProgress,
    payload: (await write).postDataJSON(), saved, focusReturned, cancelled }, null, 2) + '\n').toMatchSnapshot('goal-phase-edit-browser.json')
})

test('目标详情提示影响，交错编辑后仍能直接保存并阻止重复写入', async ({ page, request, service }, info) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() }
  const create = await request.post(service.url + '/api/goals', {
    headers: bearer, data: { name: '练习演讲',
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
  const external = await withGoalMcp(service.home, call =>
    call('update_goal', { goalId: id, name: 'AI 演讲计划', currentLevel: '已完成热身' }))
  await refreshGoal(page, api)
  const currentLevel = await goalDialog.getByLabel('当前水平').inputValue()
  const mergeChoices = await goalDialog.getByRole('button', { name: /保留当前值|保留我的值/ }).count()
  const dialogOverflow = await goalDialog.evaluate(node => node.scrollWidth - node.clientWidth)
  await page.screenshot({ path: info.outputPath('E2-交错编辑.png') })
  await page.setViewportSize({ width: 390, height: 740 })
  const narrow = await goalDialog.evaluate(node => {
    const fields = node.querySelector('fieldset')!.parentElement!
    const actions = node.querySelector('footer')!
    return { dialogOverflow: node.scrollWidth - node.clientWidth, fieldsOverflow: fields.scrollWidth - fields.clientWidth,
      actionsVisible: actions.getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom,
      actionsOutsideScroll: actions.getBoundingClientRect().top >= fields.getBoundingClientRect().bottom }
  })
  await page.screenshot({ path: info.outputPath('E2-交错编辑-390.png') })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.keyboard.press('Escape')
  const confirmation = page.getByRole('alertdialog', { name: '放弃未保存的修改？' })
  await confirmation.waitFor()
  await page.screenshot({ path: info.outputPath('E17-离开表单.png') })
  await confirmation.getByRole('button', { name: '继续编辑' }).click()
  const restored = [await goalDialog.getByLabel('名称', { exact: true }).inputValue(),
    await goalDialog.getByLabel('说明', { exact: true }).inputValue()]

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
  const payload = accepted.postDataJSON()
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
  const milestoneWrite = await withGoalMcp(service.home, call =>
    call('update_milestone', { milestoneId, name: '课堂演讲' }))
  const milestoneSave = milestoneDialog.getByRole('button', { name: '保存', exact: true })
  await milestoneSave.click()
  await milestoneDialog.waitFor({ state: 'hidden' })
  const milestoneDescription = await page.getByText('准备讲义', { exact: true }).textContent()
  const observed = { impact, external: external.outcome, currentLevel, mergeChoices, focusReturned, restored,
    pendingDisabled, writes, payload, milestoneWrite: milestoneWrite.outcome,
    heading: await page.getByRole('heading', { level: 1 }).textContent(),
    milestone: await page.getByRole('button', { name: '里程碑「小组演讲」更多操作' }).getAttribute('aria-label'),
    milestoneDescription,
    dialogOverflow, narrow,
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-edit-browser.json')
})

async function refreshGoal(page: import('@playwright/test').Page, api: string) {
  const read = page.waitForResponse(response => response.url() === api && response.ok())
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
  await read
}

for (const [variant, reason] of [
  ['empty', '响应数据缺失'], ['pending', '响应错误标为待确认'], ['stale', '响应仍含原名称'],
] as const) {
  test(`目标属性已写入但${reason}时，读回本次修改并保留编辑输入`, async ({ page, service }) => {
    const { createGoal } = await goalTestSession(page, service)
    const { goal: { goal: { goalId } } } = await createGoal({ name: '原目标名称' })
    const api = service.url + '/api/goals/' + goalId
    await page.goto(service.url + '/goals/' + goalId)
    const editTitle = '编辑目标属性'
    await page.getByRole('button', { name: editTitle, exact: true }).click()
    const editor = page.getByRole('dialog', { name: editTitle, exact: true })
    await editor.getByLabel('名称', { exact: true }).fill('修改后的目标')

    const writes: { status: number; payload: unknown }[] = []
    await page.route(api, async route => {
      if (route.request().method() !== 'PATCH') return route.continue()
      const response = await route.fetch()
      writes.push({ status: response.status(), payload: route.request().postDataJSON() })
      const result = await response.json()
      if (variant === 'empty') return route.fulfill({ response, json: { ...result, data: null } })
      if (variant === 'pending') return route.fulfill({ response, status: 202, json: { ...result, code: 'PENDING_CHANGE_CREATED' } })
      const old = { ...result.data, goal: { ...result.data.goal, name: '原目标名称' } }
      await route.fulfill({ response, json: { ...result, data: old } })
    })
    const historyStatuses: number[] = []
    page.on('response', response => {
      if (response.url() === service.url + '/api/history/GOAL/' + goalId) historyStatuses.push(response.status())
    })
    await editor.getByRole('button', { name: '保存', exact: true }).click()
    const recovery = page.getByRole('dialog', { name: '保存结果待核实', exact: true })
    const continueEditing = recovery.getByRole('button', { name: '继续编辑', exact: true })
    const settled = await Promise.race([
      continueEditing.waitFor().then(() => 'read-back'),
      editor.getByRole('alert').waitFor().then(() => 'error'),
      page.getByText(/^已保存「(?:修改后的目标|原目标名称)」$/).waitFor().then(() => 'saved'),
    ])
    const readBack = settled === 'read-back' ? {
      historyStatuses,
      message: await recovery.getByRole('status').textContent(),
    } : null
    if (readBack) await continueEditing.click()
    const draft = settled === 'saved' ? null : await editor.getByLabel('名称', { exact: true }).inputValue()
    expect(JSON.stringify({ readBack, draft, saveEnabled: settled !== 'saved' && await editor.getByRole('button', { name: '保存', exact: true }).isEnabled(), writes }, null, 2) + '\n')
      .toMatchSnapshot('goal-edit-malformed-write.json')
  })
}

test('读到他端改名后，Web 可以明确写回初始名称', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const created = await request.post(service.url + '/api/goals', {
    headers: mcp, data: { name: '原目标名称' },
  })
  if (!created.ok()) throw new Error(await created.text())
  const goalId = (await created.json()).data.goal.goal.goalId
  const api = service.url + '/api/goals/' + goalId
  await page.goto(service.url + '/goals/' + goalId)
  await page.getByRole('button', { name: '编辑目标属性', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '编辑目标属性', exact: true })
  const name = editor.getByLabel('名称', { exact: true })
  await name.fill('在途名称')
  const external = await request.patch(api, {
    headers: mcp,
    data: { name: '另一端的名称', description: '他端的新说明' },
  })
  if (!external.ok()) throw new Error(await external.text())
  await refreshGoal(page, api)
  await page.waitForFunction(() => document.querySelector<HTMLTextAreaElement>(
    '.goal-edit-dialog [data-edit-field="description"]')?.value === '他端的新说明')
  await name.fill('原目标名称')
  const save = editor.getByRole('button', { name: '保存', exact: true })
  const enabled = await save.isEnabled()
  let payload = null
  if (enabled) {
    const pending = page.waitForRequest(candidate => candidate.url() === api && candidate.method() === 'PATCH')
    await save.click()
    payload = (await pending).postDataJSON()
    await editor.waitFor({ state: 'hidden' })
  }
  const current = await request.get(api, { headers: mcp })
  const { name: saved, description } = (await current.json()).data.goal
  expect(JSON.stringify({ payload, saved, description }, null, 2) + '\n').toMatchSnapshot('goal-edit-restore-name.json')
})

test('轻量目标在详情记录成果，近期重点与长期优先级分别读回', async ({ page, service }, info) => {
  const { data } = await goalTestSession(page, service)
  const { report, learning } = await withGoalMcp(service.home, async call => {
    const { data: report } = await call('create_goal', {
      name: '交付报告', priority: 'LOW', expectedOutcome: '提交五章报告',
      tasks: [{ clientRef: 'report', name: '交付报告', attribution: {} }],
    })
    const { data: learning } = await call('create_goal', { name: '持续阅读', nature: 'ONGOING', recentFocus: true })
    return { report: report.goal.goal, learning: learning.goal.goal }
  })
  const goalId = report.goalId
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/goals/' + goalId)
  const edit = page.getByRole('button', { name: '编辑目标属性', exact: true })
  const editor = page.getByRole('dialog', { name: '编辑目标属性', exact: true })
  await edit.click()
  await editor.getByLabel('目标性质').selectOption('OUTCOME')
  await editor.getByLabel('实际进展').fill('五章已有两章定稿（40%）')
  await editor.getByLabel('近期重点').selectOption('true')
  const editorOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  await editor.getByRole('button', { name: '保存', exact: true }).click()
  await editor.waitFor({ state: 'hidden' })
  const note = await page.getByText('五章已有两章定稿（40%）', { exact: true }).textContent()
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  const detailOverflow = await overflow()
  const details = await page.getByRole('heading', { name: '交付报告', exact: true }).locator('..').innerText()
  await page.screenshot({ path: info.outputPath('目标详情-实际进展.png') })
  await page.getByRole('link', { name: '返回目标列表' }).click()
  const list = page.getByRole('region', { name: '目标列表' })
  await list.getByRole('link', { name: '交付报告', exact: true }).waitFor()
  const listText = await list.getByRole('list').innerText()
  const listOverflow = await overflow()
  await page.screenshot({ path: info.outputPath('目标列表-近期重点.png') })
  const result = await withGoalMcp(service.home, async call => {
    const { goal, progress, phases } = await call('get_goal_detail', { goalId })
    const focused = (await call('list_goals', {})).items
      .map(({ name, priority, recentFocus }: { name: string; priority: string; recentFocus: boolean }) => [name, priority, recentFocus])
      .sort(([left]: string[], [right]: string[]) => left.localeCompare(right, 'zh-CN'))
    const { data: { goal: updated } } = await call('update_goal', { goalId, nature: 'ONGOING' })
    const path = '/goals/' + goalId
    const { previewBasis } = await data('POST', path + '/pause/preview', { baseVersion: updated.version })
    const { goal: paused } = await data('POST', path + '/pause', { baseVersion: updated.version, previewBasis })
    const { data: { goal: cleared } } = await call('update_goal', { goalId, nature: null, progressNote: null, recentFocus: false })
    const { goal: stillActive } = await call('get_goal_detail', { goalId: learning.goalId })
    const { data: phase } = await call('create_phase', { goalId: learning.goalId, baseVersion: stillActive.version, name: '阅读并整理主题' })
    const expanded = await data('GET', '/goals/' + learning.goalId)
    return {
      recorded: [goal.nature, goal.progressNote, goal.priority, goal.recentFocus, goal.status],
      expectedOutcome: goal.expectedOutcome,
      updatedNature: updated.nature, paused: [paused.status, paused.recentFocus],
      cleared: [cleared.nature, cleared.progressNote, cleared.recentFocus],
      openGoals: focused, phases: phases.length, tasks: progress.tasks,
      investment: progress.totalInvestmentSeconds,
      expanded: [stillActive.status, expanded.phases.find((row: { phaseId: string }) => row.phaseId === phase.phaseId)?.name],
    }
  })
  const initial = [report.nature, report.deadlineDate, report.completionCriteria, learning.nature, learning.recentFocus]
  expect(JSON.stringify({ initial, note, details, listText, overflow: { editor: editorOverflow, detail: detailOverflow, list: listOverflow }, ...result }, null, 2) + '\n').toMatchSnapshot('goal-lightweight-browser.json')
})


for (const entity of ['GOAL', 'TASK'] as const) {
  test(`${entity === 'GOAL' ? '目标' : '任务'}字段读回完成前切换规划空间时保留待核实输入`, async ({ page, service }) => {
    const { createGoal, createTask, data, web } = await goalTestSession(page, service)
    const isGoal = entity === 'GOAL'
    const id = isGoal ? (await createGoal({ name: '原空间目标' })).goal.goal.goalId
      : await createTask({ name: '原空间任务' })
    const path = (isGoal ? '/goals/' : '/tasks/') + id
    const draft = isGoal ? '目标改稿' : '任务改稿'
    const editTitle = isGoal ? '编辑目标属性' : '编辑任务属性'
    await page.goto(service.url + path)
    if (!isGoal) await page.getByLabel('更多任务信息', { exact: true }).click()
    await page.getByRole('button', { name: editTitle, exact: true }).click()
    const editor = page.getByRole('dialog', { name: editTitle, exact: true })
    const name = editor.getByLabel('名称', { exact: true })
    await name.fill(draft)
    // 固定正常返回的旧进程健康响应，单独控制两次规划空间核对之间的实际换库。
    const health = await (await page.request.get(service.url + '/api/health')).json()
    await page.route(service.url + '/api/health', route => route.fulfill({ json: health }))
    const original = await service.readWorkspace()
    const writes: number[] = []
    let historyFromOriginal = false
    await page.route(service.url + '/api' + path + (isGoal ? '' : '/details'), async route => {
      if (route.request().method() !== 'PATCH') return route.continue()
      const response = await route.fetch()
      writes.push(response.status())
      if (!response.ok()) throw new Error(await response.text())
      await route.abort('connectionreset')
    })
    await page.route(service.url + '/api/history/' + entity + '/' + id, async route => {
      const history = await data('GET', '/history/' + entity + '/' + id)
      await data('POST', '/settings/planning-space/relocation', {
        mode: 'NEW', directory: join(service.userHome, 'space-after-history'), deleteOldDirectory: false,
      })
      await service.restartInitialized()
      historyFromOriginal = true
      await route.fulfill({ json: { code: 'SUCCESS', message: '成功', data: history } })
    }, { times: 1 })
    await editor.getByRole('button', { name: '保存', exact: true }).click()
    const recovery = isGoal ? page.getByRole('dialog', { name: '保存结果待核实', exact: true }) : editor
    const block = recovery.getByText(isGoal ? '读回失败。请恢复连接后重新读取。' : '暂时无法读取当前任务。', { exact: true })
    const accepted = isGoal ? recovery.getByRole('button', { name: '继续编辑', exact: true })
      : editor.getByText('当前字段已符合本次修改。仅凭当前值无法确认原请求。', { exact: true })
    await Promise.race([block.waitFor(), accepted.waitFor()])
    const nextSpace = await service.readWorkspace()
    const newDetail = await page.request.get(service.url + '/api' + path, { headers: web })
    const nameVisible = await name.isVisible()
    expect(JSON.stringify({
      writes, originalHistory: historyFromOriginal, actualSwitch: nextSpace.database.path !== original.database.path,
      visibleDraft: nameVisible ? await name.inputValue() : null,
      blocked: await block.isVisible(), offeredLatestRead: await recovery.getByRole('button', {
        name: '读取最新结果', exact: true,
      }).isVisible(), acceptedNewEvidence: await accepted.isVisible(), newSpaceDetail: newDetail.status(),
    }, null, 2) + '\n').toMatchSnapshot(entity.toLowerCase() + '-edit-cross-space-read-back.json')
  })
}
