import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Page } from '@playwright/test'
import type { DraftVO, SchedulingConflictVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO, WeekTemplatePreviewVO } from '../src/features/schedule/types/schedule'
import { test } from './isolated-server'
import { pixelCalibration, variantEvidence } from './visual-evidence'

const date = '2026-11-17'
const draftPath = '/days/' + date + '/draft'
const range = (start: string, end: string) => ({ start: { local: date + 'T' + start }, end: { local: date + 'T' + end } })

async function session(page: Page, service: {
  url: string; workspace: string; mcpToken: () => Promise<string>; setClock: (instant: string) => Promise<void>;
}) {
  await service.setClock('2026-11-16T13:10:00Z')
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL('**/day/2026-11-16')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')
  if (csrf == null) throw new Error('浏览器没有取得 CSRF Cookie')
  const web = {
    Origin: service.url, 'Sec-Fetch-Site': 'same-origin',
    'X-XSRF-TOKEN': decodeURIComponent(csrf.value),
  }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function send(method: string, path: string, data?: object, bearer = false) {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { ...(bearer ? mcp : web), 'Idempotency-Key': randomUUID() }, data,
    })
    return { status: response.status(), body: await response.json() }
  }
  async function read<T>(method: string, path: string, input?: object, bearer = false): Promise<T> {
    const { status, body } = await send(method, path, input, bearer)
    if (status >= 400) throw new Error(method + ' ' + path + ' ' + JSON.stringify(body))
    return body.data
  }
  const tags = await read<ActivityTagListVO>('GET', '/activity-tags')
  const study = tags.items.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  const practice = tags.items.find(tag => tag.builtinCode === 'PRACTICE')!.activityTagId
  const task = (name: string, input: object = {}) => read<{ taskId: string }>('POST', '/tasks', {
    name, activityTagId: study, ...input,
  }, true).then(row => row.taskId)
  const item = (taskId: string, start = '09:30', end = '11:00') => ({
    kind: 'TASK', taskId, activityTagId: study, aiReason: null, timeRange: range(start, end),
  })
  const replace = (items: ReturnType<typeof item>[], draft?: DraftVO, unscheduledTasks: object[] = []) =>
    send('PUT', draftPath, {
      draftId: draft?.draftId ?? null, baseDraftVersion: draft?.draftVersion ?? null, aiSummary: null, items, unscheduledTasks,
    }, true)
  return { send, read, task, item, replace, study, practice }
}

function conflicts(values: SchedulingConflictVO[]) {
  return values.map(value => value.type === 'NOT_SCHEDULABLE'
    ? [value.type, value.notSchedulable?.reason, value.notSchedulable?.changedAt]
    : [value.type, value.dependency?.taskName, value.dependency?.predecessorCancelled])
}

test('真实 HTTP 读写任务草稿并根据实际前置状态校验排程', async ({ page, service }) => {
  const { send, read, task, item, replace, study } = await session(page, service)
  const slots = Array.from({ length: 7 }, (_, index) => ({
    weekday: index + 1, start: '04:00', end: '04:00', activityTagId: study, activityName: null, fixedOccupied: false,
  }))
  const template = {
    baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null, effectiveFromDate: date, slots,
  }
  const preview = await read<WeekTemplatePreviewVO>('POST', '/schedule/week-template/preview', template)
  await read('PUT', '/schedule/week-template', { ...template, previewBasis: preview.previewBasis })
  const independent = await task('可排程任务')
  const prerequisite = await task('前置')
  const downstream = await task('后续', { dependencies: [{ dependsOnTaskId: prerequisite }] })
  const paused = await task('暂停的父任务')
  const pausedChild = await task('暂停任务的子任务', { parentTaskId: paused })
  const cancelled = await task('取消的父任务')
  const cancelledChild = await task('取消任务的子任务', { parentTaskId: cancelled })
  const completed = await task('已完成任务')
  const goalId = (await read<{ goal: { goal: { goalId: string } } }>('POST', '/goals', { name: '暂停的目标' }, true)).goal.goal.goalId
  const attached = await task('目标暂停的任务', { attributions: [{ goalId }] })
  await read('POST', '/tasks/' + paused + '/pause', { baseVersion: 0 }, true)
  await read('POST', '/tasks/' + cancelled + '/cancel', { baseVersion: 0 }, true)
  const pause = await read<{ previewBasis: string }>('POST', '/goals/' + goalId + '/pause/preview', { baseVersion: 0 })
  await read('POST', '/goals/' + goalId + '/pause', { baseVersion: 0, previewBasis: pause.previewBasis })
  // 任务完成入口由票 11 交付。直接设置这个隔离数据库的已完成事实。
  function actualCompletion(taskId: string) {
    const db = new DatabaseSync(databasePath)
    db.prepare("UPDATE task SET status = 'COMPLETED', completed_at = ?, completed_business_date = ? WHERE id = ?")
      .run(Date.parse('2026-11-16T13:10:00Z'), '2026-11-16', BigInt(taskId))
    db.close()
  }
  const initial = await replace([item(independent)])
  const databasePath = (await service.readWorkspace()).database.path
  const fixture = new DatabaseSync(databasePath)
  fixture.exec(`INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
    SELECT '2026-11-16', start_at - 86400000, start_at, zone_id, boundary_time, day_boundary_setting_id
    FROM business_day WHERE business_date = '2026-11-17'
    AND NOT EXISTS (SELECT 1 FROM business_day WHERE business_date = '2026-11-16')`)
  fixture.close()
  actualCompletion(completed)
  const initialRead = await read<DraftVO>('GET', draftPath, undefined, true)
  const repeated = await replace([item(independent)], initialRead)
  const draft = repeated.body.data as DraftVO
  const rejected = []
  for (const id of [paused, cancelled, completed, pausedChild, cancelledChild, attached]) {
    const rejectedStatus = await replace([item(id)], draft)
    rejected.push([rejectedStatus.status, rejectedStatus.body.code, conflicts(rejectedStatus.body.schedulingConflicts)])
  }
  const dependent = await replace([item(prerequisite), item(downstream, '11:10', '12:00')], draft)
  const shortBreak = await replace([item(prerequisite), item(independent, '11:05', '12:00')], draft)
  const itemsPath = '/drafts/' + draft.draftId + '/items'
  const { aiReason: _reason, ...downstreamItem } = item(downstream)
  const added = await send('POST', itemsPath, { ...downstreamItem, timeRange: range('11:10', '12:00'), baseDraftVersion: draft.draftVersion })
  const saved = added.body.data as DraftVO
  const downstreamPath = itemsPath + '/' + saved.items.find(row => row.task?.taskId === downstream)!.planItemId
  const cancelledPrerequisite = await send('POST', '/tasks/' + prerequisite + '/cancel', { baseVersion: 0 }, true)
  const edited = await send('PATCH', downstreamPath, { baseDraftVersion: saved.draftVersion, timeRange: range('11:20', '12:00') })
  const cancelledRead = await read<DraftVO>('GET', draftPath, undefined, true)
  await page.goto(service.url + '/day/' + date + '/draft')
  const dependencyLabel = await page.getByText('排程冲突：依赖不满足（前置已取消）', { exact: true }).textContent()
  await read('POST', '/tasks/' + prerequisite + '/restore', { baseVersion: 1 }, true)
  actualCompletion(prerequisite)
  const satisfied = await read<DraftVO>('GET', draftPath, undefined, true)
  const pausedEdit = await send('PATCH', downstreamPath, {
    baseDraftVersion: satisfied.draftVersion, taskId: paused,
  })
  const pausedDraft = pausedEdit.body.data as DraftVO
  await page.goto(service.url + '/day/' + date + '/draft')
  const reason = await page.getByText('排程冲突：不可排程（任务已暂停）', { exact: true }).textContent()
  await page.getByRole('button', { name: '修改暂停的父任务', exact: true }).click()
  const edit = page.getByRole('dialog', { name: '编辑计划项' })
  await edit.getByRole('combobox', { name: '关联任务', exact: true }).locator('option[value="' + downstream + '"]').waitFor({ state: 'attached' })
  await edit.getByRole('combobox', { name: '关联任务', exact: true }).selectOption(downstream)
  await edit.getByRole('button', { name: '保存', exact: true }).click()
  await edit.waitFor({ state: 'hidden' })
  const updated = await read<DraftVO>('GET', draftPath, undefined, true)
  const accepted = await replace([item(downstream)], updated)
  expect(JSON.stringify({
    initial: [initial.status, repeated.status, initialRead.items[0].kind, initialRead.items[0].title,
      initialRead.items[0].task?.goalPath, conflicts(initialRead.schedulingConflicts)],
    rejected,
    dependent: [dependent.status, dependent.body.code, conflicts(dependent.body.schedulingConflicts)],
    shortBreak: [shortBreak.status, shortBreak.body.code, shortBreak.body.schedulingConflicts[0].missingBreak],
    webSaved: [added.status, conflicts(saved.schedulingConflicts)],
    webEdited: [cancelledPrerequisite.status, edited.status, cancelledRead.draftVersion, conflicts(cancelledRead.schedulingConflicts), dependencyLabel],
    completedPrerequisite: [conflicts(satisfied.schedulingConflicts), accepted.status],
    relinked: [pausedEdit.status, conflicts(pausedDraft.schedulingConflicts), reason, updated.items[1].title],
  }, null, 2) + '\n').toMatchSnapshot('draft-task-http.json')
})

test('未配置作息仍可在草稿加入两项任务并显示发布阻断', async ({ page, service }, info) => {
  const { read, task, replace, practice } = await session(page, service)
  const goal = await read<{ goal: { goal: { goalId: string } }; idMappings: { clientRef: string; id: string }[] }>(
    'POST', '/goals', {
      name: 'Java 后端', phases: [{ clientRef: 'project', name: '项目实践' }, { clientRef: 'prep', name: '面试准备' }],
    }, true)
  const phase = (key: string) => goal.idMappings.find(row => row.clientRef === key)!.id
  const goalId = goal.goal.goal.goalId
  const first = await task('实现订单查询接口', { attributions: [{ goalId, phaseId: phase('project') }], activityTagId: practice })
  const second = await task('刷 MySQL 面试题', { attributions: [{ goalId, phaseId: phase('prep') }] })
  const switchProposal = await read<{ pendingChangeId: string }>('POST', '/goals/' + goalId + '/phase-switches', {
    baseVersion: 0, startPhaseIds: [phase('project'), phase('prep')], completePhaseIds: [],
  }, true)
  await read('POST', '/pending-changes/' + switchProposal.pendingChangeId + '/confirm')
  const omitted = await Promise.all(['算法练习：二叉树遍历', '编写订单服务单元测试', 'Docker 入门：网络与数据卷'].map(name => task(name)))
  const created = await replace([], undefined, omitted.map(taskId => ({ taskId, reason: '作息未配置' })))
  if (created.status !== 201) throw new Error(JSON.stringify(created.body))
  await service.setClock('2026-11-16T13:11:00Z')
  await page.goto(service.url + '/day/' + date + '/draft')
  for (const row of [
    { id: first, title: '实现订单查询接口', start: '09:30', end: '11:00' },
    { id: second, title: '刷 MySQL 面试题', start: '11:10', end: '12:00' },
  ]) {
    await page.getByRole('button', { name: '新增计划项', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '新增计划项' })
    await dialog.getByRole('combobox', { name: '任务', exact: true }).locator('option[value="' + row.id + '"]').waitFor({ state: 'attached' })
    await dialog.getByRole('combobox', { name: '任务', exact: true }).selectOption(row.id)
    await dialog.getByLabel('开始时刻').fill(date + 'T' + row.start)
    await dialog.getByLabel('结束时刻').fill(date + 'T' + row.end)
    await dialog.getByRole('button', { name: '新增', exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: row.title, exact: true }).waitFor()
  }
  const sample = []
  const formal = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    const folder = viewport.width === 1440 ? 'candidate' : 'narrow-candidate'
    const board = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder
      + '/day-draft_变体_作息未配置.png', import.meta.url))
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const screen = await page.screenshot({ animations: 'disabled' })
    const repeated = await page.screenshot({ animations: 'disabled' })
    const label = '草稿作息未配置-' + viewport.width
    await variantEvidence(info, label, screen, board)
    const belowHeader = await variantEvidence(info, label + '-内容', screen, board, { top: 56 })
    const calibration = await pixelCalibration(info, screen, repeated, {
      board: '作息未配置草稿', width: viewport.width, toleratedPixels: 7000, shiftPixels: 4, top: 56, reference: board,
    })
    formal.push({ width: viewport.width, bodyWithinBoardTolerance: belowHeader.differingPixels <= 7000 })
    sample.push({
      viewport,
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ...calibration,
      blocked: await page.getByRole('button', { name: '发布为正式计划', exact: true }).isDisabled(),
      items: await page.locator('.day-item-title').allTextContents(),
      goalPaths: await page.locator('.day-item-title + small').allTextContents(),
      conflicts: await page.locator('.draft-item-scheduling').allTextContents(),
      unscheduled: await page.getByText('未安排的任务（3）', { exact: true }).textContent(),
    })
  }
  expect(JSON.stringify(sample, null, 2) + '\n').toMatchSnapshot('draft-task-unconfigured.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal)).toMatchInlineSnapshot(`"[{"width":1440,"bodyWithinBoardTolerance":true},{"width":1366,"bodyWithinBoardTolerance":true}]"`)
  }
})
