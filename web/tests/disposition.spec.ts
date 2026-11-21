import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Page } from '@playwright/test'
import type { DayPlanItemVO, DayPlanVO, DraftVO } from '../src/features/dayplan/types/dayplan'
import type { UnplannedActivityVO } from '../src/features/execution/types/execution'
import type { Problem } from '../src/types/api'
import { test } from './isolated-server'
import { componentEvidence } from './visual-evidence'

const date = '2026-11-16'
const title = '刷 MySQL 面试题'
const defer = { kind: 'DEFER', notBeforeDate: '2026-11-20' }
const pause = { kind: 'PAUSE' }
const keep = { kind: 'CONTINUE' }
const cancel = { kind: 'CANCEL' }

test.use({ initialClock: '2026-11-15T04:00:00Z' })

async function setup(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> }) {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL('**/day/2026-11-15')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function send(method: string, path: string, data?: object, bearer: boolean | 'invalid' = false) {
    const headers = bearer === 'invalid' ? { Authorization: 'Bearer invalid' } : bearer ? mcp : web
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, data, headers: { ...headers, 'Idempotency-Key': randomUUID() },
    })
    return { status: response.status(), body: await response.json() }
  }
  async function read<T>(method: string, path: string, data?: object, bearer = false): Promise<T> {
    const response = await send(method, path, data, bearer)
    if (response.status >= 400) throw new Error(JSON.stringify({ method, path, ...response }))
    return response.body.data
  }
  const tags = await read<{ items: { name: string; activityTagId: string }[] }>('GET', '/activity-tags')
  const tag = tags.items.find(row => row.name === '学习')!.activityTagId
  const goal = await read<{ goal: { goal: { goalId: string } }; idMappings: { id: string }[] }>('POST', '/goals', {
    name: 'Java 后端', phases: [{ clientRef: 'prep', name: '面试准备' }],
  }, true)
  const goalId = goal.goal.goal.goalId
  const phaseId = goal.idMappings[0].id
  const change = await read<{ pendingChangeId: string }>('POST', '/goals/' + goalId + '/phase-switches', {
    baseVersion: 0, startPhaseIds: [phaseId], completePhaseIds: [],
  }, true)
  await read('POST', '/pending-changes/' + change.pendingChangeId + '/confirm')
  const { taskId } = await read<{ taskId: string }>('POST', '/tasks', {
    name: title, activityTagId: tag, attributions: [{ goalId, phaseId }],
  }, true)
  const other = await read<{ taskId: string }>('POST', '/tasks', { name: '待移除计划项', activityTagId: tag }, true)
  const slots = Array.from({ length: 7 }, (_, index) => ({
    weekday: index + 1, start: '04:00', end: '04:00', activityTagId: tag, fixedOccupied: false,
  }))
  const template = {
    baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: date, slots,
  }
  const { previewBasis } = await read<{ previewBasis: string }>('POST', '/schedule/week-template/preview', template)
  await read('PUT', '/schedule/week-template', { ...template, previewBasis })
  const dayPath = '/days/' + date
  const range = (start: string, end: string) => ({ start: { local: date + 'T' + start }, end: { local: date + 'T' + end } })
  const draft = await read<DraftVO>('PUT', dayPath + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [
      { kind: 'TASK', taskId, activityTagId: tag, timeRange: range('11:10', '12:00'), aiReason: null },
      { kind: 'TASK', taskId: other.taskId, activityTagId: tag, timeRange: range('13:30', '14:20'), aiReason: null },
    ],
  }, true)
  await read('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  const day = () => read<DayPlanVO>('GET', dayPath)
  const plan = await day()
  const planItem = plan.items.find(row => row.task?.taskId === taskId)!
  const removed = '/plan-items/' + plan.items.find(row => row.task?.taskId === other.taskId)!.planItemId
  await read('DELETE', removed + '?basePlanVersion=' + plan.formalPlan!.planVersion)
  const item = '/plan-items/' + planItem.planItemId
  const activities = dayPath + '/unplanned-activities'
  return { send, read, item, planItem, removed, taskId, tag, activities, day, range }
}

function project(item?: DayPlanItemVO, activity?: UnplannedActivityVO) {
  return { plan: item && {
    version: item.execution.version, disposition: item.execution.disposition ?? null,
    status: item.execution.status, note: item.execution.note?.text,
    deleteBlock: item.blockedActions.find(row => row.action === 'DELETE')?.facts,
  }, activity: activity && {
    version: activity.version, disposition: activity.disposition ?? null, allowed: activity.allowedActions,
    issue: activity.issue, task: activity.task?.name,
  } }
}

function result(value: Awaited<ReturnType<Awaited<ReturnType<typeof setup>>['send']>>) {
  const problem: Problem = value.body
  return {
    status: value.status, code: value.body.code, fields: problem.versionConflict?.fields,
    currentVersion: problem.versionConflict?.currentVersion,
  }
}

test('处置意愿共享承载版本、审计来源和同字段冲突，渠道各自受限', async ({ page, service }) => {
  const { send, read, item, removed, taskId, tag, activities, day } = await setup(page, service)
  const planMcp = item + '/disposition'
  const planWeb = item + '/execution'
  const write = (path: string, baseVersion: number, disposition: object | null, bearer = false) =>
    send('PATCH', path, { baseVersion, disposition }, bearer)
  const invalidFuture = result(await write(planMcp, 0, keep, true))
  await service.setClock(date + 'T06:12:00Z')
  const task = () => read<{ task: { status: string } }>('GET', '/tasks/' + taskId).then(row => row.task.status)
  const originalTask = await task()
  const activity = await read<UnplannedActivityVO>('POST', activities, { name: '关联任务的活动', activityTagId: tag, taskId })
  const unlinked = await read<UnplannedActivityVO>('POST', activities, { name: '未关联的活动', activityTagId: tag })
  const activityWeb = '/unplanned-activities/' + activity.unplannedActivityId
  const activityMcp = activityWeb + '/disposition'
  const unlinkedWeb = '/unplanned-activities/' + unlinked.unplannedActivityId
  const outcomes = {
    invalidFuture,
    wrongChannel: [result(await write(planMcp, 0, keep)), result(await write(activityMcp, 0, keep)),
      result(await write(planWeb, 0, keep, true)), result(await write(activityWeb, 0, keep, true))],
    invalidBearer: result(await send('PATCH', planMcp, { baseVersion: 0, disposition: keep }, 'invalid')),
    missingDisposition: result(await send('PATCH', planMcp, { baseVersion: 0 }, true)),
    dateOnWrongKind: result(await write(planMcp, 0, { ...pause, notBeforeDate: '2026-11-20' }, true)),
    removed: result(await write(removed + '/disposition', 0, keep, true)),
    unlinked: [result(await write(unlinkedWeb, 0, keep)), result(await write(unlinkedWeb + '/disposition', 0, keep, true))],
    planWeb: result(await write(planWeb, 0, keep)),
    planMcpConflict: result(await write(planMcp, 0, defer, true)),
    planMcp: result(await write(planMcp, 1, defer, true)),
    planMerged: result(await send('PATCH', planWeb, { baseVersion: 1, note: '可与处置意愿并存' })),
    planWebConflict: result(await write(planWeb, 1, cancel)),
    planCleared: result(await write(planMcp, 3, null, true)),
    planRecreated: result(await write(planMcp, 4, cancel, true)),
    activityMcp: result(await write(activityMcp, 0, pause, true)),
    activityMerged: result(await send('PATCH', activityWeb, { baseVersion: 0, issue: '待继续' })),
    activityConflict: result(await write(activityWeb, 0, cancel)),
    activityWeb: result(await write(activityWeb, 2, defer)),
    unlink: result(await send('PATCH', activityWeb, { baseVersion: 3, taskId: null })),
  }
  const observed = await day()
  const found = (rows: UnplannedActivityVO[]) => rows.find(row => row.unplannedActivityId === activity.unplannedActivityId)
  const activityOperations = {
    voided: result(await send('POST', activityWeb + '/void', { baseVersion: 3 })),
    rejected: [result(await write(activityWeb, 4, keep)), result(await write(activityMcp, 4, keep, true))],
  }
  const db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  let revisions
  let rows
  try {
    revisions = db.prepare(`
      SELECT entity_type, entity_version, old_value, new_value, o.channel, o.operation_type
      FROM field_revision r JOIN operation_record o ON o.id = r.operation_id
      WHERE field_name = 'disposition' ORDER BY entity_type, entity_version
    `).all().map(row => ({ ...row, old_value: JSON.parse(String(row.old_value)), new_value: JSON.parse(String(row.new_value)) }))
    rows = db.prepare('SELECT kind, not_before_date, cleared_at IS NOT NULL AS cleared FROM disposition ORDER BY id').all()
  } finally {
    db.close()
  }
  expect(JSON.stringify({
    outcomes, readBack: project(observed.items[0], found(observed.unplannedActivities)), activityOperations,
    task: [originalTask, await task()], revisions, rows,
  }, null, 2) + '\n').toMatchSnapshot('s3-disposition-http.json')
})

test('处置意愿在共用详情中显示来源并由用户选择最新版本', async ({ page, service }, info) => {
  const { read, item, planItem, tag, activities, day, range } = await setup(page, service)
  await service.setClock(date + 'T06:12:00Z')
  await read('POST', item + '/execution-segments', { baseVersion: 0, timeRange: range('11:10', '11:55') })
  const currentVersion = async () => (await day()).items[0].execution.version
  await read('POST', item + '/execution/status', { baseVersion: await currentVersion(), status: 'INCOMPLETE' })
  await read('PATCH', item + '/execution', {
    baseVersion: await currentVersion(), estimatedProgress: 40, executionPosition: '讲到 MVCC',
    issue: '间隙锁的加锁范围还不清楚', note: '明天先做两道锁相关的题',
  })
  await read('POST', item + '/quick-feedback', { kind: 'TIME_SHORT' })
  await read('POST', activities, { name: '未关联的活动', activityTagId: tag })
  await page.goto(service.url + '/day/' + date)
  const sidebar = page.locator('.day-selected-item')
  await sidebar.getByText('位置、问题与处置意愿', { exact: true }).click()
  const control = sidebar.getByRole('combobox', { name: '处置意愿', exact: true })
  await control.selectOption('PAUSE')
  await read('PATCH', item + '/disposition', { baseVersion: await currentVersion(), disposition: { kind: 'DEFER' } }, true)
  await sidebar.getByRole('button', { name: '保存处置意愿', exact: true }).click()
  const conflict = sidebar.getByRole('group', { name: '处置意愿同字段冲突' })
  await conflict.waitFor()
  await conflict.getByRole('radio', { name: '使用你的修改：暂停', exact: true }).check()
  const details = []
  const layout = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0) })
    const screen = await page.screenshot({ animations: 'disabled' })
    const folder = viewport.width === 1440 ? 'candidate' : 'narrow-candidate'
    const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder
      + '/day-plan_变体_同字段冲突_处置意愿.png', import.meta.url))
    const region = { left: viewport.width - 462, right: viewport.width - 32, top: 176, bottom: viewport.height }
    const evidence = await componentEvidence(info, '处置意愿同字段冲突-' + viewport.width, screen, reference, region, region)
    details.push({ width: viewport.width, withinTolerance: evidence.differingPixels <= 7_000 })
    layout.push({ width: viewport.width, overflow: await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth) })
  }
  const options = await conflict.getByRole('radio').all()
  const choices = await Promise.all(options.map(row => row.getAttribute('aria-label')))
  const source = await conflict.getByText('11月16日 14:12 · AI 经 MCP', { exact: true }).innerText()
  await conflict.getByRole('button', { name: '确认', exact: true }).click()
  await conflict.waitFor({ state: 'hidden' })
  const saved = (await day()).items.find(row => row.planItemId === planItem.planItemId)!.execution.disposition
  await page.getByRole('button', { name: '未关联的活动', exact: true }).click()
  const hint = await sidebar.getByText('关联任务后才能记录处置意愿', { exact: true }).innerText()
  expect(JSON.stringify({ choices, source, saved, hint, layout }, null, 2) + '\n').toMatchSnapshot('s3-disposition-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(details, null, 2) + '\n').toMatchSnapshot('s3-disposition-visual.json')
  }
})
