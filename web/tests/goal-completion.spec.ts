import { DatabaseSync } from 'node:sqlite'
import { expect, type Page, type TestInfo } from '@playwright/test'
import { test } from './isolated-server'
import { goalTestSession, seedGoalDetailBoard } from './goal-detail-fixture'

test.use({ initialClock: '2026-10-29T13:30:00Z' })

function outcome({ status, body }: Awaited<ReturnType<Awaited<ReturnType<typeof goalTestSession>>['request']>>) {
  return [status, body.code, body.data?.status ?? null]
}

test('目标完成按实际影响复验范围，保留下级状态和待确认变更', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z')
  const { request, data, mcp, createGoal, createTask, preview, complete } = await goalTestSession(page, service)
  const created = await createGoal({
    name: 'Java 后端',
    phases: [{ clientRef: 'practice', name: '项目实践' }],
    milestones: [{ clientRef: 'order', name: '完成订单服务', phaseRef: 'practice', expectedDate: '2026-12-02',
      conditions: [{ content: '提交订单服务的测试报告' }] }],
  })
  const goalId = created.goal.goal.goalId
  const milestoneId = created.idMappings.find((entry: { clientRef: string }) => entry.clientRef === 'order').id
  const phaseId = created.idMappings.find((entry: { clientRef: string }) => entry.clientRef === 'practice').id
  const path = '/goals/' + goalId
  const task = (id: string) => '/tasks/' + id
  const related = [{ goalId, milestoneId }]
  const first = await createTask({ name: '编写订单服务单元测试', attributions: related })
  const cancelled = await createTask({ name: '整理淘汰方案', attributions: [{ goalId }] })
  const secondGoal = (await createGoal({ name: '工程训练' })).goal.goal.goalId
  const retained = await createTask({ name: '整理面试笔记', attributions: [...related, { goalId: secondGoal }] })
  const child = await createTask({ name: '二叉树遍历', parentTaskId: retained })
  const proposal = await data('POST', path + '/phase-switches', { baseVersion: 0, startPhaseIds: [phaseId], completePhaseIds: [] }, mcp)
  await data('POST', '/pending-changes/' + proposal.pendingChangeId + '/confirm')
  const delay = await data('PATCH', '/milestones/' + milestoneId, { baseVersion: 0, expectedDate: '2026-12-08' }, mcp)
  const readGoal = () => data('GET', path)
  const version = (await readGoal()).goal.version as number
  const db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  const counts = () => db.prepare('SELECT (SELECT count(*) FROM operation_record) AS operations, (SELECT count(*) FROM field_revision) AS revisions').get()!
  const before = counts()
  const firstPreview = await preview(path, version)
  const after = counts()
  const completeFirst = await preview(task(first), 0)
  await data('POST', task(first) + '/complete', { baseVersion: 0, previewBasis: completeFirst.previewBasis })
  const reject = async (base: number, basis: string) =>
    [outcome(await complete(path, base, basis)), (await readGoal()).goal.status]
  const staleCompleted = await reject(version, firstPreview.previewBasis)
  const secondPreview = await preview(path, version)
  await data('POST', task(cancelled) + '/cancel', { baseVersion: 0 })
  const staleCancelled = await reject(version, secondPreview.previewBasis)
  const thirdPreview = await preview(path, version)
  const extra = await createTask({ name: '新增归属事项', attributions: [{ goalId }] })
  const staleAdded = await reject(version, thirdPreview.previewBasis)
  const fourthPreview = await preview(path, version)
  await data('PUT', task(extra) + '/attributions', { baseVersion: 0, attributions: [{ goalId: secondGoal }] }, mcp)
  const staleRemoved = await reject(version, fourthPreview.previewBasis)
  const fifthPreview = await preview(path, version)
  await data('PATCH', path, { baseVersion: version, description: '更新目标说明' })
  const staleTarget = await reject(version, fifthPreview.previewBasis)
  const staleTargetWithCurrentVersion = await reject(version + 1, fifthPreview.previewBasis)

  await data('POST', task(first) + '/archive', { baseVersion: 1 })
  await data('POST', task(cancelled) + '/archive', { baseVersion: 1 })
  const pause = await data('POST', path + '/pause/preview', { baseVersion: version + 1 })
  const paused = await data('POST', path + '/pause', { baseVersion: version + 1, previewBasis: pause.previewBasis })
  const current = paused.goal.version
  const valid = await preview(path, current)
  await data('PATCH', task(retained) + '/details', { baseVersion: 0, estimatedMinutes: 45 })
  const estimatedMinutes = (await data('GET', task(retained))).task.estimatedMinutes
  const confirmed = await complete(path, current, valid.previewBasis, 'confirm-goal')
  const completed = await readGoal()
  const lockedCriteria = await request('PATCH', path, {
    baseVersion: completed.goal.version, completionCriteria: '录用通知已书面确认',
  })
  const archived = await data('POST', path + '/archive', { baseVersion: completed.goal.version })
  const blocked = await request('POST', path + '/undo-completion', { baseVersion: archived.version })
  const unarchived = await data('POST', path + '/unarchive', { baseVersion: archived.version })
  const undone = await data('POST', path + '/undo-completion', { baseVersion: unarchived.version })
  const corrected = await data('PATCH', path, { baseVersion: undone.version, completionCriteria: '录用通知已书面确认' })
  const replay = await complete(path, current, valid.previewBasis, 'confirm-goal')
  const revisions = db.prepare(`SELECT o.operation_type AS operation, f.old_value AS before, f.new_value AS after
    FROM field_revision f JOIN operation_record o ON o.id = f.operation_id
    WHERE o.operation_type IN ('COMPLETE_GOAL','UNDO_GOAL_COMPLETION') ORDER BY o.id`).all()
  db.close()
  const observed = {
    preview: {
      openMilestones: firstPreview.openMilestones.map(item => item.name),
      activePhases: firstPreview.activePhases.map(item => item.name),
      todoTasks: firstPreview.todoTasks.map(item => item.name),
      operationDelta: Number(after.operations) - Number(before.operations),
      revisionDelta: Number(after.revisions) - Number(before.revisions),
    },
    stale: { completed: staleCompleted, cancelled: staleCancelled, added: staleAdded, removed: staleRemoved,
      target: staleTarget, targetWithCurrentVersion: staleTargetWithCurrentVersion },
    complete: { estimatedMinutes, response: outcome(confirmed) },
    criteria: {
      locked: [lockedCriteria.status, lockedCriteria.body.code, lockedCriteria.body.lockedFields],
      afterUndo: corrected.goal.completionCriteria,
    },
    lowerStates: [completed.phases[0].status, completed.milestones[0].status,
      completed.milestones[0].evidenceSummary,
      (await data('GET', task(retained))).task.status, (await data('GET', task(child))).task.status,
      (await data('GET', '/pending-changes/' + delay.pendingChange.pendingChangeId)).status],
    progress: [completed.progress.tasks, (await data('GET', '/goals/' + secondGoal)).progress.tasks],
    archived: [archived.allowedActions, outcome(blocked)],
    undo: [undone.status, (await readGoal()).goal.status],
    replay: outcome(replay),
    revisions,
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-completion-http.json')
})

test('完成、预览与撤销入口仅接收 Web 凭据', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z')
  const { request, mcp, web, createGoal, preview, complete } = await goalTestSession(page, service)
  const path = '/goals/' + (await createGoal({ name: '确认渠道' })).goal.goal.goalId
  const previewBasis = (await preview(path, 0)).previewBasis
  const channels = []
  for (const [action, body] of [
    ['complete/preview', { baseVersion: 0 }],
    ['complete', { baseVersion: 0, previewBasis }],
    ['undo-completion', { baseVersion: 1 }],
  ] as const) {
    const entries = []
    for (const headers of [mcp, { Authorization: 'Bearer invalid' }, {}, { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' }]) {
      entries.push(outcome(await request('POST', path + '/' + action, body, headers)).slice(0, 2))
    }
    channels.push([action, ...entries])
  }
  const confirmed = await complete(path, 0, previewBasis)
  const undone = await request('POST', path + '/undo-completion', { baseVersion: 1 }, web)
  expect(JSON.stringify({ channels, confirmed: outcome(confirmed), undone: outcome(undone) }, null, 2) + '\n')
    .toMatchSnapshot('goal-completion-channels.json')
})

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]

async function captureCompletionState(page: Page, info: TestInfo, state: string) {
  const measurements = []
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const overflow = await page.evaluate(() => [
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ...Array.from(document.querySelectorAll('[role="dialog"]')).map(node => node.scrollWidth - node.clientWidth),
    ])
    measurements.push({ state, width: viewport.width, overflow })
    const image = await page.screenshot({ animations: 'disabled', path: info.outputPath(state + '-' + viewport.width + '.png') })
    await info.attach(state + '-' + viewport.width, { body: image, contentType: 'image/png' })
  }
  return measurements
}

test('没有未结束的关联对象时只需核对完成标准', async ({ page, service }, info) => {
  const { createGoal } = await goalTestSession(page, service)
  const { goalId } = (await createGoal({ name: '值班交接', completionCriteria: '交接清单逐项复核' })).goal.goal
  await page.goto(service.url + '/goals/' + goalId)
  await page.getByRole('button', { name: '目标更多操作' }).click()
  await page.getByRole('menuitem', { name: '确认目标完成' }).click()
  const dialog = page.getByRole('dialog', { name: '确认完成「值班交接」？' })
  await dialog.getByRole('button', { name: '确认完成' }).click({ trial: true })
  const content = (await dialog.innerText()).replace(/\n+/g, '\n')
  const layout = await captureCompletionState(page, info, 'S20')
  await expect(JSON.stringify({ content, layout }, null, 2) + '\n').toMatchSnapshot('goal-completion-compact.json')
})

test('从目标详情核对影响、刷新过期预览、确认完成并撤销', async ({ page, service }, info) => {
  const { goalPath, createTask, goalId } = await seedGoalDetailBoard(page, service, true)
  await page.goto(service.url + goalPath)
  const header = page.getByRole('heading', { name: 'Java 后端', exact: true })
  const menu = page.getByRole('button', { name: '目标更多操作', exact: true })
  const dialog = page.getByRole('dialog', { name: '确认完成「Java 后端」？' })
  const taskRow = (count: number) => dialog.getByRole('button', { name: '保留待办状态的任务 ' + count + ' 项' })
  const openConfirmation = async () => {
    await menu.click()
    await page.getByRole('menuitem', { name: '确认目标完成' }).click()
    await taskRow(9).waitFor()
  }
  const focusedControl = () => page.evaluate(() =>
    document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent)
  await openConfirmation()
  const initialFocus = await focusedControl()
  const collapsed = {
    rows: await dialog.getByRole('button', { name: /^保留/ }).allTextContents(),
    lists: await dialog.getByRole('list').count(),
  }
  const summaryLayout = await captureCompletionState(page, info, 'S18')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await menu.and(page.locator(':focus')).waitFor()
  const returnedFocus = await focusedControl()
  await openConfirmation()

  const details = () => dialog.getByRole('listitem').allTextContents()
  await taskRow(9).press('Enter')
  const tasks = await details()
  const taskLayout = await captureCompletionState(page, info, 'S19')
  await taskRow(9).press('Space')
  const milestones = dialog.getByRole('button', { name: /^保留尚未达成的里程碑状态/ })
  await milestones.click()
  const milestoneNames = await details()
  await milestones.click()
  await dialog.getByRole('button', { name: /^保留进行中状态的阶段/ }).click()
  const phaseNames = await details()

  await createTask({ name: '新到的待办', attributions: [{ goalId }] })
  await dialog.getByRole('button', { name: '确认完成', exact: true }).click()
  const stale = {
    message: await dialog.getByRole('alert').textContent(),
    targetStatus: await page.locator('main[data-goal-status]').getAttribute('data-goal-status'),
    successCount: await page.getByRole('status').filter({ hasText: '已确认「Java 后端」完成' }).count(),
  }
  await dialog.getByRole('button', { name: '重新预览' }).click()
  const refreshed = await taskRow(10).textContent()
  await dialog.getByRole('button', { name: '确认完成', exact: true }).click()
  const completion = await page.getByRole('status').filter({ hasText: '已确认「Java 后端」完成' }).textContent()
  const completed = await page.locator('main[data-goal-status]').getAttribute('data-goal-status')
  const completedLayout = await captureCompletionState(page, info, 'S21')

  const summary = page.getByRole('region', { name: '说明与成果验收', exact: true })
  const criterion = summary.getByText('拿到至少一个 Java 后端岗位录用通知', { exact: true })
  const lock = summary.getByText('已锁定', { exact: true })
  await lock.waitFor()
  const locked = (await criterion.textContent()) + ' · ' + (await lock.textContent())

  const undo = page.getByRole('button', { name: '撤销完成', exact: true })
  await undo.click()
  const undoDialog = page.getByRole('dialog', { name: '撤销「Java 后端」的完成确认？' })
  const undoDescription = await undoDialog.locator('[data-slot="dialog-description"]').innerText()
  const undoLayout = await captureCompletionState(page, info, 'S22')
  await undoDialog.getByRole('button', { name: '撤销完成', exact: true }).click()
  const undone = await page.getByRole('status').filter({ hasText: '已撤销「Java 后端」的完成确认' }).textContent()
  const active = await page.locator('main[data-goal-status]').getAttribute('data-goal-status')
  await header.and(page.locator(':focus')).waitFor()
  const focusedAfterUndo = await focusedControl()
  const undoneLayout = await captureCompletionState(page, info, 'S23')
  await lock.waitFor({ state: 'detached' })
  const unlocked = await criterion.textContent()

  await page.getByRole('button', { name: '变更历史', exact: true }).click()
  const history = page.getByRole('dialog', { name: '变更历史' })
  await history.getByText('撤销目标完成「Java 后端」', { exact: true }).waitFor()
  const events = await history.getByText(/^(确认|撤销)目标完成「Java 后端」$/).allTextContents()
  const layout = [...summaryLayout, ...taskLayout, ...completedLayout, ...undoLayout, ...undoneLayout]
  await expect(JSON.stringify({ layout, initialFocus, returnedFocus, collapsed, tasks, milestoneNames, phaseNames, stale,
    refreshed, completed, completion, locked, undoDescription, active, undone, focusedAfterUndo, unlocked, events },
    null, 2) + '\n').toMatchSnapshot('goal-completion-browser.json')
})
