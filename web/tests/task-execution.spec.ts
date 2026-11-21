import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Page } from '@playwright/test'
import type { DayPlanVO, DraftVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO, WeekTemplatePreviewVO } from '../src/features/schedule/types/schedule'
import { test } from './isolated-server'
import { componentEvidence } from './visual-evidence'

const date = '2026-11-19'
const range = (day: string, from: string, to: string) => ({
  start: { local: day + 'T' + from }, end: { local: day + 'T' + to },
})

async function session(page: Page, service: {
  url: string; workspace: string; mcpToken: () => Promise<string>; setClock: (instant: string) => Promise<void>;
}, planDate = date) {
  const previous = new Date(Date.parse(planDate) - 86_400_000).toISOString().slice(0, 10)
  await service.setClock(previous + 'T13:30:00Z')
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL('**/day/' + previous)
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')
  if (!csrf) throw new Error('浏览器未取得 CSRF Cookie')
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function send(method: string, path: string, data?: object, bearer: boolean | 'invalid' = false) {
    const auth = bearer === 'invalid' ? { Authorization: 'Bearer invalid' } : bearer ? mcp : web
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { ...auth, 'Idempotency-Key': randomUUID() }, data,
    })
    const raw = await response.text()
    return { status: response.status(), body: JSON.parse(raw), bytes: Buffer.byteLength(raw) }
  }
  async function read<T>(method: string, path: string, data?: object, bearer = false): Promise<T> {
    const response = await send(method, path, data, bearer)
    if (response.status >= 400) throw new Error(method + ' ' + path + ' ' + JSON.stringify(response.body))
    return response.body.data
  }
  const tags = await read<ActivityTagListVO>('GET', '/activity-tags')
  const activityTagId = tags.items.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  const task = (name: string, input: object = {}) =>
    read<{ taskId: string }>('POST', '/tasks', { name, activityTagId, ...input }, true).then(row => row.taskId)
  async function publish(taskId: string) {
    const slots = Array.from({ length: 7 }, (_, index) => ({
      start: '04:00', end: '04:00', weekday: index + 1, fixedOccupied: false, activityName: null, activityTagId,
    }))
    const template = { baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
      effectiveFromDate: planDate, slots }
    const preview = await read<WeekTemplatePreviewVO>('POST', '/schedule/week-template/preview', template)
    await read('PUT', '/schedule/week-template', { ...template, previewBasis: preview.previewBasis })
    const draft = await read<DraftVO>('PUT', '/days/' + planDate + '/draft', {
      draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
      items: [{ kind: 'TASK', taskId, activityTagId, aiReason: null, timeRange: range(planDate, '09:00', '10:00') }],
    }, true)
    await read('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
    await service.setClock(planDate + 'T03:00:00Z')
    return draft.items[0].planItemId
  }
  return { send, read, task, publish, activityTagId }
}

test('TASK 快捷反馈的版本及作废状态约束互斥切换', async ({ page, service }) => {
  const { send, read, task, publish } = await session(page, service)
  const id = await publish(await task('互斥反馈任务'))
  const route = '/plan-items/' + id + '/quick-feedback'
  const initial = await send('POST', route, { kind: 'TIME_LONG', reasonableMinutes: 20 })
  if (!initial.body.data) throw new Error('创建反馈 HTTP ' + initial.status + ' ' + JSON.stringify(initial.body))
  const quickFeedbackId = initial.body.data.quickFeedbackId
  const feedback = '/quick-feedback/' + quickFeedbackId
  const current = () => read<DayPlanVO>('GET', '/days/' + date).then(day =>
    day.items[0].execution.quickFeedback.map(row => [row.kind, row.reasonableMinutes, row.version, row.voided]))
  await read('PATCH', feedback, { baseVersion: 0, reasonableMinutes: 25 })
  const replace = (baseVersion: number) => send('POST', route, {
    kind: 'TIME_SHORT', replaces: { quickFeedbackId, baseVersion },
  }).then(result => [result.status, result.body.code])
  const stale = [await replace(0), await current()]
  await read('POST', feedback + '/void', { baseVersion: 1 })
  const voided = [await replace(2), await current()]
  await read('POST', feedback + '/restore', { baseVersion: 2 })
  const switched = [await replace(3), (await current()).sort()]
  const later = await read<import('../src/features/execution/types/execution').QuickFeedbackVO>(
    'POST', route, { kind: 'NOT_NOW', reconsiderDate: '2026-11-20' })
  const moved = await read<import('../src/features/execution/types/execution').QuickFeedbackVO>(
    'PATCH', '/quick-feedback/' + later.quickFeedbackId, { baseVersion: later.version, reconsiderDate: '2026-11-21' })
  expect(JSON.stringify({ initial: [initial.status, initial.body.data.kind], stale, voided, switched, dates: [later.reconsiderDate, moved.reconsiderDate] }, null, 2) + '\n')
    .toMatchSnapshot('task-feedback-switch.json')
})

test('真实计时和关联活动派生父子开始状态，详情仅返回最近七个事实日', async ({ page, service }, info) => {
  const { send, read, task, publish, activityTagId } = await session(page, service)
  const parent = await task('投入汇总', { estimatedMinutes: 240 })
  const child = await task('子任务投入', { parentTaskId: parent })
  const planItemId = await publish(child)
  const projectTasks = async () => {
    const rows = await read<{ items: { name: string }[] }>('GET', '/tasks?started=STARTED')
    return rows.items.map(value => value.name).sort()
  }
  const detail = (id: string) => read<import('../src/features/task/types/task').TaskDetail>('GET', '/tasks/' + id)
  const readStarts = async () => [(await detail(parent)).started, (await detail(child)).started, await projectTasks()]
  const before = await readStarts()
  const timer = await read<import('../src/features/execution/types/execution').ExecutionSegmentVO>(
    'POST', '/plan-items/' + planItemId + '/timer', { baseVersion: 0 })
  const running = await readStarts()
  await service.setClock('2026-11-19T03:30:00Z')
  const stopped = await read<import('../src/features/execution/types/execution').ExecutionSegmentVO>(
    'POST', '/execution-segments/' + timer.segmentId + '/stop', { baseVersion: timer.version })
  await read('POST', '/execution-segments/' + stopped.segmentId + '/void', { baseVersion: stopped.version })
  const stateOnly = await readStarts()
  const day = await read<DayPlanVO>('GET', '/days/' + date)
  await read('POST', '/plan-items/' + planItemId + '/execution/status', {
    baseVersion: day.items[0].execution.version, status: 'NOT_STARTED',
  })
  const reset = await readStarts()

  const activity = (businessDate: string, from: string, to: string, taskId: string) =>
    read<import('../src/features/execution/types/execution').UnplannedActivityVO>(
      'POST', '/days/' + businessDate + '/unplanned-activities',
      { name: '实际投入', activityTagId, taskId, timeRange: range(businessDate, from, to) })
  for (const [index, businessDate] of ['10', '11', '12', '13', '14', '15', '16', '17', '18'].entries()) {
    const record = await activity('2026-11-' + businessDate, '10:00', '10:10', parent)
    if (index === 0) {
      await read('PATCH', '/unplanned-activities/' + record.unplannedActivityId, {
        baseVersion: record.version, estimatedProgress: 40,
      })
    }
  }
  await activity('2026-11-18', '10:20', '10:30', parent)
  const childActivity = await activity('2026-11-15', '11:00', '11:40', child)
  const linked = await readStarts()
  const activityPath = '/unplanned-activities/' + childActivity.unplannedActivityId
  await read('PATCH', activityPath, { baseVersion: childActivity.version, taskId: null })
  const unlinked = await readStarts()
  await read('PATCH', activityPath, { baseVersion: childActivity.version + 1, taskId: child })
  const segment = childActivity.segments[0]
  await read('POST', '/execution-segments/' + segment.segmentId + '/void', { baseVersion: segment.version })
  const voided = await readStarts()
  await read('POST', '/plan-items/' + planItemId + '/execution-segments', {
    baseVersion: day.items[0].execution.version + 1, timeRange: range(date, '09:20', '09:30'),
  })
  const response = await send('GET', '/tasks/' + parent)
  const content = await detail(parent)
  await info.attach('任务详情真实响应字节量', { body: JSON.stringify({ http: response.status, bytes: response.bytes,
    days: content.recentExecutionDays.length }), contentType: 'application/json' })
  expect(JSON.stringify({
    timerOwner: timer.ownerName, before, running, stateOnly, reset, linked, unlinked, voided,
    activityTask: childActivity.task?.name,
    investment: content.investment,
    dates: content.recentExecutionDays.map(day => [day.businessDate, day.ownActualSeconds, day.entries.length]),
    count: content.executionDayCount, cursor: content.executionHistoryNextCursor,
    entryKeys: Object.keys(content.recentExecutionDays[0].entries[0]).sort(),
    planned: (await detail(child)).recentExecutionDays.map(day => [
      day.businessDate, day.entries.map(entry => [entry.kind, entry.actualSeconds, entry.executionStatus]),
    ]),
  }, null, 2) + '\n').toMatchSnapshot('task-execution-facts.json')
})

test('正式计划的任务反馈和活动关联能使用 Web 控件保存', async ({ page, service }) => {
  const { task, publish } = await session(page, service)
  const taskId = await task('可记录执行的任务')
  await publish(taskId)
  await page.goto(service.url + '/day/' + date)
  const timeLong = page.getByRole('checkbox', { name: '时间太长', exact: true })
  await timeLong.click()
  const extra = page.getByRole('button', { name: '附加信息', exact: true })
  await extra.click()
  const detail = page.getByRole('dialog', { name: '快捷反馈附加信息' })
  await detail.getByLabel('合理时长（分钟）').fill('35')
  await detail.getByRole('button', { name: '保存' }).click()
  await detail.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: '35 分钟' }).waitFor()
  await page.getByRole('checkbox', { name: '时间不够', exact: true }).click()
  const change = page.getByRole('dialog', { name: '替换快捷反馈' })
  const confirmation = await change.locator('p').first().innerText()
  await change.getByRole('button', { name: '确认替换' }).click()
  await change.waitFor({ state: 'hidden' })
  const feedback = [await timeLong.isChecked(), await page.getByRole('checkbox', { name: '时间不够' }).isChecked()]
  await page.getByRole('button', { name: '记录计划外活动' }).click()
  const create = page.getByRole('dialog', { name: '记录计划外活动' })
  await create.getByLabel('活动名称').fill('Web 关联活动')
  const linkedTask = create.getByRole('combobox', { name: '关联任务（选填）' })
  await linkedTask.selectOption(taskId)
  await create.getByRole('button', { name: '保存' }).click()
  await create.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Web 关联活动', exact: true }).click()
  const sidebar = page.locator('.day-sidebar')
  const link = sidebar.getByRole('link', { name: '可记录执行的任务', exact: true })
  const actual = {
    confirmation,
    feedback,
    activityLink: await link.innerText(),
    activityPath: (await link.getAttribute('href')) === '/tasks/' + taskId,
  }
  expect(JSON.stringify(actual, null, 2) + '\n').toMatchSnapshot('task-execution-browser.json')
})

test('组合完成绑定执行、任务与预览依据，活动继续使用任务完成接口', async ({ page, service }) => {
  const { send, read, task, publish, activityTagId } = await session(page, service)
  const parent = await task('组合完成', { needsReview: true })
  const child = await task('未完成子任务', { parentTaskId: parent })
  const itemId = await publish(parent)
  const route = '/plan-items/' + itemId
  const detail = (id: string) => read<import('../src/features/task/types/task').TaskDetail>('GET', '/tasks/' + id)
  const preview = () => read<{ previewBasis: string }>('POST', '/tasks/' + parent + '/complete/preview', { baseVersion: 0 })
  const item = () => read<DayPlanVO>('GET', '/days/' + date).then(day => day.items[0])
  await read('POST', route + '/execution/status', { baseVersion: 0, status: 'COMPLETED' })
  const onlyItem = [(await item()).execution.status, (await detail(parent)).task.status]
  const timer = await read<import('../src/features/execution/types/execution').ExecutionSegmentVO>(
    'POST', route + '/timer', { baseVersion: 1, resumeExecution: true })
  await service.setClock('2026-11-19T03:30:00Z')
  const original = await preview()
  const originalPayload = { baseVersion: 2, taskBaseVersion: 0, stopRunningSegmentId: timer.segmentId,
    taskPreviewBasis: original.previewBasis }
  const state = async () => {
    const plan = await item()
    const row = await detail(parent)
    return [plan.execution.status, plan.execution.version, plan.execution.segments[0].state, row.task.status,
      row.review.sequences.length]
  }
  const attempt = async (payload: object, bearer = false) => {
    const response = await send('POST', route + '/execution/complete-with-task', payload, bearer)
    return [response.status, response.body.code, await state()]
  }
  const { taskPreviewBasis: _, ...missing } = originalPayload
  const failures = {
    channel: await attempt(originalPayload, true),
    missing: await attempt(missing),
    execution: await attempt({ ...originalPayload, baseVersion: 1 }),
    task: await attempt({ ...originalPayload, taskBaseVersion: 1 }),
    timer: await attempt({ ...originalPayload, stopRunningSegmentId: '9999' }),
    noTimerBinding: await attempt({ ...originalPayload, stopRunningSegmentId: undefined }),
    malformed: await attempt({ ...originalPayload, taskPreviewBasis: 'not-a-preview' }),
  }
  await read('PATCH', '/tasks/' + child + '/details', { baseVersion: 0, estimatedMinutes: 20 })
  const basisUnchanged = (await preview()).previewBasis === original.previewBasis
  await read('PATCH', '/tasks/' + child + '/details', { baseVersion: 1, name: '变更后的未完成子任务' })
  const outdated = await attempt(originalPayload)
  await read('POST', '/tasks/' + parent + '/cancel', { baseVersion: 0 })
  const cannotComplete = await attempt({ ...originalPayload, taskBaseVersion: 1 })
  await read('POST', '/tasks/' + parent + '/restore', { baseVersion: 1 })
  const current = await read<{ previewBasis: string }>('POST', '/tasks/' + parent + '/complete/preview', { baseVersion: 2 })
  const complete = await read<{ planItem: DayPlanVO['items'][number]; task: { reviewSequenceStarted: boolean } }>(
    'POST', route + '/execution/complete-with-task',
    { ...originalPayload, taskBaseVersion: 2, taskPreviewBasis: current.previewBasis })
  const activityTask = await task('计划外活动任务')
  const activity = await read<import('../src/features/execution/types/execution').UnplannedActivityVO>(
    'POST', '/days/' + date + '/unplanned-activities', { taskId: activityTask, name: '关联任务', activityTagId })
  const activityPreview = await read<{ previewBasis: string }>('POST', '/tasks/' + activityTask + '/complete/preview', { baseVersion: 0 })
  await read('POST', '/tasks/' + activityTask + '/complete', { baseVersion: 0, previewBasis: activityPreview.previewBasis })
  const activityAfter = (await read<DayPlanVO>('GET', '/days/' + date)).unplannedActivities[0]
  expect(JSON.stringify({
    onlyItem, failures, basisUnchanged, outdated, cannotComplete, completed: [await state(), complete.planItem.execution.actualSeconds, complete.task.reviewSequenceStarted],
    activity: [activity.allowedActions.includes('COMPLETE_TASK'), (await detail(activityTask)).task.status,
      activityAfter.version, activityAfter.allowedActions.includes('COMPLETE_TASK')],
  }, null, 2) + '\n').toMatchSnapshot('task-completion-combo.json')
})

test('计划项确认弹层可只标记执行或同时完成任务，关闭还原焦点并防重', async ({ page, service }, info) => {
  const planDate = '2026-11-16'
  const { read, task, publish } = await session(page, service, planDate)
  const parent = await task('刷 MySQL 面试题', { completionCriteria: '能独立回答 30 道 MySQL 高频面试题，并整理成笔记', needsReview: true })
  await task('事务、锁与 MVCC（第 16–35 题）', { parentTaskId: parent })
  await task('SQL 优化与执行计划（第 36–50 题）', { parentTaskId: parent })
  await publish(parent)
  await page.goto(service.url + '/day/' + planDate)
  const status = page.getByRole('combobox', { name: '执行状态' })
  const dialog = page.getByRole('dialog', { name: '把「刷 MySQL 面试题」标为已完成' })
  const reference = await readFile(new URL('./expected/task-completion-dialog-board.png', import.meta.url))
  const boardRegion = { left: 0, top: 0, right: 472, bottom: 556 }
  // 沿用 day-plan 正式内容的像素上限；此确认内容有 556px 高。
  const dayPlanPixelLimit = 7_000
  const visual = []
  const formal = []
  for (const { width, height } of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize({ width, height })
    await status.focus()
    await status.selectOption('COMPLETED')
    await dialog.getByText('仍有未完成的子任务').waitFor()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const center = { left: (width - 472) / 2, top: (height - 556) / 2,
      right: (width + 472) / 2, bottom: (height + 556) / 2 }
    const evidence = await componentEvidence(info, '任务完成确认-' + width,
      await page.screenshot({ animations: 'disabled' }), reference, center, boardRegion)
    await dialog.evaluate(element => { element.style.translate = '4px 0' })
    try {
      const shifted = await componentEvidence(info, '任务完成确认-右移4px-' + width,
        await page.screenshot({ animations: 'disabled' }), reference, center, boardRegion)
      formal.push({ width, withinBoardTolerance: evidence.differingPixels <= dayPlanPixelLimit,
        deliberateShiftRejected: shifted.differingPixels > dayPlanPixelLimit })
    } finally {
      await dialog.evaluate(element => { element.style.removeProperty('translate') })
    }
    const impact = await dialog.getByText('确认后不会自动完成、取消或修改这些子任务。').innerText()
    const children = await dialog.getByRole('list', { name: '待办子任务' }).innerText()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    const focus = await status.evaluate(async trigger => {
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      return document.activeElement === trigger
    })
    visual.push({ width, height, impact, children, focus, overflow })
  }
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('task-completion-dialog-formal.json')
  }
  await status.selectOption('COMPLETED')
  await dialog.getByRole('button', { name: '确认', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  const afterOnly = await read<{ task: { status: string } }>('GET', '/tasks/' + parent)
  await Promise.all([
    page.waitForResponse(res => res.url().endsWith('/execution/status') && res.request().method() === 'POST'),
    status.selectOption('IN_PROGRESS'),
  ])
  await page.waitForFunction(() => document.querySelector<HTMLSelectElement>('[aria-label="执行状态"]')?.value === 'IN_PROGRESS')
  await status.selectOption('COMPLETED')
  await dialog.getByRole('radio', { name: /同时确认任务完成/ }).check()
  let submitted = 0
  let release = () => {}
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/execution/complete-with-task', async route => {
    submitted++
    await gate
    await route.continue()
  })
  await dialog.getByRole('button', { name: '确认', exact: true }).click()
  const busy = dialog.getByRole('button', { name: '提交中…' })
  await busy.waitFor()
  const savedLabel = await busy.isDisabled()
  await page.keyboard.press('Escape')
  const remainsOpen = await dialog.isVisible()
  release()
  await dialog.waitFor({ state: 'hidden' })
  const afterBoth = await read<{ task: { status: string } }>('GET', '/tasks/' + parent)
  expect(JSON.stringify({ visual, afterOnly: afterOnly.task.status,
    afterBoth: afterBoth.task.status, savedLabel, remainsOpen, submitted,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  }, null, 2) + '\n').toMatchSnapshot('task-completion-browser.json')
})

test('任务当前归属仅允许 MCP 修改，Web 显示新的继承归属', async ({ page, service }, info) => {
  const { send, read, task, activityTagId } = await session(page, service)
  type Goal = { goal: { goal: { goalId: string }; phases: { phaseId: string }[] } }
  const first = await read<Goal>('POST', '/goals', {
    name: '原有目标', phases: [{ clientRef: 'phase', name: '未开始阶段' }],
  }, true)
  const next = await read<{ goal: { goal: { goalId: string } } }>('POST', '/goals', { name: '继承目标' }, true)
  const moved = await task('可移动根任务', { attributions: [{ goalId: first.goal.goal.goalId }] })
  const child = await task('延续的子任务', { parentTaskId: moved })
  const parent = await task('新的父任务')
  const probe = await task('待排程路径')
  const phaseId = first.goal.phases[0].phaseId
  const invalid = await send('PUT', '/tasks/' + probe + '/attributions', {
    baseVersion: 0, attributions: [{ goalId: next.goal.goal.goalId, phaseId }],
  }, true)
  const valid = await send('PUT', '/tasks/' + probe + '/attributions', {
    baseVersion: 0, attributions: [{ goalId: first.goal.goal.goalId, phaseId }],
  }, true)
  const probeDetail = await read<import('../src/features/task/types/task').TaskDetail>('GET', '/tasks/' + probe)
  await service.setClock('2026-11-18T14:45:00Z')
  const old = await read<import('../src/features/execution/types/execution').UnplannedActivityVO>(
    'POST', '/days/2026-11-18/unplanned-activities', { name: '移动前执行', activityTagId, taskId: child,
      timeRange: range('2026-11-18', '22:00', '22:20') })
  const movedAt = '2026-11-18T15:00:00Z'
  await service.setClock(movedAt)
  const update = { baseVersion: 0, attributions: [{ goalId: next.goal.goal.goalId }] }
  const route = '/tasks/' + parent + '/attributions'
  const moveRoute = '/tasks/' + moved
  const move = { baseVersion: 0, parentTaskId: parent }
  const summarize = (result: { status: number; body: { code: string } }) => [result.status, result.body.code]
  const channels = [
    summarize(await send('PUT', route, update, 'invalid')),
    summarize(await send('PATCH', moveRoute, move, 'invalid')),
    summarize(await send('PUT', route, update)),
    summarize(await send('PATCH', moveRoute, { ...move, clearOwnAttributions: true })),
    summarize(await send('PUT', route, update, true)),
    summarize(await send('PATCH', moveRoute, move, true)),
    summarize(await send('PATCH', moveRoute, { ...move, clearOwnAttributions: true }, true)),
  ]
  await page.goto(service.url + moveRoute)
  const attribution = page.getByRole('heading', { name: '目标归属 继承根任务' })
  await attribution.waitFor()
  const panel = attribution.locator('..')
  const visible = [await attribution.innerText(), await panel.getByRole('link').allTextContents()]
  const relation = page.getByRole('heading', { name: '父任务 目标归属沿用根任务', exact: true }).locator('..')
  const parentRows = []
  for (const [width, height] of [[1440, 900], [1366, 768]]) {
    await page.setViewportSize({ width, height })
    const links = relation.getByRole('link')
    const parentLinks = await links.allTextContents()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    parentRows.push({ width, height, parentLinks, overflow })
    await info.attach('继承归属 ' + width + '×' + height, { body: await page.screenshot(), contentType: 'image/png' })
  }
  const { database } = await service.readWorkspace()
  using db = new DatabaseSync(database.path, { readOnly: true })
  const materialized = segmentGoals(db, old.segments[0].segmentId)
  const subtree = db.prepare(`
    SELECT t.name, g.name AS goal, p.valid_from_at AS started, p.valid_to_at AS ended
    FROM task_goal_period p JOIN task t ON t.id = p.task_id JOIN goal g ON g.id = p.goal_id
    WHERE p.task_id IN (?, ?) ORDER BY t.name, p.valid_from_at
  `).all(moved, child).map(row => [row.name, row.goal, row.started === Date.parse(movedAt),
    row.ended === Date.parse(movedAt)])
  const paths = [summarize(invalid), summarize(valid), probeDetail.schedulability]
  expect(JSON.stringify({ channels, visible, parentRows, materialized, subtree, paths }, null, 2) + '\n')
    .toMatchSnapshot('task-current-attribution.json')
})

function segmentGoals(db: DatabaseSync, segmentId: string) {
  return db.prepare(`
    SELECT g.name FROM execution_segment_goal e JOIN goal g ON g.id = e.goal_id
    WHERE e.execution_segment_id = ? ORDER BY g.name
  `).all(segmentId).map(row => row.name)
}

test('执行时段按开始时刻物化有效区间并保留作废归属', async ({ page, service }) => {
  const { read, task, publish, activityTagId } = await session(page, service)
  const goals = await Promise.all(['A', 'B', 'C', 'D'].map(async name => {
    const result = await read<{ goal: { goal: { goalId: string } } }>('POST', '/goals', { name }, true)
    return { goalId: result.goal.goal.goalId }
  }))
  const root = await task('历史归属根任务', { attributions: goals.slice(0, 3) })
  const child = await task('历史归属子任务', { parentTaskId: root })
  const grandchild = await task('历史归属孙任务', { parentTaskId: child })
  const planId = await publish(grandchild)
  const plan = '/plan-items/' + planId
  const switchTime = '2026-11-19T03:00:00Z'
  const before = '2026-11-18T13:30:00Z'
  const { database } = await service.readWorkspace()
  using db = new DatabaseSync(database.path, { readOnly: true })
  const materialized = (segmentId: string) => segmentGoals(db, segmentId)
  const intervals = (taskId: string) => db.prepare(`
      SELECT g.name, p.valid_from_at AS start, p.valid_to_at AS end
      FROM task_goal_period p JOIN goal g ON g.id = p.goal_id
      WHERE p.task_id = ? ORDER BY g.name
    `).all(taskId).map(row => [
    row.name, row.start === Date.parse(before) ? '创建' : row.start === Date.parse(switchTime) ? '切换' : row.start,
    row.end === Date.parse(switchTime) ? '切换' : row.end,
  ])

  const attributions = '/tasks/' + root + '/attributions'
  const update = await read<{ version: number }>('PUT', attributions,
    { baseVersion: 0, attributions: goals.slice(2) }, true)
  const subtreeIntervals = [root, child, grandchild].map(intervals)
  await service.setClock('2026-11-19T06:00:00Z')
  type Segment = import('../src/features/execution/types/execution').ExecutionSegmentVO
  type Activity = import('../src/features/execution/types/execution').UnplannedActivityVO
  const crossDay = await read<Activity>('POST', '/days/2026-11-18/unplanned-activities', {
    name: '跨日界后补录', activityTagId, taskId: child,
    timeRange: { start: { local: '2026-11-18T23:50' }, end: { local: '2026-11-19T04:20' } },
  })
  const crossSegment = crossDay.segments[0]
  const crossDayGoals = materialized(crossSegment.segmentId)
  const activity = '/unplanned-activities/' + crossDay.unplannedActivityId
  await read('PATCH', activity, { baseVersion: crossDay.version, taskId: null })
  const crossEdit = '/execution-segments/' + crossSegment.segmentId
  const crossVoided = await read<Segment>('POST', crossEdit + '/void', { baseVersion: crossSegment.version })
  const crossRestored = await read<Segment>('POST', crossEdit + '/restore', { baseVersion: crossVoided.version })
  const crossEndEdited = await read<Segment>('PATCH', crossEdit, {
    baseVersion: crossRestored.version,
    timeRange: { start: { local: '2026-11-18T23:50' }, end: { local: '2026-11-19T04:25' } },
  })
  const planned = await read<Segment>('POST', plan + '/execution-segments', {
    baseVersion: 0, timeRange: range(date, '10:00', '10:20'),
  })
  const edit = '/execution-segments/' + planned.segmentId
  const original = materialized(planned.segmentId)
  const voided = await read<Segment>('POST', edit + '/void', { baseVersion: planned.version })
  const voidedGoals = materialized(planned.segmentId)
  const day = await read<DayPlanVO>('GET', '/days/' + date)
  await read('POST', plan + '/execution/status', { baseVersion: day.items[0].execution.version, status: 'NOT_STARTED' })
  await read('DELETE', plan + '?basePlanVersion=' + day.formalPlan!.planVersion)
  const removed = await read<DayPlanVO>('GET', '/days/' + date)
  const restored = await read<Segment>('POST', edit + '/restore', { baseVersion: voided.version })
  const restoredGoals = materialized(planned.segmentId)
  const endOnly = await read<Segment>('PATCH', edit, { baseVersion: restored.version, timeRange: range(date, '10:00', '10:30') })
  const endOnlyGoals = materialized(planned.segmentId)
  const corrected = await read<Segment>('PATCH', edit, { baseVersion: endOnly.version, timeRange: range(date, '11:00', '11:20') })
  const correctedGoals = materialized(planned.segmentId)

  expect(JSON.stringify({
    subtreeIntervals,
    crossDay: [crossSegment.businessDate, crossDayGoals, materialized(crossEndEdited.segmentId)],
    planned: { original, voided: [voided.voided, voidedGoals], currentPlanItemCount: removed.items.length,
      restored: [restored.voided, restoredGoals], endOnlyGoals, corrected: [corrected.startedAt, correctedGoals] },
    taskVersion: update.version,
  }, null, 2) + '\n').toMatchSnapshot('task-historical-attribution.json')
})
