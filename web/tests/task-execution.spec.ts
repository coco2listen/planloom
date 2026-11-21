import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import type { DayPlanVO, DraftVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO, WeekTemplatePreviewVO } from '../src/features/schedule/types/schedule'
import { test } from './isolated-server'

const date = '2026-11-19'
const range = (day: string, from: string, to: string) => ({
  start: { local: day + 'T' + from }, end: { local: day + 'T' + to },
})

async function session(page: Page, service: {
  url: string; workspace: string; mcpToken: () => Promise<string>; setClock: (instant: string) => Promise<void>;
}) {
  await service.setClock('2026-11-18T13:30:00Z')
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL('**/day/2026-11-18')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')
  if (!csrf) throw new Error('浏览器未取得 CSRF Cookie')
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function send(method: string, path: string, data?: object, bearer = false) {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { ...(bearer ? mcp : web), 'Idempotency-Key': randomUUID() }, data,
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
      effectiveFromDate: date, slots }
    const preview = await read<WeekTemplatePreviewVO>('POST', '/schedule/week-template/preview', template)
    await read('PUT', '/schedule/week-template', { ...template, previewBasis: preview.previewBasis })
    const draft = await read<DraftVO>('PUT', '/days/' + date + '/draft', {
      draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
      items: [{ kind: 'TASK', taskId, activityTagId, aiReason: null, timeRange: range(date, '09:00', '10:00') }],
    }, true)
    await read('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
    await service.setClock('2026-11-19T03:00:00Z')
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
