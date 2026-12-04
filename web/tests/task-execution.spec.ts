import { withFixtureGoal } from './goal-detail-fixture'
import { randomUUID } from 'node:crypto'
import { openDayExecution } from './day-plan-interactions';
import { DatabaseSync } from 'node:sqlite'
import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import type { DayPlanVO, PlanVersionPageVO } from '../src/features/dayplan/types/dayplan'
import type { ExecutionSegmentVO, UnplannedActivityVO } from '../src/features/execution/types/execution'
import type { ActivityTagListVO } from '../src/features/schedule/types/schedule'
import type { AppShellVO } from '../src/features/settings/types/settings'
import { prepareWorkspace, test, templateFromLegacy } from './isolated-server'
import { componentEvidence, variantEvidence } from './visual-evidence'
import { withGoalMcp } from './goal-detail-fixture'
import { taskDetailFixture } from './task-detail-fixture'
import type { AppliedAttributionCorrection, AttributionCorrectionPreview, TaskAttributionProposal } from '../src/features/task/types/attribution-correction'
import type { TaskDetail, TaskPredecessor } from '../src/features/task/types/task'

test.use({ initialClock: '2026-11-14T00:00:00Z' })

const date = '2026-11-19'
const range = (day: string, from: string, to: string) => ({
  start: { local: day + 'T' + from }, end: { local: day + 'T' + to },
})

async function session(page: Page, service: {
  url: string; workspace: string; mcpToken: () => Promise<string>; setClock: (instant: string) => Promise<void>;
}, planDate = date) {
  const previous = new Date(Date.parse(planDate) - 86_400_000).toISOString().slice(0, 10)
  await service.setClock(previous + 'T13:30:00Z')
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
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
    return { status: response.status(), contentType: response.headers()['content-type'], body: JSON.parse(raw), bytes: Buffer.byteLength(raw) }
  }
  async function read<T>(method: string, path: string, data?: object, bearer = false): Promise<T> {
    const response = await send(method, path, data, bearer)
    if (response.status >= 400) throw new Error(method + ' ' + path + ' ' + JSON.stringify(response.body))
    return response.body.data
  }
  const tags = await read<ActivityTagListVO>('GET', '/activity-tags')
  const activityTagId = tags.items.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  const ownedTask = withFixtureGoal(page, service)
  const task = async (name: string, input: object = {}) =>
    read<{ taskId: string }>('POST', '/tasks', await ownedTask({ name, activityTagId, ...input }), true).then(row => row.taskId)
  async function publish(taskId: string, review?: { reviewSequenceId: string; round: number }) {
    const slots = Array.from({ length: 7 }, (_, index) => ({
      start: '04:00', end: '04:00', weekday: index + 1, fixedOccupied: false, activityTagId,
    }))
    const template = { baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
      effectiveFromDate: planDate, slots }
    await read('PUT', '/schedule/template', { ...templateFromLegacy(template.slots) })
    await read('PATCH', '/schedule/settings', { baseVersion: 0, focusMinutes: 60 })
    await read('POST', '/days/' + planDate + '/plan', {
      items: [{ kind: review ? 'REVIEW' : 'TASK', taskId, review, activityTagId, aiReason: null,
        timeRange: range(planDate, '09:00', '10:00') }],
    }, true)
    await service.setClock(planDate + 'T03:00:00Z')
    return (await read<DayPlanVO>('GET', '/days/' + planDate)).items[0].planItemId
  }
  return { send, read, task, publish, activityTagId }
}

async function dependencyExecutionSession(page: Page, service: Parameters<typeof session>[1]) {
  const api = await session(page, service)
  const { read, task, publish, activityTagId } = api
  const predecessor = await task('完成简历准备')
  const another = await task('核对岗位要求')
  const successor = await task('模拟面试', {
    dependencies: [predecessor, another].map(dependsOnTaskId => ({ dependsOnTaskId, unmetReason: '需要前置工作交付后继续执行' })),
  })
  async function changeCompletion(taskId: string, action: 'complete' | 'undo-completion') {
    const path = '/tasks/' + taskId
    const { task: versioned } = await read<TaskDetail>('GET', path)
    const baseVersion = versioned.version
    const { previewBasis } = await read<{ previewBasis: string }>('POST', path + '/' + action + '/preview', { baseVersion })
    await read('POST', path + '/' + action, { baseVersion, previewBasis })
  }
  await changeCompletion(predecessor, 'complete')
  await changeCompletion(another, 'complete')
  const id = await publish(successor)
  const plan = '/plan-items/' + id
  const day = (businessDate = date) => read<DayPlanVO>('GET', '/days/' + businessDate)
  const activity = (name: string, taskId?: string, businessDate = date, timeRange?: ReturnType<typeof range>) =>
    read<UnplannedActivityVO>('POST', '/days/' + businessDate + '/unplanned-activities', { name, activityTagId, taskId, timeRange })
  return { ...api, predecessor, another, successor, plan, changeCompletion, day, activity }
}

function dependencyRejection(response: {
  status: number; body: { code: string; executionDependencies?: TaskPredecessor[] };
}) {
  return [response.status, response.body.code,
    dependencyNames(response.body.executionDependencies)]
}

test('过期日计划的直接计时请求按当前前置任务拒绝', async ({ page, service }) => {
  const { send, predecessor, plan, changeCompletion, day } = await dependencyExecutionSession(page, service)
  const before = await day()
  await changeCompletion(predecessor, 'undo-completion')
  const start = await send('POST', plan + '/timer', { baseVersion: before.items[0].execution.version })
  const after = await day()
  expect(JSON.stringify({
    response: dependencyRejection(start),
    contentType: start.contentType,
    plan: [after.items[0].title, after.items[0].execution.status, after.items[0].execution.segments.length],
  }, null, 2) + '\n').toMatchSnapshot('task-execution-dependency-start.json')
})

test('重锁事务保留无关计时与历史，最后一个前置完成后恢复执行', async ({ page, service }) => {
  const { send, read, predecessor, another, successor, plan, changeCompletion, day, activity } = await dependencyExecutionSession(page, service)
  const linked = await activity('临时面试练习', successor)
  const priorDate = '2026-11-18'
  const prior = await activity('已结束的面试练习', successor, priorDate, range(priorDate, '11:00', '11:20'))
  const unrelated = await activity('独立阅读')
  const active = await read<ExecutionSegmentVO>('POST', '/unplanned-activities/' + unrelated.unplannedActivityId + '/timer',
    { baseVersion: unrelated.version })
  await service.setClock(date + 'T03:05:00Z')
  await changeCompletion(predecessor, 'undo-completion')
  await changeCompletion(another, 'undo-completion')
  const initial = (await day()).items[0]
  const manual = await send('POST', plan + '/execution/status', { baseVersion: initial.execution.version, status: 'IN_PROGRESS' })
  await read('POST', plan + '/execution/status', { baseVersion: initial.execution.version, status: 'INCOMPLETE' })
  const nextVersion = (await day()).items[0].execution.version
  const switched = await send('POST', plan + '/timer', {
    baseVersion: nextVersion, resumeExecution: true, stopRunningSegmentId: active.segmentId,
  })
  const activityPath = '/unplanned-activities/' + linked.unplannedActivityId + '/timer'
  const startLinked = await send('POST', activityPath, { baseVersion: linked.version })
  const switchLinked = await send('POST', activityPath, {
    baseVersion: linked.version, stopRunningSegmentId: active.segmentId,
  })
  const relink = await send('PATCH', '/unplanned-activities/' + unrelated.unplannedActivityId, {
    baseVersion: unrelated.version, taskId: successor,
  })
  const bearer = await send('POST', plan + '/timer', { baseVersion: nextVersion, resumeExecution: true }, true)
  const afterDenials = await day()
  const linkedAfter = afterDenials.unplannedActivities.find(row => row.unplannedActivityId === linked.unplannedActivityId)!
  const unrelatedAfter = afterDenials.unplannedActivities.find(row => row.unplannedActivityId === unrelated.unplannedActivityId)!
  const historical = (await day(priorDate)).unplannedActivities.find(row => row.unplannedActivityId === prior.unplannedActivityId)!
  const rejected = {
    manual: dependencyRejection(manual), resumeSwitch: dependencyRejection(switched),
    startLinked: dependencyRejection(startLinked), switchLinked: dependencyRejection(switchLinked), relink: dependencyRejection(relink),
    bearer: [bearer.status, bearer.body.code],
    running: [afterDenials.runningTimer?.segmentId === active.segmentId, afterDenials.runningTimer?.state,
      afterDenials.runningTimer?.version, unrelatedAfter.task?.name ?? null],
    plan: [afterDenials.items[0].execution.status, afterDenials.items[0].execution.segments.length,
      afterDenials.items[0].timeRange, afterDenials.formalPlan?.versionNo],
    linked: [linkedAfter.segments.length, linkedAfter.blockedActions.find(action => action.action === 'START_TIMER')?.reason,
      dependencyNames(linkedAfter.executionDependencies)],
    prior: [historical.segments[0].segmentId === prior.segments[0].segmentId, historical.segments[0].state, historical.actualSeconds],
  }

  await changeCompletion(predecessor, 'complete')
  const stillLocked = await send('POST', plan + '/timer', {
    baseVersion: nextVersion, resumeExecution: true, stopRunningSegmentId: active.segmentId,
  })
  await changeCompletion(another, 'complete')
  const started = await send('POST', plan + '/timer', {
    baseVersion: nextVersion, resumeExecution: true, stopRunningSegmentId: active.segmentId,
  })
  const startedDay = await day()
  const newTimer = startedDay.runningTimer!
  const unlocked = [started.status, startedDay.items[0].execution.status, newTimer.ownerName, newTimer.state,
    afterDenials.items[0].planItemId === newTimer.ownerId]
  await service.setClock(date + 'T03:15:00Z')
  await read('POST', '/execution-segments/' + newTimer.segmentId + '/stop', { baseVersion: newTimer.version })
  await service.setClock('2026-11-20T03:05:00Z')
  await changeCompletion(another, 'undo-completion')
  const latest = (await day()).items[0]
  const sameStatus = await send('POST', plan + '/execution/status', { baseVersion: latest.execution.version, status: 'IN_PROGRESS' })
  const frozen = await day()
  const versions = await read<PlanVersionPageVO>('GET', '/days/' + date + '/plan-versions')
  expect(JSON.stringify({
    rejected, stillLocked: dependencyRejection(stillLocked), unlocked,
    sameStatus: [sameStatus.status, sameStatus.body.data?.execution.status, sameStatus.body.data?.execution.version === latest.execution.version],
    frozen: [frozen.day.planLayerFrozen, versions.items.map(version => [version.versionNo, version.isFinal,
      version.items.map(item => [item.title, item.timeRange.startAt])]),
      frozen.items[0].execution.segments.map(segment => [segment.segmentId === newTimer.segmentId, segment.state]),
      frozen.unplannedActivities.find(row => row.unplannedActivityId === unrelated.unplannedActivityId)?.segments
        .map(segment => [segment.segmentId === active.segmentId, segment.state])],
  }, null, 2) + '\n').toMatchSnapshot('task-execution-dependency-switch.json')
})

function dependencyNames(rows: TaskPredecessor[] = []) {
  return rows.map(row => [row.task.name, row.status]).sort()
}

test('日计划显示重新锁定的执行原因，拒绝早先打开的切换确认', async ({ page, service }, info) => {
  const { read, activity, predecessor, changeCompletion } = await dependencyExecutionSession(page, service)
  const unrelated = await activity('独立阅读')
  await read('POST', '/unplanned-activities/' + unrelated.unplannedActivityId + '/timer', { baseVersion: unrelated.version })
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto(service.url + '/day/' + date)
  const title = page.getByRole('button', { name: '模拟面试', exact: true })
  const timer = page.locator('article.day-item').filter({ has: title }).getByRole('button', { name: '开始计时', exact: true })
  await timer.click()
  const switchDialog = page.getByRole('dialog', { name: '暂停并开始' })
  await switchDialog.waitFor()
  await service.setClock(date + 'T03:05:00Z')
  await changeCompletion(predecessor, 'undo-completion')
  await switchDialog.getByRole('button', { name: '暂停并开始', exact: true }).click()
  const failed = await switchDialog.getByRole('alert').innerText()
  await switchDialog.getByRole('button', { name: '读取最新反馈' }).click()
  await switchDialog.waitFor({ state: 'hidden' })
  await title.click()
  await openDayExecution(page)
  const details = page.getByRole('region', { name: '执行概况' })
  const restriction = await details.getByText('等待前置任务 「完成简历准备」（待办）', { exact: true }).innerText()
  const locked = await timer.isDisabled()
  const status = details.getByRole('button', { name: '执行状态' })
  await status.click()
  const inProgress = page.getByRole('menuitemradio', { name: '进行中', exact: true })
  const blockedState = [await inProgress.isDisabled(), await page.getByRole('menuitemradio', { name: '已完成', exact: true }).isEnabled()]
  await page.keyboard.press('Escape')
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  const screenshot = info.outputPath('execution-dependency-lock.png')
  await page.screenshot({ path: screenshot })
  await info.attach('开始执行依赖锁', { path: screenshot, contentType: 'image/png' })
  await changeCompletion(predecessor, 'complete')
  await timer.and(page.locator(':enabled')).waitFor()
  const unlocked = [await timer.isEnabled(), await details.getByText(restriction, { exact: true }).count()]
  expect(JSON.stringify({ failed, restriction, locked, blockedState, horizontalOverflow, unlocked }, null, 2) + '\n')
    .toMatchSnapshot('task-execution-dependency-browser.json')
})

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
  for (const businessDate of ['10', '11', '12', '13', '14', '15', '16', '17', '18']) {
    await activity('2026-11-' + businessDate, '10:00', '10:10', parent)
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
    count: content.executionDayCount, hasOlderHistory: typeof content.executionHistoryNextCursor === 'string',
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
  await openDayExecution(page)
  const timeLong = page.getByRole('button', { name: '时间太长', exact: true })
  await timeLong.click()
  const extra = page.getByRole('button', { name: '附加信息', exact: true })
  await extra.click()
  const detail = page.getByRole('dialog', { name: '快捷反馈附加信息' })
  await detail.getByLabel('合理时长（分钟）').fill('35')
  await detail.getByRole('button', { name: '保存' }).click()
  await detail.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: '35 分钟' }).waitFor()
  await page.getByRole('button', { name: '时间不够', exact: true }).click()
  const change = page.getByRole('dialog', { name: '替换快捷反馈' })
  const confirmation = await change.locator('p').first().innerText()
  await change.getByRole('button', { name: '确认替换' }).click()
  await change.waitFor({ state: 'hidden' })
  const feedback = await Promise.all([timeLong, page.getByRole('button', { name: '时间不够', exact: true })]
    .map(async chip => await chip.getAttribute('aria-pressed') === 'true'))
  await page.getByRole('button', { name: '记录计划外活动' }).click()
  const create = page.getByRole('dialog', { name: '记录计划外活动' })
  await create.getByLabel('活动名称').fill('Web 关联活动')
  const linkedTask = create.getByRole('combobox', { name: '关联任务（选填）' })
  await linkedTask.selectOption(taskId)
  await create.getByRole('button', { name: '保存' }).click()
  await create.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Web 关联活动', exact: true }).click()
  await openDayExecution(page)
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
  await openDayExecution(page)
  const status = page.getByRole('button', { name: '执行状态', exact: true })
  const selectStatus = async (label: string) => {
    await status.press('Enter')
    await page.getByRole('menuitemradio', { name: label, exact: true }).click()
  }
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
    await selectStatus('已完成')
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
  await selectStatus('已完成')
  await dialog.getByRole('button', { name: '确认', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  const afterOnly = await read<{ task: { status: string } }>('GET', '/tasks/' + parent)
  await Promise.all([
    page.waitForResponse(res => res.url().endsWith('/execution/status') && res.request().method() === 'POST'),
    selectStatus('进行中'),
  ])
  await page.waitForFunction(() => document.querySelector('[aria-label="执行状态"] [data-status="IN_PROGRESS"]'))
  await selectStatus('已完成')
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
  const attribution = page.getByRole('heading', { name: '目标归属', exact: true })
  await attribution.waitFor()
  const panel = attribution.locator('..')
  await page.getByLabel('更多任务信息', { exact: true }).click()
  await page.locator('summary').filter({ hasText: '排程与历史归属' }).click()
  const inheritance = page.getByText('继承根任务的目标归属', { exact: true })
  const visible = [await attribution.innerText(), await panel.getByRole('link').allTextContents(),
    await inheritance.innerText()]
  const relation = page.getByRole('heading', { name: '父任务', exact: true }).locator('..')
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

test('历史归属更正重校验时段，顺序重放并保留未选归属与冻结的计划', async ({ page, service }) => {
  const { read, send, task, publish, activityTagId } = await session(page, service)
  type Activity = import('../src/features/execution/types/execution').UnplannedActivityVO
  type Segment = import('../src/features/execution/types/execution').ExecutionSegmentVO
  const goals = []
  for (const name of ['原目标 A', '目标 B', '目标 C', '保留目标 D']) {
    const result = await read<{ goal: { goal: { goalId: string } } }>('POST', '/goals', { name }, true)
    goals.push({ goalId: result.goal.goal.goalId })
  }
  const [a, b, c] = goals.map(row => row.goalId)
  const taskId = await task('更正历史归属的任务', { attributions: goals })
  const taskPath = '/tasks/' + taskId
  const planId = await publish(taskId)
  const planned = await read<Segment>('POST', '/plan-items/' + planId + '/execution-segments', {
    baseVersion: 0, timeRange: range(date, '09:00', '09:20'),
  })
  await service.setClock('2026-11-20T03:00:00Z')
  const published = () => read<DayPlanVO>('GET', '/days/' + date).then(day => day.formalPlan)
  const frozen = await published()
  const path = taskPath + '/attribution-corrections'
  const scope = { baseVersion: 0, dateFrom: date, dateTo: date, fromGoalId: a, toGoalId: b }
  const channelError = (result: { status: number; body: { code: string } }) => [result.status, result.body.code]
  const backfill = (name: string, from: string, to: string) =>
    read<Activity>('POST', '/days/' + date + '/unplanned-activities',
      { name, activityTagId, taskId, timeRange: range(date, from, to) }).then(activity => activity.segments[0])
  const channels = [
    channelError(await send('POST', path + '/preview', scope, true)),
    channelError(await send('POST', path, scope)),
  ]
  const preview = await read<AttributionCorrectionPreview>('POST', path + '/preview', scope)
  channels.push(channelError(await send('POST', path, { ...scope, previewBasis: preview.previewBasis }, true)))
  const proposed = await send('POST', path, scope, true)
  const pending = '/pending-changes/' + proposed.body.data.pendingChange.pendingChangeId
  const added = await backfill('预览后补录', '10:00', '10:10')
  const webStale = await send('POST', path, { ...scope, previewBasis: preview.previewBasis })
  const pendingStale = await send('POST', pending + '/confirm')
  const nowPreview = await read<AttributionCorrectionPreview>('POST', path + '/preview', scope)
  const correction = await read<AppliedAttributionCorrection>('POST', path, { ...scope, previewBasis: nowPreview.previewBasis })

  const { database } = await service.readWorkspace()
  using db = new DatabaseSync(database.path, { readOnly: true })
  const afterFirst = segmentGoals(db, planned.segmentId)
  const second = { ...scope, fromGoalId: b, toGoalId: c }
  const secondProposal = await send('POST', path, second, true)
  const reviewPath = '/pending-changes/' + secondProposal.body.data.pendingChange.pendingChangeId
  const pendingInTask = await read<TaskDetail>('GET', taskPath)
  const auditRows = () => db.prepare(`
    SELECT count(*) AS count FROM operation_record
    WHERE channel = 'WEB' AND operation_type = 'CORRECT_TASK_ATTRIBUTION_HISTORY'
  `).get()?.count
  const corrections = () => db.prepare('SELECT count(*) AS count FROM attribution_correction WHERE task_id = ?')
    .get(taskId)?.count
  const beforeFailure = [auditRows(), corrections()]
  const inject = new DatabaseSync(database.path)
  inject.exec(`
    CREATE TRIGGER fail_attribution_correction BEFORE DELETE ON execution_segment_goal
      BEGIN SELECT RAISE(ABORT, 'TEST_CORRECTION_FAILURE'); END;
  `)
  let errorStatus: ReturnType<typeof channelError>
  try {
    errorStatus = channelError(await send('POST', reviewPath + '/confirm'))
  } finally {
    inject.exec('DROP TRIGGER fail_attribution_correction')
    inject.close()
  }
  const rollback = {
    error: errorStatus,
    writesUnchanged: JSON.stringify([auditRows(), corrections()]) === JSON.stringify(beforeFailure),
    materialized: segmentGoals(db, planned.segmentId),
    pending: (await read<TaskAttributionProposal>('GET', reviewPath)).status,
  }
  const secondResult = await send('POST', reviewPath + '/confirm')
  const afterSecond = segmentGoals(db, planned.segmentId)
  const removal = { ...scope, fromGoalId: c, toGoalId: null }
  const removalPreview = await read<AttributionCorrectionPreview>('POST', path + '/preview', removal)
  const removed = await read<AppliedAttributionCorrection>('POST', path, { ...removal, previewBasis: removalPreview.previewBasis })
  const subsequent = await backfill('更正后补录', '11:00', '11:05')
  const history = await read<TaskDetail>('GET', taskPath)
  const projectPreview = (p: AttributionCorrectionPreview) => ({
    range: [p.dateFrom, p.dateTo], from: p.fromGoal.name, to: p.toGoal?.name ?? null,
    count: [p.segmentCount, p.dayCount, p.totalSeconds],
    deltas: p.deltas.map((row) => [row.goal.name, row.month, row.deltaSeconds, row.alreadyCounted]),
    total: p.globalTotalUnchanged, backfill: p.futureBackfillApplies,
  })
  const observation = {
    channels, proposal: [proposed.status, proposed.body.code, proposed.body.data.pendingChange.changeType],
    preview: projectPreview(preview), latestPreview: projectPreview(nowPreview),
    stale: [channelError(webStale), pendingStale.status, pendingStale.body.data.status],
    correction: [correction.outcome, correction.correction.fromGoal.name, correction.correction.toGoal?.name],
    afterFirst, afterSecond, rollback,
    review: [secondProposal.status, secondResult.status, secondResult.body.data.status,
      projectPreview(pendingInTask.pendingChanges[0].taskAttributionCorrection)],
    removal: [removed.outcome, removed.correction.toGoal, projectPreview(removalPreview)],
    finalGoals: [planned, added, subsequent].map(segment => segmentGoals(db, segment.segmentId)),
    investment: history.investment.ownActualSeconds,
    frozenUnchanged: JSON.stringify(await published()) === JSON.stringify(frozen),
    segmentUnchanged: history.recentExecutionDays[0].entries.flatMap(entry => entry.segments)
      .find((segment: Segment) => segment.segmentId === planned.segmentId)?.version === planned.version,
  }
  expect(JSON.stringify(observation, null, 2) + '\n').toMatchSnapshot('task-attribution-correction.json')
})

test('更正写入丢响应后显示指定时段后来归属，保留原范围且不重发', async ({ page, service }, info) => {
  const { read, send, task, publish } = await session(page, service)
  const goals = []
  for (const name of ['核对更正前', '核对更正后', '后来更正到']) {
    const result = await read<{ goal: { goal: { goalId: string } } }>('POST', '/goals', { name }, true)
    goals.push({ goalId: result.goal.goal.goalId })
  }
  const [a, b, c] = goals.map(goal => goal.goalId)
  const taskId = await task('核对时段后来归属', { attributions: goals })
  const taskPath = '/tasks/' + taskId
  const planId = await publish(taskId)
  const segment = await read<ExecutionSegmentVO>('POST', '/plan-items/' + planId + '/execution-segments', {
    baseVersion: 0, timeRange: range(date, '09:00', '09:20'),
  })
  await service.setClock('2026-11-20T03:00:00Z')
  const path = taskPath + '/attribution-corrections'
  const scope = { baseVersion: 0, dateFrom: date, dateTo: date, fromGoalId: a, toGoalId: b }
  const frozen = await read<DayPlanVO>('GET', '/days/' + date)
  const calls: number[] = []
  let appliedByAnotherChannel = ''
  await page.route(service.url + '/api' + path, async route => {
    if (route.request().method() !== 'POST') return route.continue()
    const response = await route.fetch()
    calls.push(response.status())
    if (!response.ok()) throw new Error(await response.text())
    await service.setClock('2026-11-20T03:01:00Z')
    const later = await withGoalMcp(service.home, call =>
      call('correct_task_attribution_history', { taskId, ...scope, fromGoalId: b, toGoalId: c }))
    const applied = await read<{ status: string }>('POST', '/pending-changes/' + later.pendingChange.pendingChangeId + '/confirm')
    appliedByAnotherChannel = applied.status
    await route.abort('connectionreset')
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + taskPath)
  await page.getByLabel('更多任务信息', { exact: true }).click()
  await page.locator('summary').filter({ hasText: '排程与历史归属' }).click()
  await page.getByRole('button', { name: '更正历史归属', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '更正历史归属' })
  const from = dialog.getByRole('combobox', { name: '原目标', exact: true })
  const to = dialog.getByRole('combobox', { name: '新目标', exact: true })
  await from.selectOption(a)
  await to.selectOption(b)
  await dialog.getByText('影响预览', { exact: true }).waitFor()
  const confirm = dialog.getByRole('button', { name: '确认更正', exact: true })
  await confirm.click()
  const evidence = dialog.getByRole('status').filter({ hasText: '原请求仍待核实' })
  await evidence.waitFor()
  await page.screenshot({ path: info.outputPath('更正结果待核实.png') })
  const scopedPath = path + '?dateFrom=' + date + '&dateTo=' + date
  const projected = await send('GET', scopedPath)
  const mcpAccess = await send('GET', scopedPath, undefined, true)
  const statistics = await read<import('../../local/src/protocol/stats').StatsResponse>('GET', '/stats?period=DAY&anchor=' + date)
  const final = await read<DayPlanVO>('GET', '/days/' + date)
  expect(JSON.stringify({
    writes: calls, appliedByAnotherChannel, current: await evidence.innerText(),
    preserved: [await from.inputValue() === a, await to.inputValue() === b],
    blocked: !(await confirm.isEnabled()),
    overflow: await dialog.evaluate(node => node.scrollWidth - node.clientWidth),
    scope: [projected.status, mcpAccess.status, mcpAccess.body.code], segments: projected.body.data?.items.map((row: {
      segmentId: string; businessDate: string; goals: { name: string }[];
    }) => ({
      approvedSegment: row.segmentId === segment.segmentId, date: row.businessDate, goals: row.goals.map(goal => goal.name),
    })),
    currentStatistics: statistics.breakdown.items.map(row => [row.category.ref?.name, row.actualSeconds]),
    frozenUnchanged: JSON.stringify(frozen.formalPlan) === JSON.stringify(final.formalPlan),
  }, null, 2) + '\n').toMatchSnapshot('task-attribution-uncertain-current-effect.json')
})

test('任务详情选择新旧目标并先展示实际投入影响，过期提议保留原审核范围', async ({ page, service }, info) => {
  await service.setClock('2026-11-16T14:00:00Z')
  const { taskId, study: activityTagId, fromGoalId, toGoalId } = await taskDetailFixture(page, service)
  await service.setClock('2026-11-17T13:20:00Z')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')
  if (!csrf) throw new Error('浏览器未取得 CSRF Cookie')
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function write<T>(path: string, data: object, headers: Record<string, string> = web): Promise<T> {
    const result = await page.request.post(service.url + '/api' + path,
      { headers: { ...headers, 'Idempotency-Key': randomUUID() }, data })
    if (!result.ok()) throw new Error('画板操作失败：' + await result.text())
    return (await result.json()).data
  }
  const dateFrom = '2026-11-12'
  const dateTo = '2026-11-16'
  const taskPath = '/tasks/' + taskId
  const scope = { baseVersion: 0, dateFrom, dateTo, fromGoalId, toGoalId }
  await write<{ pendingChange: TaskAttributionProposal }>(taskPath + '/attribution-corrections', {
    ...scope, aiNote: '这几天刷的是事务与锁的题，属于 Java 后端面试准备，不应计入数据库专项。',
  }, mcp)
  await page.goto(service.url + taskPath)
  const pending = page.getByRole('region', { name: '待确认变更' })
  await pending.waitFor()
  const pendingText = await pending.locator('.task-correction-review').innerText()
  const formal = []
  async function compare(variant: string, width: number) {
    await page.evaluate(async () => { await document.fonts.ready })
    const folder = width === 1440 ? 'formal' : 'narrow-formal'
    const path = new URL('./fixtures/design/' + folder
      + '/task-detail_变体_' + variant + '.png', import.meta.url)
    const comparison = await variantEvidence(info, variant + '-' + width,
      await page.screenshot({ animations: 'disabled' }), await readFile(path), { top: 56 })
    formal.push({ variant, width, withinTolerance: comparison.differingPixels <= 7_000 })
  }
  await compare('待确认变更_历史归属更正', 1440)
  const late = await write<import('../src/features/execution/types/execution').UnplannedActivityVO>(
    '/days/' + dateTo + '/unplanned-activities', {
      name: '锁机制面试', activityTagId, taskId, timeRange: range(dateTo, '12:00', '12:10'),
    })
  const gate = Promise.withResolvers<void>()
  const receipts: number[] = []
  const taskNav = page.getByRole('navigation', { name: '主导航' }).locator('a[href="/tasks"]')
  const badge = taskNav.getByText('1', { exact: true })
  await badge.waitFor()
  const freshDetail = page.waitForResponse(async response => response.url() === service.url + '/api' + taskPath && response.ok()
    && (await response.json()).data.pendingChanges.length === 0)
  await page.route('**/api/pending-changes/*/confirm', async route => {
    const result = await route.fetch({ headers: { ...await route.request().allHeaders(), ...web }, maxRetries: 0 })
    receipts.push(result.status())
    await gate.promise
    await route.fulfill({ response: result })
  })
  await pending.getByRole('button', { name: '确认执行', exact: true }).focus()
  await page.keyboard.press('Enter')
  const confirming = pending.getByRole('button', { name: '执行中…', exact: true })
  await confirming.waitFor()
  const busyFocus = await confirming.evaluate(node => ({ focusStayed: node === document.activeElement,
    ariaDisabled: node.getAttribute('aria-disabled') }))
  await page.keyboard.press('Enter')
  await badge.waitFor({ state: 'hidden' })
  await freshDetail
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const duringRefresh = await confirming.count() > 0 && await confirming.evaluate(node => node === document.activeElement)
  gate.resolve()
  const invalid = pending.getByRole('alert')
  await invalid.waitFor({ timeout: 2500 }).catch(() => undefined)
  const done = pending.getByRole('button', { name: '知道了', exact: true })
  const outcomeFocused = await done.count() > 0 && await done.evaluate(node => node === document.activeElement)
  const countCleared = await taskNav.textContent()
  const invalidText = await invalid.isVisible() ? await invalid.innerText() : null
  let afterDismiss = null
  if (invalidText) {
    await compare('待确认变更_确认后已失效', 1440)
    await done.click()
    await pending.waitFor({ state: 'hidden' })
    afterDismiss = await page.evaluate(() => ({ tag: document.activeElement?.tagName,
      name: document.activeElement?.matches('h2') ? document.activeElement.textContent : null }))
  }
  expect(JSON.stringify({ busyFocus, duringRefresh, outcomeFocused, countCleared, receipts, afterDismiss }, null, 2) + '\n')
    .toMatchSnapshot('task-pending-review-focus.json')
  await write('/unplanned-activities/' + late.unplannedActivityId + '/void', { baseVersion: 0 })
  await page.reload()

  await page.getByLabel('更多任务信息', { exact: true }).click()
  await page.locator('summary').filter({ hasText: '排程与历史归属' }).click()
  await page.getByRole('button', { name: '更正历史归属', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '更正历史归属' })
  await dialog.getByLabel('开始日期', { exact: true }).fill(dateFrom)
  await dialog.getByLabel('结束日期', { exact: true }).fill(dateTo)
  await dialog.getByRole('combobox', { name: '原目标', exact: true }).selectOption({ label: '数据库专项' })
  const destination = dialog.getByRole('combobox', { name: '新目标', exact: true })
  await destination.selectOption({ label: 'Java 后端' })
  await destination.focus()
  const impact = dialog.locator('.task-correction-impact')
  await impact.waitFor()
  const impacts = []
  for (const [width, height] of [[1440, 900], [1366, 768]]) {
    await page.setViewportSize({ width, height })
    impacts.push({
      width, height, impact: await impact.innerText(),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    })
    await compare('更正历史归属', width)
  }
  await dialog.getByRole('button', { name: '确认更正', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  const success = await page.getByText('已更正历史归属', { exact: true }).innerText()
  expect(JSON.stringify({ pendingText, invalidText, impacts, success }, null, 2) + '\n')
    .toMatchSnapshot('task-attribution-correction-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('task-attribution-correction-formal.json')
  }
})

test('保持任务页与筛选时重新读取外部计时结果', async ({ page, service }) => {
  const { read, send, task, publish } = await session(page, service)
  const taskId = await task('观察跨客户端计时')
  const plan = await publish(taskId)
  const projectedPath = '/app-shell?includeRunningTimer=true'
  const dayReads: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (new URL(page.url()).pathname === '/tasks' && path === '/api/days/' + date) dayReads.push(path)
  })
  const timerRead = page.waitForResponse(response => response.url().endsWith('/api' + projectedPath))
  await page.goto(service.url + '/tasks?started=STARTED')
  await page.getByText('没有符合条件的任务', { exact: true }).waitFor()
  const initial = (await (await timerRead).json()).data as AppShellVO
  const before = page.url()
  const running = await read<import('../src/features/execution/types/execution').ExecutionSegmentVO>(
    'POST', '/plan-items/' + plan + '/timer', { baseVersion: 0 })
  const taskName = page.getByRole('link', { name: '观察跨客户端计时', exact: true })
  const row = page.getByRole('row').filter({ has: taskName })
  await row.waitFor()
  const active = await read<AppShellVO>('GET', projectedPath)
  const defaultShell = await read<AppShellVO>('GET', '/app-shell')
  await service.setClock('2026-11-19T03:15:00Z')
  await read('POST', '/execution-segments/' + running.segmentId + '/stop', { baseVersion: running.version })
  const actual = row.getByRole('img', { name: '已用 15 分钟' })
  await actual.waitFor()
  const stopped = await read<AppShellVO>('GET', projectedPath)
  const ui = { urlRetained: before === page.url(), matchingRow: await taskName.textContent(),
    actual: await actual.getAttribute('aria-label') }
  await service.setClock('2026-11-19T19:55:00Z')
  const overnight = await read<ExecutionSegmentVO>('POST', '/plan-items/' + plan + '/timer', { baseVersion: 1 })
  await service.setClock('2026-11-19T20:05:00Z')
  const nextDay = await read<AppShellVO>('GET', projectedPath)
  const invalidQuery = await send('GET', '/app-shell?includeRunningTimer=invalid')
  expect(JSON.stringify({ ...ui, polling: {
    defaultOmitsRevision: !Object.hasOwn(defaultShell, 'runningTimerRevision'),
    initialRevision: initial.runningTimerRevision,
    activeRevisionMatches: active.runningTimerRevision === running.segmentId + ':' + running.version,
    stoppedRevision: stopped.runningTimerRevision,
    overnight: [overnight.businessDate, nextDay.currentBusinessDate,
      nextDay.runningTimerRevision === overnight.segmentId + ':' + overnight.version],
    invalidQuery: [invalidQuery.status, invalidQuery.body.code],
    dayReads,
  } }, null, 2) + '\n').toMatchSnapshot('task-timer-refresh.json')
})

test('顶栏读取失败时仍刷新外部计时结果，恢复后停止日计划回退', async ({ page, service }) => {
  const { read, task, publish } = await session(page, service)
  const taskId = await task('顶栏读取故障对照')
  const item = await publish(taskId)
  const running = await read<ExecutionSegmentVO>('POST', '/plan-items/' + item + '/timer', { baseVersion: 0 })
  const shellPath = '/api/app-shell'
  const planPath = '/api/days/' + date
  let failShell = false
  let measuringRecovery = false
  const fallbackReads: number[] = []
  const recoveredPlanRequests: string[] = []
  await page.route('**/api/app-shell?includeRunningTimer=true', route => failShell ? route.fulfill({
    status: 500,
    contentType: 'application/problem+json',
    json: { type: 'about:blank', title: '顶栏暂不可读', status: 500, code: 'INTERNAL_ERROR' },
  }) : route.continue())
  page.on('response', response => {
    if (failShell && new URL(response.url()).pathname === planPath) fallbackReads.push(response.status())
  })
  page.on('request', request => {
    if (measuringRecovery && new URL(request.url()).pathname === planPath) recoveredPlanRequests.push(planPath)
  })
  const shell = (status: number) => page.waitForResponse(response => new URL(response.url()).pathname === shellPath
    && response.status() === status)
  const initial = shell(200)
  await page.goto(service.url + '/tasks/' + taskId)
  await page.locator('.task-history-panel > summary').click()
  await initial
  const actual = page.locator('.task-history-actual')
  const before = await actual.innerText()
  failShell = true
  await shell(500)
  await service.setClock('2026-11-19T03:15:00Z')
  await read('POST', '/execution-segments/' + running.segmentId + '/stop', { baseVersion: running.version })
  await actual.filter({ hasText: '实际 15 分钟' }).waitFor({ timeout: 10_000 })
  const refreshed = await actual.innerText()
  const recovered = shell(200)
  failShell = false
  await recovered
  // 两次正常顶栏轮询长于旧日计划的 5 秒轮询间隔。
  measuringRecovery = true
  await shell(200)
  await shell(200)
  expect(JSON.stringify({
    before, refreshed, fallbackSucceeded: fallbackReads.includes(200), recoveredPlanRequests,
  }, null, 2) + '\n').toMatchSnapshot('task-timer-shell-recovery.json')
})

test('已删任务的复习记录仍可回看和补录，不能用于新的执行或安排', async ({ page, service }) => {
  const { send, read, task, publish, activityTagId } = await session(page, service)
  const { goal: { goal } } = await read<{ goal: { goal: { goalId: string; version: number } } }>(
    'POST', '/goals', { name: '退出当前工作' }, true)
  const source = await task('历史复习来源', { needsReview: true, attributions: [{ goalId: goal.goalId }] })
  const complete = '/tasks/' + source + '/complete'
  const { previewBasis } = await read<{ previewBasis: string }>('POST', complete + '/preview', { baseVersion: 0 })
  const { reviewSequenceId } = await read<{ reviewSequenceId: string }>('POST', complete, { baseVersion: 0, previewBasis })
  const review = { reviewSequenceId, round: 1 }
  const item = '/plan-items/' + await publish(source, review)
  const day = '/days/' + date
  const readDay = () => read<DayPlanVO>('GET', day)
  const activity = (name: string, taskId?: string, marking?: typeof review) => read<UnplannedActivityVO>(
    'POST', day + '/unplanned-activities', { name, taskId, review: marking, activityTagId })
  const linked = await activity('原有复习', source, review)
  const ordinary = await activity('未标复习的历史活动', source)
  const unrelated = await activity('无关活动')
  const activityPath = (row: UnplannedActivityVO) => '/unplanned-activities/' + row.unplannedActivityId
  await read('POST', item + '/execution/status', { baseVersion: 0, status: 'INCOMPLETE' })
  const active = await read<ExecutionSegmentVO>('POST', activityPath(unrelated) + '/timer', { baseVersion: 0 })
  await service.setClock(date + 'T03:01:00Z')
  const goalPath = '/goals/' + goal.goalId
  const deletion = await read<{ previewBasis: string }>('POST', goalPath + '/deletion-preview')
  await read('DELETE', goalPath + '?baseVersion=' + goal.version + '&previewBasis=' + deletion.previewBasis)
  const before = (await readDay()).items[0]
  const timer = { stopRunningSegmentId: active.segmentId }
  const denied = [
    await send('POST', item + '/timer', { ...timer, resumeExecution: true, baseVersion: before.execution.version }),
    await send('POST', item + '/execution/status', { baseVersion: before.execution.version, status: 'IN_PROGRESS' }),
    await send('PATCH', item, { basePlanVersion: before.planVersion, timeRange: range(date, '09:10', '10:10') }),
    await send('POST', activityPath(linked) + '/timer', { ...timer, baseVersion: 0 }),
    await send('PATCH', activityPath(ordinary), { baseVersion: 0, review }),
  ]
  const observed = await readDay()
  const linkedAfter = observed.unplannedActivities.find(row => row.unplannedActivityId === linked.unplannedActivityId)!
  const getBlocked = (row: Pick<UnplannedActivityVO, 'blockedActions'> | Pick<DayPlanVO['items'][number], 'blockedActions'>) =>
    row.blockedActions.filter(action => action.reason === 'TASK_DELETED').map(action => action.action).sort()
  const recorded = [
    await send('POST', item + '/execution-segments', { baseVersion: observed.items[0].execution.version,
      timeRange: range(date, '09:10', '09:20') }),
    await send('POST', activityPath(linked) + '/execution-segments', { timeRange: range(date, '10:10', '10:20') }),
  ]
  const after = await readDay()
  expect(JSON.stringify({
    denied: denied.map(response => [response.status, response.body.code]),
    plan: [observed.items[0].title, observed.items[0].execution.status, observed.items[0].planVersion === before.planVersion,
      getBlocked(observed.items[0])],
    activity: [linkedAfter.task?.name, linkedAfter.review?.round, getBlocked(linkedAfter)],
    unrelatedTimer: observed.unplannedActivities.find(row => row.unplannedActivityId === unrelated.unplannedActivityId)
      ?.segments.map(segment => [segment.segmentId === active.segmentId, segment.state]),
    recorded: recorded.map(response => response.status),
    seconds: [after.items[0].execution.actualSeconds,
      after.unplannedActivities.find(row => row.unplannedActivityId === linked.unplannedActivityId)?.actualSeconds],
  }, null, 2) + '\n').toMatchSnapshot('goal-soft-deletion-review-execution.json')
})

test('外部等待与强制前置独立记录，撤销等待不改变待办状态', async ({ page, service }) => {
  const { task, read } = await session(page, service)
  const predecessor = await task('确认交付数据')
  const successor = await task('提交发布清单', {
    dependencies: [{ dependsOnTaskId: predecessor, unmetReason: '清单需要最终数据' }],
  })
  const taskPath = '/tasks/' + successor
  const wait = '等待供应商回复'
  const update = await withGoalMcp(service.home, call => call('update_task', { taskId: successor, waitingFor: wait }))
  const recorded = await read<TaskDetail>('GET', taskPath)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + taskPath)
  await page.getByRole('heading', { name: '提交发布清单', exact: true }).waitFor()
  const visible = await page.getByText(wait, { exact: true }).count()
  const boundary = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await page.getByRole('button', { name: '编辑执行详情', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '编辑执行详情', exact: true })
  await editor.locator('summary').filter({ hasText: /^外部等待/ }).click()
  await editor.getByRole('textbox', { name: '外部等待', exact: true }).fill('')
  const saved = page.waitForResponse(response => response.url().endsWith(taskPath + '/details')
    && response.request().method() === 'PATCH')
  await editor.getByRole('button', { name: '保存', exact: true }).click()
  const clear = await saved
  await editor.waitFor({ state: 'hidden' })
  const cleared = await read<TaskDetail>('GET', taskPath)
  const project = (detail: TaskDetail) => [detail.task.status, detail.task.waitingFor ?? null,
    detail.predecessors.map(row => [row.task.name, row.satisfied, row.unmetReason?.text])]
  expect(JSON.stringify({
    update: [update.outcome, clear.status()], recorded: project(recorded), cleared: project(cleared),
    visible, overflow: boundary,
  }, null, 2) + '\n').toMatchSnapshot('task-external-wait.json')
})
