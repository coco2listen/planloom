import { Client } from '@modelcontextprotocol/client'
import { openDayExecution } from './day-plan-interactions';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { expect, type Page } from '@playwright/test'
import type { DayPlanItemVO, DayPlanVO, DraftVO, PlanVersionPageVO, SchedulingConflictVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO } from '../src/features/schedule/types/schedule'
import { prepareWorkspace, test } from './isolated-server'

test.use({ initialClock: '2026-11-16T13:10:00Z' })

const date = '2026-11-17'
const draftPath = '/days/' + date + '/draft'
const range = (start: string, end: string) => ({ start: { local: date + 'T' + start }, end: { local: date + 'T' + end } })

async function session(page: Page, service: {
  url: string; workspace: string; mcpToken: () => Promise<string>; setClock: (instant: string) => Promise<void>;
}) {
  await service.setClock('2026-11-16T13:10:00Z')
  await prepareWorkspace(page, service.url)
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')
  if (csrf == null) throw new Error('浏览器没有取得 CSRF Cookie')
  const web = {
    Origin: service.url, 'Sec-Fetch-Site': 'same-origin',
    'X-XSRF-TOKEN': decodeURIComponent(csrf.value),
  }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function send(method: string, path: string, data?: object, bearer = false, key = randomUUID()) {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { ...(bearer ? mcp : web), 'Idempotency-Key': key }, data,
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
  async function configureSchedule(entries?: {
    start: string; end: string; activityTagId: string; fixedOccupied?: boolean;
  }[]) {
    const times = entries ?? [{ start: '04:00', end: '04:00', activityTagId: study }]
    const baseSlots = times.map(({ start, end, activityTagId, fixedOccupied = false }) =>
      ({ startTime: start, endTime: end, activityTagId, fixedOccupied }))
    await read('PUT', '/schedule/template', { baseSlots, weekdayOverrides: [] })
  }
  return { send, read, task, item, replace, study, practice, tags: tags.items, configureSchedule }
}

async function completeTask(read: Awaited<ReturnType<typeof session>>['read'], taskId: string, baseVersion: number) {
  const path = '/tasks/' + taskId + '/complete'
  const result = await read<{ previewBasis: string }>('POST', path + '/preview', { baseVersion })
  await read('POST', path, { baseVersion, previewBasis: result.previewBasis })
}

function conflicts(values: SchedulingConflictVO[]) {
  return values.map(value => value.type === 'NOT_SCHEDULABLE'
    ? [value.type, value.notSchedulable?.reason, value.notSchedulable?.changedAt]
    : [value.type, value.dependency?.taskName, value.dependency?.predecessorCancelled])
}

test('真实 HTTP 读写任务草稿并根据实际前置状态校验排程', async ({ page, service }) => {
  const { send, read, task, item, replace, configureSchedule } = await session(page, service)
  await configureSchedule()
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
  const initial = await replace([item(independent)])
  await completeTask(read, completed, 0)
  const initialRead = await read<DraftVO>('GET', draftPath, undefined, true)
  const repeated = await replace([item(independent)], initialRead)
  const draft = repeated.body.data as DraftVO
  const rejected = []
  for (const id of [paused, cancelled, completed, pausedChild, cancelledChild, attached]) {
    const rejectedStatus = await replace([item(id)], draft)
    rejected.push([rejectedStatus.status, rejectedStatus.body.code, conflicts(rejectedStatus.body.schedulingConflicts)])
  }
  const mcpReplace = async (entries: ReturnType<typeof item>[], current: DraftVO) => {
    const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' })
    try {
      await client.connect(new StdioClientTransport({
        command: process.execPath,
        args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
        env: { PLANLOOM_HOME: service.home },
      }))
      const result = await client.callTool({ name: 'replace_draft', arguments: {
        businessDate: date, draftId: current.draftId, baseDraftVersion: current.draftVersion,
        aiSummary: null, items: entries, unscheduledTasks: [],
      } })
      return result.structuredContent as { status?: number; code?: string; outcome?: string;
        schedulingConflicts?: SchedulingConflictVO[]; data?: DraftVO }
    } finally {
      await client.close()
    }
  }
  const sameDay = await mcpReplace([item(prerequisite), item(downstream, '11:10', '12:00')], draft)
  const lockedFromMcp = await mcpReplace([item(downstream)], draft)
  const original = await read<DraftVO>('GET', draftPath)
  const shortBreak = await replace([item(prerequisite), item(independent, '11:05', '12:00')], draft)
  const itemsPath = '/drafts/' + draft.draftId + '/items'
  const { aiReason: _reason, ...downstreamItem } = item(downstream)
  const placement = { ...downstreamItem, timeRange: range('11:10', '12:00'), baseDraftVersion: draft.draftVersion }
  const lockedAdd = await send('POST', itemsPath, placement)
  expect(JSON.stringify([lockedAdd.status, lockedAdd.body.code,
    (lockedAdd.body.schedulingConflicts ?? []).map((row: SchedulingConflictVO) => row.dependency?.taskName),
  ], null, 2) + '\n').toMatchSnapshot('draft-task-locked-add.json')
  await completeTask(read, prerequisite, 0)
  const added = await send('POST', itemsPath, placement)
  const saved = added.body.data as DraftVO
  const downstreamPath = itemsPath + '/' + saved.items.find(row => row.task?.taskId === downstream)!.planItemId
  const undo = '/tasks/' + prerequisite + '/undo-completion'
  const undoPreview = await read<{ previewBasis: string }>('POST', undo + '/preview', { baseVersion: 1 })
  await read('POST', undo, { baseVersion: 1, previewBasis: undoPreview.previewBasis })
  const cancelledPrerequisite = await send('POST', '/tasks/' + prerequisite + '/cancel', { baseVersion: 2 }, true)
  const edited = await send('PATCH', downstreamPath, { baseDraftVersion: saved.draftVersion, timeRange: range('11:20', '12:00') })
  const cancelledRead = await read<DraftVO>('GET', draftPath, undefined, true)
  await page.goto(service.url + '/day/' + date + '/draft')
  const dependencyLabel = await page.getByText('前置 · 依赖已取消', { exact: true }).textContent()
  await read('POST', '/tasks/' + prerequisite + '/restore', { baseVersion: 3 }, true)
  await completeTask(read, prerequisite, 4)
  const satisfied = await read<DraftVO>('GET', draftPath, undefined, true)
  const pausedEdit = await send('PATCH', downstreamPath, {
    baseDraftVersion: satisfied.draftVersion, taskId: paused,
  })
  const pausedDraft = pausedEdit.body.data as DraftVO
  await page.goto(service.url + '/day/' + date + '/draft')
  const reason = await page.getByText('任务已暂停', { exact: true }).textContent()
  await page.getByRole('button', { name: '修改暂停的父任务', exact: true }).click()
  const edit = page.getByRole('dialog', { name: '编辑计划项' })
  await edit.getByRole('combobox', { name: '关联任务', exact: true }).locator('option[value="' + downstream + '"]').waitFor({ state: 'attached' })
  await edit.getByRole('combobox', { name: '关联任务', exact: true }).selectOption(downstream)
  await edit.getByRole('button', { name: '保存', exact: true }).click()
  await edit.waitFor({ state: 'hidden' })
  const updated = await read<DraftVO>('GET', draftPath, undefined, true)
  const accepted = await mcpReplace([item(downstream)], updated)
  const acceptedRead = await read<DraftVO>('GET', draftPath)
  expect(JSON.stringify({
    initial: [initial.status, repeated.status, initialRead.items[0].kind, initialRead.items[0].title,
      initialRead.items[0].task?.goalPath, conflicts(initialRead.schedulingConflicts)],
    rejected,
    dependent: [sameDay.status, sameDay.code, conflicts(sameDay.schedulingConflicts ?? [])],
    fromMcp: {
      blocked: [lockedFromMcp.status, lockedFromMcp.code, conflicts(lockedFromMcp.schedulingConflicts ?? [])],
      unchanged: [original.draftVersion === draft.draftVersion, original.items.map(row => row.title)],
      accepted: [accepted.outcome, accepted.data?.items.map(row => row.title), acceptedRead.items.map(row => row.title)],
    },
    shortBreak: [shortBreak.status, shortBreak.body.code, shortBreak.body.schedulingConflicts[0].missingBreak],
    webSaved: [added.status, conflicts(saved.schedulingConflicts)],
    webEdited: [cancelledPrerequisite.status, edited.status, edited.body.code, cancelledRead.draftVersion === saved.draftVersion,
      conflicts(edited.body.schedulingConflicts), conflicts(cancelledRead.schedulingConflicts), dependencyLabel],
    completedPrerequisite: conflicts(satisfied.schedulingConflicts),
    relinked: [pausedEdit.status, conflicts(pausedDraft.schedulingConflicts), reason, updated.items[1].title],
  }, null, 2) + '\n').toMatchSnapshot('draft-task-http.json')
})

test('发布按当前任务状态和实际前置完成重新校验，并保留任务身份', async ({ page, service }) => {
  const { read, send, task, item, replace, configureSchedule } = await session(page, service)
  await configureSchedule()
  const prerequisite = await task('发布前置')
  const first = await task('发布后续', { dependencies: [{ dependsOnTaskId: prerequisite }] })
  const added = await replace([])
  const base = added.body.data as DraftVO
  const { aiReason: _reason, ...fields } = item(first)
  await completeTask(read, prerequisite, 0)
  const draft = await read<DraftVO>('POST', '/drafts/' + base.draftId + '/items', {
    ...fields, baseDraftVersion: base.draftVersion,
  })
  const plan = '/days/' + date
  const history = plan + '/plan-versions'
  const undo = '/tasks/' + prerequisite + '/undo-completion'
  const preview = await read<{ previewBasis: string }>('POST', undo + '/preview', { baseVersion: 1 })
  await read('POST', undo, { baseVersion: 1, previewBasis: preview.previewBasis })
  const publish = () => send('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  const attempts = []
  for (const [action, baseVersion] of [['pause', 0], ['cancel', 2]] as const) {
    await read('POST', '/tasks/' + first + '/' + action, { baseVersion }, true)
    const failed = await publish()
    const versions = await read<PlanVersionPageVO>('GET', history)
    attempts.push([failed.status, failed.body.code,
      failed.body.schedulingConflicts.map((row: SchedulingConflictVO) =>
        [row.type, row.notSchedulable?.reason ?? row.dependency?.taskName]),
      versions.items.length])
    await read('POST', '/tasks/' + first + (action === 'pause' ? '/resume' : '/restore'), { baseVersion: baseVersion + 1 }, true)
  }
  const unmet = await publish()
  await completeTask(read, prerequisite, 2)
  const published = await publish()
  const current = await read<DayPlanVO>('GET', plan)
  const versions = await read<PlanVersionPageVO>('GET', history)
  const entry = (row: { kind: string; planItemId: string; title: string; task?: { taskId: string } }) =>
    [row.kind, row.title, row.task?.taskId === first, row.planItemId === draft.items[0]?.planItemId]
  expect(JSON.stringify({
    attempts,
    unmet: [unmet.status, unmet.body.code, unmet.body.schedulingConflicts?.map((row: SchedulingConflictVO) => row.type)],
    published: published.status,
    current: current.items.map(entry),
    versions: versions.items.map(version => [version.versionNo, version.origin, version.items.map(entry)]),
  }, null, 2) + '\n').toMatchSnapshot('published-task-http.json')
})

test('正式计划新增并移动任务，保留各版任务身份、排程冲突与来源', async ({ page, service }) => {
  const { read, send, task, item, replace, configureSchedule } = await session(page, service)
  await configureSchedule()
  const first = await task('正式首项')
  const second = await task('正式新增的任务')
  const draft = (await replace([item(first)])).body.data as DraftVO
  await read('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  const plan = '/days/' + date
  const base = await read<DayPlanVO>('GET', plan)
  await read('POST', '/tasks/' + second + '/pause', { baseVersion: 0 }, true)
  const { aiReason: _reason, ...fields } = item(second, '11:20', '12:00')
  const inserted = await send('POST', plan + '/plan-items', { ...fields, basePlanVersion: base.formalPlan!.planVersion })
  const added = inserted.body.data as DayPlanItemVO | undefined
  await read('POST', '/tasks/' + second + '/resume', { baseVersion: 1 }, true)
  const moved = added ? await send('PATCH', '/plan-items/' + added.planItemId, {
    basePlanVersion: added.planVersion, timeRange: range('11:05', '12:00'),
  }) : undefined
  const adjusted = moved?.body.data as DayPlanItemVO | undefined
  await service.setClock('2026-11-18T00:00:00Z')
  const frozen = await read<DayPlanVO>('GET', plan)
  const history = await read<PlanVersionPageVO>('GET', plan + '/plan-versions')
  const match = (entry: { task?: { taskId: string }; planItemId: string }) =>
    entry.task?.taskId === second && entry.planItemId === added?.planItemId
  const start = (entry?: { startAt: string }) => entry?.startAt.substring(11, 16) ?? null
  expect(JSON.stringify({
    added: [inserted.status, added?.kind, added && match(added), added?.schedulingConflicts.map(row => row.notSchedulable?.reason)],
    moved: [moved?.status, adjusted?.kind, adjusted && match(adjusted), adjusted?.schedulingConflicts.map(row => row.missingBreak)],
    frozen: [frozen.day.planLayerFrozen, frozen.formalPlan?.lifeItemCount, frozen.items.map(row => [row.kind, row.title])],
    history: history.items.map(version => ({
      version: version.versionNo, final: version.isFinal, channel: version.change.channel, origin: version.origin,
      entries: version.items.filter(row => row.title === '正式新增的任务').map(row => [row.kind, match(row), start(row.timeRange)]),
      changes: version.changes.map(row => [row.kind, row.title, row.planItemId === added?.planItemId, start(row.before), start(row.after)]),
    })),
  }, null, 2) + '\n').toMatchSnapshot('formal-task-http.json')
})

test('正式计划拒绝新增和改排锁定任务，保留已发布的原安排', async ({ page, service }, info) => {
  const { read, send, task, item, replace, configureSchedule } = await session(page, service)
  await configureSchedule()
  const prerequisite = await task('准备简历')
  const placed = await task('核对职位', { dependencies: [{ dependsOnTaskId: prerequisite }] })
  const candidate = await task('模拟面试', { dependencies: [{ dependsOnTaskId: prerequisite }] })
  await completeTask(read, prerequisite, 0)
  const draft = (await replace([item(placed)])).body.data as DraftVO
  await read('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  const plan = '/days/' + date
  const original = await read<DayPlanVO>('GET', plan)
  const undo = '/tasks/' + prerequisite + '/undo-completion'
  const preview = await read<{ previewBasis: string }>('POST', undo + '/preview', { baseVersion: 1 })
  await read('POST', undo, { baseVersion: 1, previewBasis: preview.previewBasis })

  await page.goto(service.url + '/day/' + date)
  await page.getByRole('button', { name: '新增计划项', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新增计划项' })
  const select = dialog.getByRole('combobox', { name: '任务', exact: true })
  await select.locator('option[value="' + candidate + '"]').waitFor({ state: 'attached' })
  await select.selectOption(candidate)
  const selected = await dialog.getByText(/依赖锁定，等待前置任务/).innerText()
  await dialog.getByLabel('开始时刻').fill(date + 'T11:10')
  await dialog.getByLabel('结束时刻').fill(date + 'T12:00')
  const addedResult = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/plan-items')
    && response.request().method() === 'POST')
  await dialog.getByRole('button', { name: '新增', exact: true }).click()
  const added = await addedResult
  const browserError = await dialog.getByRole('alert').innerText()
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  const screenshot = info.outputPath('locked-plan-item.png')
  await dialog.screenshot({ path: screenshot })
  await info.attach('正式计划拒绝锁定任务', { path: screenshot, contentType: 'image/png' })

  const originalItem = original.items[0]
  const moved = await send('PATCH', '/plan-items/' + originalItem.planItemId, {
    basePlanVersion: originalItem.planVersion, timeRange: range('11:10', '12:00'),
  })
  const after = await read<DayPlanVO>('GET', plan)
  await service.setClock('2026-11-18T00:00:00Z')
  const frozen = await read<DayPlanVO>('GET', plan)
  const history = await read<PlanVersionPageVO>('GET', plan + '/plan-versions')
  const addProblem = await added.json()
  expect(JSON.stringify({
    selected, browserError, horizontalOverflow,
    added: [added.status(), addProblem.code, conflicts(addProblem.schedulingConflicts)],
    moved: [moved.status, moved.body.code, conflicts(moved.body.schedulingConflicts)],
    retained: [after.formalPlan?.planVersion === original.formalPlan?.planVersion,
      after.items.map(value => [value.title, value.planItemId === originalItem.planItemId,
        value.timeRange.startAt === originalItem.timeRange.startAt, conflicts(value.schedulingConflicts)])],
    frozen: [frozen.day.planLayerFrozen, history.items.map(version => [version.versionNo,
      version.items.map(value => [value.title, value.timeRange.startAt === originalItem.timeRange.startAt])])],
  }, null, 2) + '\n').toMatchSnapshot('formal-plan-dependency-lock.json')
})

async function publishTaskBoard(page: Page, service: Parameters<typeof session>[1], reason: string,
  captureMixedDraft?: () => Promise<void>) {
  const { read, task, item, replace, study, practice, tags, configureSchedule } = await session(page, service)
  const tag = (name: string) => tags.find(value => value.name === name)!.activityTagId
  await configureSchedule([
    { start: '04:00', end: '08:30', activityTagId: tag('睡眠') },
    { start: '08:30', end: '09:30', activityTagId: tag('复习') },
    { start: '09:30', end: '11:00', activityTagId: practice },
    { start: '11:00', end: '12:00', activityTagId: study },
    { start: '12:00', end: '13:30', activityTagId: tag('休息') },
    { start: '13:30', end: '15:30', activityTagId: practice },
    { start: '15:30', end: '16:00', activityTagId: study },
    { start: '16:00', end: '17:00', activityTagId: tag('工作'), fixedOccupied: true },
    { start: '17:00', end: '19:00', activityTagId: tag('用餐') },
    { start: '19:00', end: '20:30', activityTagId: study },
    { start: '20:30', end: '22:00', activityTagId: tag('运动') },
    { start: '22:00', end: '23:00', activityTagId: tag('自由') },
    { start: '23:00', end: '04:00', activityTagId: tag('睡眠') },
  ])
  const goal = await read<{ goal: { goal: { goalId: string } }; idMappings: { clientRef: string; id: string }[] }>(
    'POST', '/goals', { name: 'Java 后端', phases: [{ clientRef: 'project', name: '项目实践' }, { clientRef: 'prep', name: '面试准备' }] }, true)
  const goalId = goal.goal.goal.goalId
  const phase = (key: string) => goal.idMappings.find(row => row.clientRef === key)!.id
  const proposal = await read<{ pendingChangeId: string }>('POST', '/goals/' + goalId + '/phase-switches', {
    baseVersion: 0, startPhaseIds: [phase('project'), phase('prep')], completePhaseIds: [],
  }, true)
  await read('POST', '/pending-changes/' + proposal.pendingChangeId + '/confirm')
  const devOps = (await read<{ goal: { goal: { goalId: string } } }>('POST', '/goals', { name: 'DevOps' }, true)).goal.goal.goalId
  const attributed = async (name: string, start: string, end: string, activityTagId: string, phaseId: string, aiReason?: string) => {
    const taskId = await task(name, { attributions: [{ goalId, phaseId }], activityTagId })
    return { ...item(taskId, start, end), activityTagId, aiReason: aiReason ?? null }
  }
  const selected = await attributed('刷 MySQL 面试题', '11:10', '12:00', study, phase('prep'), reason)
  const docker = await task('Docker 入门：网络与数据卷', { attributions: [{ goalId: devOps }], activityTagId: practice })
  const browserRows = [
    await attributed('实现订单查询接口', '09:30', '11:00', practice, phase('project')),
    selected,
    { ...item(docker, '13:30', '14:30'), activityTagId: practice },
    await attributed('编写订单服务单元测试', '14:40', '15:30', practice, phase('project')),
    await attributed('算法练习：二叉树遍历', '19:00', '20:30', study, phase('prep')),
  ]
  const reviewItems = []
  if (captureMixedDraft) {
    const source = await task('Redis 持久化', { needsReview: true, activityTagId: tag('复习') })
    const path = '/tasks/' + source + '/complete'
    const preview = await read<{ previewBasis: string }>('POST', path + '/preview', { baseVersion: 0 })
    const done = await read<{ reviewSequenceId: string }>('POST', path, { baseVersion: 0, previewBasis: preview.previewBasis })
    reviewItems.push({ ...item(source, '08:30', '09:20'), activityTagId: tag('复习'),
      kind: 'REVIEW', review: { reviewSequenceId: done.reviewSequenceId, round: 1 } })
  }
  const response = await replace([...browserRows, ...reviewItems])
  if (response.status !== 201) throw new Error(JSON.stringify(response.body))
  const draft = response.body.data as DraftVO
  if (captureMixedDraft) await captureMixedDraft()
  await read('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })

  return { read, task, study, taskId: selected.taskId }
}

const futureTaskReason = '11月16日 估计进度 40%，执行位置「讲到 MVCC」，处置意愿为继续。'
const todayTaskReason = '属于进行中的面试准备阶段；上午学习时段容量足够，安排在订单接口之后。'

test('从正式日计划打开任务详情，再恢复日期、选中行和整页滚动', async ({ page, service }) => {
  const { task, study, taskId } = await publishTaskBoard(page, service, futureTaskReason)
  const planUrl = service.url + '/day/' + date
  await page.goto(planUrl)
  const heading = page.locator('.day-compact-heading h2')
  const row = page.locator('.day-item').filter({ hasText: '刷 MySQL 面试题' })
  await page.getByRole('button', { name: '刷 MySQL 面试题', exact: true }).click()
  await heading.getByText('刷 MySQL 面试题', { exact: true }).waitFor()
  const visual = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    visual.push({ viewport, horizontalOverflow: await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth) })
  }

  const openTask = heading.getByRole('link', { name: '刷 MySQL 面试题', exact: true })
  await page.evaluate(() => window.scrollTo(0, 120))
  await openTask.focus()
  const scroll = await page.evaluate(() => window.scrollY)
  await openTask.press('Enter')
  await page.waitForURL('**/tasks/' + taskId)
  const taskName = await page.getByRole('heading', { name: '刷 MySQL 面试题', exact: true }).textContent()
  await page.getByRole('link', { name: '日计划 · 11月17日', exact: true }).click()
  await page.waitForURL(planUrl)
  await heading.getByText('刷 MySQL 面试题', { exact: true }).waitFor()
  function position(before: number) {
    return page.evaluate(async position => {
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      return { scrolled: position > 0, restored: window.scrollY === position }
    }, before)
  }
  const restored = {
    businessDate: new URL(page.url()).pathname.split('/').at(-1),
    selected: await row.getAttribute('data-selected'),
    position: await position(scroll),
  }
  await page.evaluate(() => window.scrollTo(0, 40))
  await openTask.focus()
  const beforeBack = await page.evaluate(() => window.scrollY)
  await openTask.press('Enter')
  await page.waitForURL('**/tasks/' + taskId)
  await page.goBack()
  await page.waitForURL(planUrl)
  await heading.getByText('刷 MySQL 面试题', { exact: true }).waitFor()
  const browserBack = {
    selected: await row.getAttribute('data-selected'),
    position: await position(beforeBack),
  }

  const formalTask = await task('复核索引设计')
  await page.getByRole('button', { name: '新增计划项', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新增计划项' })
  const picker = dialog.getByRole('combobox', { name: '任务', exact: true })
  await picker.locator('option[value="' + formalTask + '"]').waitFor({ state: 'attached' })
  await picker.selectOption(formalTask)
  const selectedTag = await dialog.getByRole('combobox', { name: '活动标签', exact: true }).inputValue()
  await dialog.getByLabel('开始时刻').fill(date + 'T15:35')
  await dialog.getByLabel('结束时刻').fill(date + 'T15:55')
  await dialog.getByRole('button', { name: '新增', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  const created = page.locator('.day-item').filter({ hasText: '复核索引设计' })
  const liveConflict = await created.locator('.day-alert').textContent()

  expect(JSON.stringify({
    taskName, visual, restored, browserBack,
    creation: { activityTagInherited: selectedTag === study, liveConflict },
  }, null, 2) + '\n').toMatchSnapshot('formal-task-navigation.json')
})

for (const state of ['future', 'today'] as const) {
  test('日计划详情右栏 · ' + state, async ({ page, service }) => {
    const future = state === 'future'
    const { read, taskId } = await publishTaskBoard(page, service, future ? futureTaskReason : todayTaskReason)
    if (!future) await service.setClock(date + 'T06:20:00Z')
    const latest = async () => (await read<DayPlanVO>('GET', '/days/' + date))
      .items.find(entry => entry.task?.taskId === taskId)!
    const planned = await latest()
    const itemPath = '/plan-items/' + planned.planItemId
    const execution = itemPath + '/execution'
    if (!future) {
      await read('POST', itemPath + '/execution-segments', {
        baseVersion: planned.execution.version, timeRange: range('11:10', '11:55'),
      })
      await read('POST', execution + '/status', { baseVersion: (await latest()).execution.version, status: 'INCOMPLETE' })
      await read('POST', itemPath + '/quick-feedback', { kind: 'TIME_SHORT' })
    }
    await read('PATCH', execution, {
      baseVersion: (await latest()).execution.version,
      ...(future ? { note: '先做两道锁相关的题' }
        : { estimatedProgress: 40, executionPosition: '讲到 MVCC', issue: '间隙锁的加锁范围还不清楚', note: '明天先做两道锁相关的题' }),
    })
    await page.goto(service.url + '/day/' + date)
    await page.getByRole('button', { name: '刷 MySQL 面试题', exact: true }).click()
    const right = page.locator('.day-selected-item')
    await openDayExecution(page)
    const ordinary = []
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport)
      await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0) })
      ordinary.push({ viewport: viewport.width, horizontalOverflow: await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth) })
    }
    expect(JSON.stringify({
      ordinary,
      grouped: await right.getByText('位置、问题与处置意愿', { exact: true }).count(),
      noteFields: await right.getByRole('textbox', { name: '备注', exact: true }).count(),
    }, null, 2) + '\n').toMatchSnapshot('formal-task-details.json')
  })
}

test('未配置作息仍可在草稿加入两项任务并显示发布阻断', async ({ page, service }) => {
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
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    sample.push({
      viewport,
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      blocked: await page.getByRole('button', { name: '发布为正式计划', exact: true }).isDisabled(),
      items: await page.locator('.day-item-title').allTextContents(),
      goalPaths: await page.locator('.day-item-title + small').allTextContents(),
      publishReason: await page.locator('.draft-publish-conflict').textContent(),
      conflicts: await page.locator('[data-task-conflict] > div').allTextContents(),
      unscheduled: await page.getByText('未安排的任务（3）', { exact: true }).textContent(),
    })
  }
  expect(JSON.stringify(sample, null, 2) + '\n').toMatchSnapshot('draft-task-unconfigured.json')
})

test('Web 与 MCP 在草稿保存同轮复习时段，失效后显示排程冲突', async ({ page, service }) => {
  const { send, read, task, replace, study, configureSchedule } = await session(page, service)
  await configureSchedule()
  const parent = await task('父任务')
  const source = await task('刷 MySQL 面试题', { parentTaskId: parent, needsReview: true })
  const mismatch = await task('其它任务')
  const path = '/tasks/' + source + '/complete'
  const preview = await read<{ previewBasis: string }>('POST', path + '/preview', { baseVersion: 0 })
  const done = await read<{ reviewSequenceId: string }>('POST', path, { baseVersion: 0, previewBasis: preview.previewBasis })
  const review = { reviewSequenceId: done.reviewSequenceId, round: 1 }
  const initial = (await replace([])).body.data as DraftVO
  const itemsPath = '/drafts/' + initial.draftId + '/items'
  function item(start: string, end: string) {
    return { kind: 'REVIEW', review, taskId: source, activityTagId: study, timeRange: range(start, end) }
  }
  const valid = item('09:30', '10:00')
  const notCurrent = await send('POST', itemsPath, { ...valid, baseDraftVersion: 0, review: { ...review, round: 2 } })
  const crossDate = await send('POST', itemsPath, {
    ...valid, baseDraftVersion: 0, timeRange: { ...valid.timeRange, end: { local: '2026-11-18T04:30' } },
  })
  const wrongTask = await send('POST', itemsPath, { ...valid, baseDraftVersion: 0, taskId: mismatch })
  const wrongKind = await send('POST', itemsPath, { ...valid, baseDraftVersion: 0, kind: 'TASK' })
  const first = await send('POST', itemsPath, { ...valid, baseDraftVersion: 0 })
  if (first.status !== 201) throw new Error(JSON.stringify(first.body))
  const saved = first.body.data as DraftVO
  const second = await send('PUT', draftPath, {
    draftId: saved.draftId, baseDraftVersion: saved.draftVersion, aiSummary: null, unscheduledTasks: [],
    items: [
      { ...valid, planItemId: saved.items[0].planItemId, aiReason: null },
      { ...item('10:10', '10:50'), aiReason: null },
    ],
  }, true)
  if (second.status !== 200) throw new Error(JSON.stringify(second.body))
  const all = await read<DraftVO>('GET', draftPath)
  const brief = (draft: DraftVO) => draft.items.map(row => ({
    kind: row.kind, title: row.title, minutes: row.plannedMinutes, sameRound: row.review?.reviewSequenceId === review.reviewSequenceId,
    round: row.review?.round, dueDate: row.review?.dueDate,
  }))
  const playwright = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.goto(service.url + '/day/' + date + '/draft')
    await page.getByRole('heading', { name: '到期复习' }).waitFor()
    await page.evaluate(() => document.fonts.ready)
    playwright.push({ width: viewport.width,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) })
  }
  const dueColors = () => page.locator('.draft-due-rounds small').evaluateAll(nodes =>
    nodes.map(node => getComputedStyle(node).color))
  async function observeDueColors() {
    const observations = []
    for (const width of [390, 1440, 1366]) {
      await page.setViewportSize({ width, height: 900 })
      const compared = await page.locator('.draft-due-rounds small').evaluateAll(nodes => nodes.map(node => {
        const text = node.textContent!.trim()
        const expected = document.createElement('span')
        expected.style.color = 'var(--color-muted-foreground)'
        node.append(expected)
        const matchesToken = getComputedStyle(node).color === getComputedStyle(expected).color
        expected.remove()
        return [text.includes('不可排程') ? 'blocked' : 'due', matchesToken]
      }))
      observations.push({ width, compared })
    }
    return observations
  }
  const eligibleColors = await dueColors()
  const eligibleWidths = await observeDueColors()
  await page.getByRole('button', { name: '新增计划项', exact: true }).click()
  const form = page.getByRole('dialog', { name: '新增计划项' })
  await form.getByRole('radio', { name: /到期复习/ }).check()
  await form.getByRole('combobox', { name: '复习轮次' }).selectOption(review.reviewSequenceId)
  await form.getByRole('combobox', { name: '活动标签' }).selectOption(study)
  await form.getByLabel('开始时刻').fill(date + 'T11:00')
  await form.getByLabel('结束时刻').fill(date + 'T11:15')
  await form.getByRole('button', { name: '新增', exact: true }).click()
  await form.waitFor({ state: 'hidden' })
  await read('POST', '/tasks/' + parent + '/pause', { baseVersion: 0 }, true)
  const blocked = await read<DraftVO>('GET', draftPath)
  await page.reload()
  await page.getByText('上级任务已暂停或已取消', { exact: true }).first().waitFor()
  await page.locator('.draft-due-rounds small').filter({ hasText: '不可排程' }).waitFor()
  expect(JSON.stringify({ eligible: eligibleColors, blocked: await dueColors() }) + '\n')
    .toMatchSnapshot('draft-due-rounds-colors.json')
  expect(JSON.stringify({ eligible: eligibleWidths, blocked: await observeDueColors() }) + '\n')
    .toMatchSnapshot('draft-due-rounds-viewport-colors.json')
  const results = [notCurrent, crossDate, wrongTask, wrongKind]
  expect(JSON.stringify({
    web: brief(saved), mcp: brief(all), errors: results.map(row => [row.status, row.body.code]),
    blocked: blocked.schedulingConflicts.map(row => [row.type, row.notSchedulable?.reason]),
    uiCount: await page.locator('.day-item-title').filter({ hasText: '刷 MySQL 面试题' }).count(),
    layout: playwright.map(({ width, overflow }) => ({ width, overflow })),
  }, null, 2) + '\n').toMatchSnapshot('s3-review-draft.json')
})

test('正式复习计划重新校验发布、保留计划快照并能记录执行', async ({ page, service }) => {
  const { send, read, task, item, replace, study, configureSchedule } = await session(page, service)
  await configureSchedule()
  const parent = await task('上级任务')
  const source = await task('MySQL 索引原理', {
    parentTaskId: parent, needsReview: true, executionScope: 'B+ 树结构与覆盖索引', completionCriteria: '独立说明索引选择',
  })
  const path = '/tasks/' + source + '/complete'
  const preview = await read<{ previewBasis: string }>('POST', path + '/preview', { baseVersion: 0 })
  const done = await read<{ reviewSequenceId: string }>('POST', path, { baseVersion: 0, previewBasis: preview.previewBasis })
  const review = { reviewSequenceId: done.reviewSequenceId, round: 1 }
  const draft = (await send('PUT', draftPath, {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{ ...item(source, '09:30', '10:00'), kind: 'REVIEW', review }],
  }, true)).body.data as DraftVO
  await read('POST', '/tasks/' + parent + '/pause', { baseVersion: 0 }, true)
  const publish = '/drafts/' + draft.draftId + '/publish'
  const rejected = await send('POST', publish, { baseDraftVersion: draft.draftVersion })
  await read('POST', '/tasks/' + parent + '/resume', { baseVersion: 1 }, true)
  await read('POST', publish, { baseDraftVersion: draft.draftVersion })
  const plan = '/days/' + date
  const original = (await read<DayPlanVO>('GET', plan)).items[0]
  if (!original.review) throw new Error('正式计划没有读重复习轮次')
  const added = await read<DayPlanItemVO>('POST', plan + '/plan-items', {
    basePlanVersion: original.planVersion, kind: 'REVIEW', review, activityTagId: study, timeRange: range('10:10', '10:30'),
  })
  const addedPath = '/plan-items/' + added.planItemId
  const moved = await read<DayPlanItemVO>('PATCH', addedPath, { basePlanVersion: added.planVersion, timeRange: range('10:10', '10:35') })
  const removed = await send('DELETE', addedPath + '?basePlanVersion=' + moved.planVersion)
  const versions = await read<PlanVersionPageVO>('GET', plan + '/plan-versions')
  await service.setClock('2026-11-17T01:30:00Z')
  await read('POST', '/tasks/' + parent + '/pause', { baseVersion: 2 }, true)
  const blocked = (await read<DayPlanVO>('GET', plan)).items[0]
  const planUrl = service.url + '/day/' + date
  await page.goto(planUrl)
  await page.getByRole('button', { name: 'MySQL 索引原理', exact: true }).waitFor()
  await openDayExecution(page)
  const scope = page.getByText('复习范围与完成标准', { exact: true })
  await scope.click()
  const warning = await page.getByText('上级任务已暂停或已取消', { exact: true }).first().textContent()
  const id = '/plan-items/' + original.planItemId
  const observingTimer = page.waitForResponse(response => response.url().endsWith(id + '/timer') && response.request().method() === 'POST')
  await page.getByRole('button', { name: '开始计时', exact: true }).first().click()
  const timer = (await (await observingTimer).json()).data as { segmentId: string; version: number }
  await page.getByText(/计时中/).first().waitFor()
  await service.setClock('2026-11-17T01:46:00Z')
  await read('POST', '/execution-segments/' + timer.segmentId + '/stop', { baseVersion: timer.version })
  await page.reload()
  await openDayExecution(page)
  await page.getByRole('button', { name: '补录时段', exact: true }).click()
  const backfill = page.getByRole('dialog', { name: '补录时段' })
  await backfill.getByLabel('开始时刻').fill(date + 'T09:00')
  await backfill.getByLabel('结束时刻').fill(date + 'T09:12')
  await backfill.getByRole('button', { name: '保存', exact: true }).click()
  await backfill.waitFor({ state: 'hidden' })
  await page.getByText('复习范围与完成标准', { exact: true }).click()
  const after = (await read<DayPlanVO>('GET', plan, undefined, true)).items[0]
  const detail = {
    relation: original.review.sourceTaskName,
    round: original.review.round,
    lockedScope: original.review.lockedScope,
    completionCriteria: original.review.completionCriteria,
    sameDayItems: added.review?.roundPlanItems.length,
  }
  const sourceConflicts = rejected.body.schedulingConflicts as SchedulingConflictVO[]
  expect(JSON.stringify({
    publication: [rejected.status, rejected.body.code, sourceConflicts.map(row => row.notSchedulable?.reason)],
    detail, formalWarning: blocked.schedulingConflicts.map(row => row.notSchedulable?.reason), warning,
    changes: versions.items.map(version => ({
      version: version.versionNo, changes: version.changes.map(row => row.kind),
      rounds: version.items.map(row => row.review?.round),
    })),
    edits: [added.plannedMinutes, moved.plannedMinutes, removed.status],
    execution: [after.execution.actualSeconds, after.execution.segments.map(segment => segment.state), after.allowedActions],
    scopeText: await page.getByText('B+ 树结构与覆盖索引', { exact: true }).count(),
  }, null, 2) + '\n').toMatchSnapshot('s3-formal-review-items.json')
})

test('混合任务和复习的正式计划及草稿在两个视口可读', async ({ page, service }) => {
  const records = []
  const sizes = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]
  async function capture(kind: '草稿' | '正式计划') {
    for (const viewport of sizes) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.evaluate(() => document.fonts.ready)
      records.push({ kind, width: viewport.width, overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) })
    }
  }
  await publishTaskBoard(page, service, futureTaskReason, async () => {
    await page.goto(service.url + '/day/' + date + '/draft')
    await page.getByRole('button', { name: 'Redis 持久化', exact: true }).waitFor()
    await capture('草稿')
  })
  await page.goto(service.url + '/day/' + date)
  await page.getByRole('button', { name: '刷 MySQL 面试题', exact: true }).click()
  await page.getByRole('heading', { name: '刷 MySQL 面试题', exact: true }).waitFor()
  await capture('正式计划')
  expect(JSON.stringify(records, null, 2) + '\n').toMatchSnapshot('s3-mixed-review-layout.json')
})

test('复习达标以承载业务日逐轮推进，重放和拒绝保持事实', async ({ page, service }) => {
  const { send, read, task, item, study, configureSchedule } = await session(page, service)
  await configureSchedule()
  const taskId = await task('MySQL 索引原理', {
    needsReview: true, executionScope: '索引结构与常见失效场景', completionCriteria: '不看笔记独立复述',
  })
  const taskPath = '/tasks/' + taskId
  const { previewBasis } = await read<{ previewBasis: string }>('POST', taskPath + '/complete/preview', { baseVersion: 0 })
  const { reviewSequenceId } = await read<{ reviewSequenceId: string }>('POST', taskPath + '/complete', { baseVersion: 0, previewBasis })
  const sequence = '/review-sequences/' + reviewSequenceId
  const route = (round: number) => sequence + '/rounds/' + round + '/pass'
  const review = (round: number) => ({ reviewSequenceId, round })
  const { body: { data: draft } } = await send('PUT', draftPath, {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [
      { ...item(taskId, '09:30', '10:00'), kind: 'REVIEW', review: review(1) },
      { ...item(taskId, '10:10', '10:30'), kind: 'REVIEW', review: review(1) },
    ],
  }, true)
  await read('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  const layout = []
  async function capture(label: string) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready)
      layout.push({ label, width: viewport.width, overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) })
    }
  }
  const plan = '/days/' + date
  const [one, two] = (await read<DayPlanVO>('GET', plan)).items
  const first = { baseVersion: 0, carrier: { planItemId: one.planItemId } }
  const early = await send('POST', route(1), first)
  await service.setClock('2026-11-17T02:00:00Z')
  const mcp = await send('POST', route(1), first, true)
  const now = await read<DayPlanVO>('GET', plan)
  await page.goto(service.url + '/day/' + date)
  const gate = Promise.withResolvers<void>()
  const confirmationPattern = '**' + route(1)
  await page.route(confirmationPattern, async request => {
    await gate.promise
    await request.continue()
  })
  await openDayExecution(page)
  const confirming = page.waitForResponse(response => response.url().endsWith(route(1)) && response.request().method() === 'POST')
  await page.getByRole('button', { name: '确认复习达标', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认复习达标' })
  await dialog.getByRole('button', { name: '确认达标', exact: true }).click()
  const submitDisabled = await dialog.getByRole('button', { name: '提交中…', exact: true }).isDisabled()
  gate.resolve()
  const confirmation = await confirming
  await page.unroute(confirmationPattern)
  const key = (await confirmation.request().allHeaders())['idempotency-key']
  const firstResult = await confirmation.json()
  await dialog.waitFor({ state: 'hidden' })
  await page.getByText(/第 1 轮已于.*确认达标/).waitFor()
  await page.getByText('复习范围与完成标准', { exact: true }).click()
  await capture('本轮已达标')
  const replay = await send('POST', route(1), first, false, key)
  const repeat = await send('POST', route(1), { ...first, carrier: { planItemId: two.planItemId } })
  const history = await read<import('../src/features/task/types/task').TaskDetail>('GET', taskPath)
  const after = await read<DayPlanVO>('GET', plan)
  async function carrier(round: number, businessDate: string) {
    return read<{ unplannedActivityId: string; version: number }>(
      'POST', '/days/' + businessDate + '/unplanned-activities',
      { name: '复习练习 ' + round, taskId, activityTagId: study, review: review(round) },
    )
  }
  async function openActivityPass(businessDate: string, round: number) {
    await page.goto(service.url + '/day/' + businessDate)
    await page.getByRole('button', { name: '复习练习 ' + round, exact: true }).click()
    await openDayExecution(page)
    await page.getByRole('button', { name: '确认复习达标', exact: true }).click()
    return page.getByRole('dialog', { name: '确认复习达标' })
  }
  async function rejectedActivity(businessDate: string, round: number, reason: string,
    intervention?: () => Promise<void>) {
    const prompt = await openActivityPass(businessDate, round)
    await intervention?.()
    const notified = page.waitForResponse(response => response.url().endsWith(route(round)) && response.request().method() === 'POST')
    await prompt.getByRole('button', { name: '确认达标', exact: true }).click()
    const response = await notified
    const body = await response.json()
    await prompt.waitFor({ state: 'hidden' })
    await page.getByRole('alert').filter({ hasText: body.detail }).waitFor()
    await capture(reason, 'day-review_变体_复习补确认被拒绝_' + reason)
    return { status: response.status(), body }
  }
  await service.setClock('2027-02-20T04:00:00Z')
  const outcome = (reply: Awaited<ReturnType<typeof send>>) => [reply.status, reply.body.code]
  const passBody = (baseVersion: number, unplannedActivityId: string) => ({ baseVersion, carrier: { unplannedActivityId } })
  const voided = await carrier(2, '2026-11-20')
  await read('POST', '/unplanned-activities/' + voided.unplannedActivityId + '/void', { baseVersion: voided.version })
  const noCarrier = await send('POST', route(2), passBody(1, voided.unplannedActivityId))
  const nonCurrent = await send('POST', route(3), passBody(1, voided.unplannedActivityId))
  const second = await carrier(2, '2026-11-21')
  const pass2 = await send('POST', route(2), passBody(1, second.unplannedActivityId))
  if (pass2.status !== 201) throw new Error(JSON.stringify(pass2.body))
  await carrier(3, '2026-11-20')
  await carrier(3, '2026-11-22')
  const wrongOrder = await rejectedActivity('2026-11-20', 3, '颠倒轮次顺序')
  const notDue = await rejectedActivity('2026-11-22', 3, '早于到期日')
  await read('POST', sequence + '/pause', { baseVersion: 2 })
  const third = await carrier(3, '2026-11-28')
  const paused = await send('POST', route(3), passBody(3, third.unplannedActivityId))
  await read('POST', sequence + '/resume', { baseVersion: 3 })
  let pass3: Awaited<ReturnType<typeof send>> | undefined
  const stale = await rejectedActivity('2026-11-28', 3, '已达标', async () => {
    pass3 = await send('POST', route(3), passBody(4, third.unplannedActivityId))
    if (pass3.status !== 201) throw new Error(JSON.stringify(pass3.body))
  })
  if (!pass3) throw new Error('未读回第三轮达标结果')
  const fourth = await carrier(4, '2026-12-12')
  const pass4 = await send('POST', route(4), passBody(5, fourth.unplannedActivityId))
  const fifth = await carrier(5, '2027-01-11')
  const pass5 = await send('POST', route(5), passBody(6, fifth.unplannedActivityId))
  const sequenceView = (row: import('../src/features/repetition/types/repetition').ReviewSequence) => ({
    status: row.status, version: row.version, rounds: row.rounds.map(fact => [fact.dueDate, fact.passBusinessDate]),
  })
  expect(JSON.stringify({
    before: [outcome(early), outcome(mcp), now.items.map(row => row.allowedActions.includes('CONFIRM_REVIEW_PASS'))],
    first: [confirmation.status(), sequenceView(firstResult.data), sequenceView(history.review.sequences[0])],
    submitDisabled,
    replay: [outcome(replay), sequenceView(replay.body.data)],
    repeat: outcome(repeat),
    sameDay: after.items.map(row => [row.review?.passedAt, row.execution.status, row.allowedActions.includes('CONFIRM_REVIEW_PASS')]),
    invalid: [outcome(noCarrier), outcome(nonCurrent), outcome(wrongOrder), outcome(notDue), outcome(paused), outcome(stale)],
    remaining: [pass2, pass3, pass4, pass5].map(response => [outcome(response), sequenceView(response.body.data)]),
  }, null, 2) + '\n').toMatchSnapshot('s3-review-pass.json')
  expect(JSON.stringify(layout, null, 2) + '\n').toMatchSnapshot('s3-review-pass-layout.json')
})

test('撤销有效复习达标才释放承载记录，合法撤销只影响序列', async ({ page, service }) => {
  const { send, read, task, item, study, tags, configureSchedule } = await session(page, service)
  const reviewTag = tags.find(tag => tag.builtinCode === 'REVIEW')!.activityTagId
  await configureSchedule([{ start: '04:00', end: '04:00', activityTagId: reviewTag }])
  const make = async (name: string) => {
    const id = await task(name, { needsReview: true, executionScope: 'B+ 树结构、聚簇索引与二级索引、覆盖索引、最左前缀、索引下推',
      completionCriteria: '不看资料讲清 B+ 树查找过程，并独立判断 5 条 SQL 是否走索引' })
    const taskPath = '/tasks/' + id
    const { previewBasis } = await read<{ previewBasis: string }>('POST', taskPath + '/complete/preview', { baseVersion: 0 })
    const { reviewSequenceId } = await read<{ reviewSequenceId: string }>('POST', taskPath + '/complete', { baseVersion: 0, previewBasis })
    return { id, taskPath, seq: reviewSequenceId }
  }
  const scheduled = await make('MySQL 索引原理')
  const eventual = await make('准备重做第五轮')
  const abandoned = await make('误确认任务完成')
  const passRoute = (seq: string, round: number) => '/review-sequences/' + seq + '/rounds/' + round + '/pass'
  const { body: { data: draft } } = await send('PUT', draftPath, {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [
      { ...item(scheduled.id, '08:00', '08:20'), activityTagId: reviewTag, kind: 'REVIEW', review: { reviewSequenceId: scheduled.seq, round: 1 } },
      { ...item(scheduled.id, '08:30', '09:20'), activityTagId: reviewTag, kind: 'REVIEW', review: { reviewSequenceId: scheduled.seq, round: 1 } },
    ],
  }, true)
  await read('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  await service.setClock('2026-11-17T02:05:00Z')
  const plan = '/days/' + date
  const carrier = (await read<DayPlanVO>('GET', plan)).items[0]
  type ReviewSequence = import('../src/features/repetition/types/repetition').ReviewSequence
  await read('POST', passRoute(scheduled.seq, 1), { baseVersion: 0, carrier: { planItemId: carrier.planItemId } })
  const outcome = (reply: Awaited<ReturnType<typeof send>>) => [reply.status, reply.body.code]
  const remove = () => send('DELETE', '/plan-items/' + carrier.planItemId + '?basePlanVersion=' + carrier.planVersion)
  const planBlocked = await remove()
  type TaskDetail = import('../src/features/task/types/task').TaskDetail
  type TaskExecutionHistoryPage = import('../src/features/task/types/task').TaskExecutionHistoryPage
  const reviewHistory = async () => {
    const entries = (days: TaskDetail['recentExecutionDays']) => days.flatMap(day => day.entries.map(entry =>
      [entry.kind, entry.reviewRound, entry.executionStatus, entry.actualSeconds, entry.reviewPassConfirmedAt]))
    const detail = await read<TaskDetail>('GET', scheduled.taskPath)
    const history = await read<TaskExecutionHistoryPage>('GET', scheduled.taskPath + '/execution-history')
    return { recent: entries(detail.recentExecutionDays), paged: entries(history.items) }
  }
  const browserReviewHistory = async () => {
    await page.goto(service.url + scheduled.taskPath)
    await page.locator('.task-history-panel > summary').click()
    const facts = page.locator('.task-history-facts > div:has(> dt:text-is("复习")) dd')
    return {
      labels: await facts.allTextContents(),
      confirmations: await facts.locator('time').evaluateAll(times => times.map(time => time.getAttribute('datetime'))),
    }
  }
  const withPlanPass = await reviewHistory()
  const shownPlanPass = await browserReviewHistory()
  await page.goto(service.url + '/day/' + date)
  await openDayExecution(page)
  const undoAction = page.getByRole('button', { name: '撤销达标', exact: true })
  await undoAction.waitFor()
  await page.getByText('请先撤销达标，再删除计划项', { exact: true }).waitFor()
  await page.getByText('复习范围与完成标准', { exact: true }).click()
  const layout = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.getByText('复习范围与完成标准', { exact: true }).waitFor()
    await page.evaluate(() => document.fonts.ready)
    layout.push({ width: viewport.width, overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) })
  }
  await undoAction.click()
  const undoDialog = page.getByRole('dialog', { name: '撤销复习达标' })
  await undoDialog.getByRole('button', { name: '确认撤销', exact: true }).click()
  await undoDialog.waitFor({ state: 'hidden' })
  const afterPlanUndo = (await read<DayPlanVO>('GET', plan)).items[0]
  const afterPlanPassRevoked = await reviewHistory()
  const removed = await remove()
  const addActivity = (owner: Awaited<ReturnType<typeof make>>, round: number, day: string) =>
    read<{ unplannedActivityId: string; version: number }>('POST', '/days/' + day + '/unplanned-activities', {
      name: '复习 ' + round, activityTagId: study, taskId: owner.id, review: { reviewSequenceId: owner.seq, round },
    })
  const passActivity = (owner: Awaited<ReturnType<typeof make>>, round: number, baseVersion: number, activityId: string) =>
    read<ReviewSequence>('POST', passRoute(owner.seq, round), { baseVersion, carrier: { unplannedActivityId: activityId } })
  const activity = await addActivity(scheduled, 1, date)
  const result = await passActivity(scheduled, 1, 2, activity.unplannedActivityId)
  await read('POST', '/review-sequences/' + scheduled.seq + '/pause', { baseVersion: result.version })
  const withActivityPass = await reviewHistory()
  const shownActivityPass = await browserReviewHistory()
  const activityPath = '/unplanned-activities/' + activity.unplannedActivityId
  const voidBefore = await send('POST', activityPath + '/void', { baseVersion: activity.version })
  const unmark = await send('PATCH', activityPath, { baseVersion: activity.version, review: null })
  const view = await read<DayPlanVO>('GET', plan)
  const paused = await read<ReviewSequence>('POST', passRoute(scheduled.seq, 1) + '/undo', { baseVersion: result.version + 1 })
  const afterActivityPassRevoked = await reviewHistory()
  const voidAfter = await send('POST', activityPath + '/void', { baseVersion: activity.version })
  await service.setClock('2027-02-20T04:00:00Z')
  const dates = ['2026-11-17', '2026-11-20', '2026-11-27', '2026-12-11', '2027-01-10']
  const passRecords = []
  for (let index = 0; index < dates.length; index++) {
    const record = await addActivity(eventual, index + 1, dates[index])
    passRecords.push(record)
    await passActivity(eventual, index + 1, index, record.unplannedActivityId)
  }
  const later = await send('POST', passRoute(eventual.seq, 1) + '/undo', { baseVersion: 5 })
  const stillBlocked = await send('POST', '/unplanned-activities/' + passRecords[0].unplannedActivityId + '/void', { baseVersion: 0 })
  const mcp = await send('POST', passRoute(eventual.seq, 5) + '/undo', { baseVersion: 5 }, true)
  const ended = await read<ReviewSequence>('POST', passRoute(eventual.seq, 5) + '/undo', { baseVersion: 5 })
  const missing = await send('POST', passRoute(eventual.seq, 5) + '/undo', { baseVersion: ended.version })
  const history = await read<import('../src/features/audit/types/history').HistoryPage>(
    'GET', '/history/REVIEW_SEQUENCE/' + eventual.seq + '?limit=2')
  const statusHistory = history.items.map(entry => [entry.operationType, entry.changes.map(change => change.field)])
  const archive = await addActivity(abandoned, 1, date)
  await passActivity(abandoned, 1, 0, archive.unplannedActivityId)
  const undoCompletion = abandoned.taskPath + '/undo-completion'
  const { previewBasis } = await read<{ previewBasis: string }>('POST', undoCompletion + '/preview', { baseVersion: 1 })
  await read('POST', undoCompletion, { baseVersion: 1, previewBasis })
  const voided = await send('POST', passRoute(abandoned.seq, 1) + '/undo', { baseVersion: 2 })
  const db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  let markers
  try {
    markers = db.prepare(`SELECT count(*) AS confirmed,
      sum(revoked_operation_id IS NOT NULL) AS revoked,
      sum(revoked_at >= confirmed_at) AS revocationKept
      FROM review_pass WHERE review_sequence_id = ?`).get(eventual.seq)
  } finally {
    db.close()
  }
  expect(JSON.stringify({
    markers,
    reviewHistory: { withPlanPass, afterPlanPassRevoked, withActivityPass, afterActivityPassRevoked,
      shownPlanPass, shownActivityPass },
    planBlocked: outcome(planBlocked), planStill: [afterPlanUndo.planVersion, afterPlanUndo.review?.passedAt, afterPlanUndo.execution.status],
    removed: outcome(removed),
    activity: [outcome(voidBefore), outcome(unmark), view.unplannedActivities[0].blockedActions,
      paused.status, paused.rounds[0].dueDate, paused.rounds[0].passBusinessDate, outcome(voidAfter)],
    older: [outcome(later), outcome(stillBlocked), outcome(mcp)],
    ended: [ended.status, ended.version, ended.rounds[4].dueDate, ended.rounds[4].passBusinessDate],
    invalid: [outcome(missing), outcome(voided)],
    statusHistory,
    layout,
  }, null, 2) + '\n').toMatchSnapshot('s3-undo-review-pass.json')
})

test('隔离打包 JAR 从完成任务走到复盘确认、统计与变更追溯', async ({ page, service }) => {
  const preflight = await service.health()
  const { send, read, task, item, configureSchedule } = await session(page, service)
  const [health, space] = await Promise.all([service.health(), service.readWorkspace()])
  await configureSchedule()
  const taskId = await task('S3 联验：讲清索引选择', {
    needsReview: true, completionCriteria: '独立解释复合索引的最左前缀',
  })
  const complete = '/tasks/' + taskId + '/complete'
  const { previewBasis } = await read<{ previewBasis: string }>('POST', complete + '/preview', { baseVersion: 0 })
  const { reviewSequenceId } = await read<{ reviewSequenceId: string }>('POST', complete, { baseVersion: 0, previewBasis })
  const review = { reviewSequenceId, round: 1 }
  const draftResult = await send('PUT', draftPath, {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{ ...item(taskId, '09:30', '10:00'), kind: 'REVIEW', review }],
  }, true)
  if (draftResult.status >= 400) throw new Error(JSON.stringify(draftResult))
  const draft = draftResult.body.data as DraftVO

  const route = service.url + '/day/' + date
  await page.goto(route + '/draft')
  const draftTitle = await page.getByText('S3 联验：讲清索引选择', { exact: true }).first().innerText()
  await page.getByRole('button', { name: '发布为正式计划', exact: true }).click()
  await page.getByRole('button', { name: '确认发布', exact: true }).click()
  await page.waitForURL('**/day/' + date)

  const day = '/days/' + date
  const formal = await read<DayPlanVO>('GET', day)
  const planItem = formal.items[0]
  const planRow = '/plan-items/' + planItem.planItemId
  await service.setClock('2026-11-17T01:30:00Z')
  await page.goto(route)
  const start = page.waitForResponse(response => response.url().endsWith(planRow + '/timer')
    && response.request().method() === 'POST')
  await page.getByRole('button', { name: '开始计时', exact: true }).first().click()
  const started = await start
  if (!started.ok()) throw new Error(await started.text())
  await service.setClock('2026-11-17T01:40:00Z')
  await page.reload()
  await page.getByRole('button', { name: '暂停计时', exact: true }).click()
  await page.getByRole('button', { name: /开始计时|继续计时/ }).first().waitFor()
  await openDayExecution(page)
  await page.getByRole('button', { name: '确认复习达标', exact: true }).click()
  const pass = page.getByRole('dialog', { name: '确认复习达标', exact: true })
  await pass.getByRole('button', { name: '确认达标', exact: true }).click()
  await pass.waitFor({ state: 'hidden' })
  await page.getByText(/第 1 轮已于.*确认达标/).waitFor()

  const reviewPath = day + '/review'
  await page.goto(route + '/review')
  await page.locator('#review-PLAN_ITEM-' + planItem.planItemId).getByRole('button', { name: /讲清索引选择/ }).click()
  await page.getByRole('button', { name: '补录时段', exact: true }).click()
  const backfill = page.getByRole('dialog', { name: '补录时段', exact: true })
  await backfill.getByLabel('开始时刻').fill(date + 'T09:00')
  await backfill.getByLabel('结束时刻').fill(date + 'T09:05')
  await backfill.getByRole('button', { name: '保存', exact: true }).click()
  await backfill.waitFor({ state: 'hidden' })
  await page.getByText('位置、问题与处置意愿', { exact: true }).click()
  await page.getByRole('combobox', { name: '处置意愿', exact: true }).selectOption('CONTINUE')
  const dispositionSaved = page.waitForResponse(response => response.url().endsWith(planRow + '/execution')
    && response.request().method() === 'PATCH')
  await page.getByRole('button', { name: '保存处置意愿', exact: true }).click()
  const saved = await dispositionSaved
  if (!saved.ok()) throw new Error(await saved.text())
  await page.getByRole('button', { name: '确认今日复盘', exact: true }).click()
  const confirm = page.getByRole('dialog', { name: '确认今日复盘？', exact: true })
  await confirm.getByRole('button', { name: '确认复盘', exact: true }).click()
  await confirm.waitFor({ state: 'hidden' })
  await page.getByText('复盘 · 已确认', { exact: true }).waitFor()

  type Review = import('../src/features/dayreview/types/dayreview').DayReviewVO
  const [checkedWeb, checkedMcp] = await Promise.all([
    read<Review>('GET', reviewPath), read<Review>('GET', reviewPath, undefined, true),
  ])
  const noCsrf = await page.request.post(service.url + '/api' + reviewPath + '/confirmation', {
    headers: { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'Idempotency-Key': randomUUID() },
  })

  const statsPath = '/stats?period=DAY&anchor=' + date
  type Stats = import('../src/features/stats/types/stats').StatsVO
  const stats = await read<Stats>('GET', statsPath)
  const mcpStats = await read<Stats>('GET', statsPath, undefined, true)
  await page.goto(service.url + statsPath)
  await page.getByText('计划预计时长', { exact: true }).waitFor()
  const statText = await page.locator('.stats-kpis dd').allTextContents()

  type History = import('../src/features/audit/types/history').HistoryPage
  const history = await read<History>('GET', '/history/TASK/' + taskId)
  await page.goto(service.url + '/tasks/' + taskId)
  await page.getByLabel('更多任务信息', { exact: true }).click()
  await page.locator('.task-detail-history-entry > summary').click()
  const historyPanel = page.getByRole('region', { name: '变更历史', exact: true })
  const visiblePass = await historyPanel.getByText('确认复习达标', { exact: true }).innerText()
  const visibleCarrier = await historyPanel.getByText('第 1 轮 · ' + date + ' · 计划项', { exact: true }).innerText()
  const db = new DatabaseSync(space.database.path, { readOnly: true })
  const confirmationAudit = (() => {
    try {
      return db.prepare(`SELECT c.business_date AS date, o.channel AS channel,
        o.operation_type AS operation, c.confirmed_at = o.occurred_at AS sameTime
        FROM day_review_confirmation c JOIN operation_record o ON o.id = c.operation_id`).all()
    } finally {
      db.close()
    }
  })()
  const webExecution = checkedWeb.items[0].item.execution
  const mcpExecution = checkedMcp.items[0].item.execution
  expect(JSON.stringify({
    isolated: [preflight.pid === service.pid, preflight.status === 'UP', health.pid === service.pid,
      health.status === 'UP', space.location.path === service.workspace, space.appDirectory.path === service.home],
    draft: [draftResult.status, draft.businessDate, draft.items[0].kind, draftTitle],
    published: [formal.formalPlan?.versionNo, planItem.kind, planItem.review?.round],
    execution: [webExecution.segments.length, webExecution.actualSeconds, webExecution.disposition?.kind,
      JSON.stringify(webExecution) === JSON.stringify(mcpExecution)],
    review: [checkedWeb.summary.plannedMinutes, checkedWeb.summary.plannedActualSeconds,
      checkedWeb.summary.totalActualSeconds, checkedWeb.confirmation, checkedMcp.confirmation],
    channels: { web: checkedWeb.items[0].item.allowedActions, mcp: checkedMcp.items[0].item.allowedActions,
      noCsrf: [noCsrf.status(), (await noCsrf.json()).code] },
    stats: [stats.measures.plannedMinutes, stats.measures.plannedActualSeconds, stats.measures.totalActualSeconds,
      stats.measures.recordedSegmentCount, JSON.stringify(stats.measures) === JSON.stringify(mcpStats.measures), statText],
    history: { visiblePass, visibleCarrier, operations: history.items.map(entry => [entry.operationType, entry.channel]) },
    confirmationAudit,
  }, null, 2) + '\n').toMatchSnapshot('s3-packaged-journey.json')
})
