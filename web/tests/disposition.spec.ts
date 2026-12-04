import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Page } from '@playwright/test'
import type { DayPlanItemVO, DayPlanVO } from '../src/features/dayplan/types/dayplan'
import type { UnplannedActivityVO } from '../src/features/execution/types/execution'
import type { Problem } from '../src/types/api'
import { prepareWorkspace, test, templateFromLegacy } from './isolated-server'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { openDayExecution } from './day-plan-interactions'

const date = '2026-11-16'
const title = '刷 MySQL 面试题'
const defer = { kind: 'DEFER', notBeforeDate: '2026-11-20' }
const pause = { kind: 'PAUSE' }
const keep = { kind: 'CONTINUE' }
const cancel = { kind: 'CANCEL' }

const legacyJar = process.env.PLANLOOM_TEST_PRE_DISPOSITION_JAR
test.use({ initialClock: '2026-11-15T04:00:00Z', initialJar: legacyJar })

async function setup(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> }) {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const refreshMcp = async () => { mcp.Authorization = 'Bearer ' + await service.mcpToken() }
  async function send(method: string, path: string, data?: object, bearer: boolean | 'invalid' = false, key = randomUUID()) {
    const headers = bearer === 'invalid' ? { Authorization: 'Bearer invalid' } : bearer ? mcp : web
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, data, headers: { ...headers, 'Idempotency-Key': key },
    })
    return { status: response.status(), body: await response.json(), operationId: response.headers()['operation-id'] }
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
  const other = await read<{ taskId: string }>('POST', '/tasks', { name: '待移除计划项', activityTagId: tag, attributions: [{ goalId }] }, true)
  const slots = Array.from({ length: 7 }, (_, index) => ({
    weekday: index + 1, start: '04:00', end: '04:00', activityTagId: tag, fixedOccupied: false,
  }))
  const template = {
    baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: date, slots,
  }
  await read('PUT', '/schedule/template', { ...templateFromLegacy(template.slots) })
  const dayPath = '/days/' + date
  const range = (start: string, end: string) => ({ start: { local: date + 'T' + start }, end: { local: date + 'T' + end } })
  const items = [
      { kind: 'TASK', taskId, activityTagId: tag, timeRange: range('11:10', '12:00'), aiReason: null },
      { kind: 'TASK', taskId: other.taskId, activityTagId: tag, timeRange: range('13:30', '14:20'), aiReason: null },
  ]
  if (legacyJar) {
    const prior = await read<{ draftId: string; draftVersion: number }>('PUT', dayPath + '/draft', {
      draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [], items,
    }, true)
    await read('POST', '/drafts/' + prior.draftId + '/publish', { baseDraftVersion: prior.draftVersion })
  } else {
    await read('POST', dayPath + '/plan', { items }, true)
  }
  const day = () => read<DayPlanVO>('GET', dayPath)
  const plan = await day()
  const planItem = plan.items.find(row => row.task?.taskId === taskId)!
  const removed = '/plan-items/' + plan.items.find(row => row.task?.taskId === other.taskId)!.planItemId
  await read('DELETE', removed + '?basePlanVersion=' + plan.formalPlan!.planVersion)
  const item = '/plan-items/' + planItem.planItemId
  const activities = dayPath + '/unplanned-activities'
  return { send, read, item, planItem, removed, taskId, tag, activities, day, refreshMcp }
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

test('处置意愿以最后一次成功提交为准，保留审计来源与渠道限制', async ({ page, service }) => {
  const { send, read, item, removed, taskId, tag, activities, day, refreshMcp } = await setup(page, service)
  const planMcp = item + '/disposition'
  const planWeb = item + '/execution'
  const write = (path: string, baseVersion: number, disposition: object | null, bearer = false) =>
    send('PATCH', path, { baseVersion, disposition }, bearer)
  const invalidFuture = result(await write(planMcp, 0, keep, true))
  const webKey = randomUUID()
  const oldWebRequest = { baseVersion: 0, disposition: keep }
  await service.setClock(date + 'T06:12:00Z')
  const task = () => read<{ task: { status: string } }>('GET', '/tasks/' + taskId).then(row => row.task.status)
  const originalTask = await task()
  const activity = await read<UnplannedActivityVO>('POST', activities, { name: '关联任务的活动', activityTagId: tag, taskId })
  const unlinked = await read<UnplannedActivityVO>('POST', activities, { name: '未关联的活动', activityTagId: tag })
  const activityWeb = '/unplanned-activities/' + activity.unplannedActivityId
  const activityMcp = activityWeb + '/disposition'
  const unlinkedWeb = '/unplanned-activities/' + unlinked.unplannedActivityId
  const activityKey = randomUUID()
  const oldActivityRequest = { baseVersion: 0, disposition: pause }
  const oldWebSave = await send('PATCH', planWeb, oldWebRequest, false, webKey)
  const oldMcpSave = await send('PATCH', activityMcp, oldActivityRequest, true, activityKey)
  if (legacyJar) {
    await service.restartInitialized()
    await refreshMcp()
  }
  const outcomes = {
    invalidFuture,
    wrongChannel: [result(await write(planMcp, 0, keep)), result(await write(activityMcp, 0, keep)),
      result(await write(planWeb, 0, keep, true)), result(await write(activityWeb, 0, keep, true)),
      result(await send('POST', planWeb + '/status', { baseVersion: 0, status: 'INCOMPLETE' }, true)),
      result(await send('DELETE', planWeb + '/note?baseVersion=0', undefined, true)),
      result(await send('POST', '/days/' + date + '/review/confirmation', undefined, true))],
    versionedFieldsRequireBase: [
      result(await send('PATCH', planWeb, { disposition: keep, note: '需要基准版本' })),
      result(await send('PATCH', activityWeb, { disposition: keep, issue: '需要基准版本' })),
    ],
    invalidBearer: result(await send('PATCH', planMcp, { baseVersion: 0, disposition: keep }, 'invalid')),
    missingDisposition: result(await send('PATCH', planMcp, { baseVersion: 0 }, true)),
    dateOnWrongKind: result(await write(planMcp, 0, { ...pause, notBeforeDate: '2026-11-20' }, true)),
    removed: result(await write(removed + '/disposition', 0, keep, true)),
    unlinked: [result(await write(unlinkedWeb, 0, keep)), result(await write(unlinkedWeb + '/disposition', 0, keep, true))],
    planWeb: result(oldWebSave),
    planMcpStale: result(await write(planMcp, 0, defer, true)),
    planMcpVersionless: result(await send('PATCH', planMcp, { disposition: defer }, true)),
    planMerged: result(await send('PATCH', planWeb, { baseVersion: 1, note: '可与处置意愿并存' })),
    protectedFieldConflict: result(await send('PATCH', planWeb, { baseVersion: 1, note: '旧备注', disposition: pause })),
    planWebStale: result(await write(planWeb, 1, cancel)),
    planCleared: result(await write(planMcp, 3, null, true)),
    planRecreated: result(await write(planMcp, 4, cancel, true)),
    activityMcp: result(oldMcpSave),
    activityMerged: result(await send('PATCH', activityWeb, { baseVersion: 0, issue: '待继续' })),
    activityWebStale: result(await write(activityWeb, 0, cancel)),
    activityWeb: result(await send('PATCH', activityWeb, { disposition: defer })),
    unlink: result(await send('PATCH', activityWeb, { baseVersion: 4, taskId: null })),
  }
  const webReceipt = await send('POST', planWeb + '/result', oldWebRequest, false, webKey)
  const webReplay = await send('PATCH', planWeb, oldWebRequest, false, webKey)
  const mcpReplay = await send('PATCH', activityMcp, oldActivityRequest, true, activityKey)
  const observed = await day()
  const found = (rows: UnplannedActivityVO[]) => rows.find(row => row.unplannedActivityId === activity.unplannedActivityId)
  const activityOperations = {
    voided: result(await send('POST', activityWeb + '/void', { baseVersion: 4 })),
    rejected: [result(await write(activityWeb, 5, keep)), result(await write(activityMcp, 5, keep, true))],
  }
  const db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  let revisions
  let rows
  let originalMcpOperation
  try {
    revisions = db.prepare(`
      SELECT entity_type, entity_version, old_value, new_value, o.channel, o.operation_type, CAST(o.id AS TEXT) AS operation_id
      FROM field_revision r JOIN operation_record o ON o.id = r.operation_id
      WHERE field_name = 'disposition' ORDER BY entity_type, entity_version
    `).all().map(({ operation_id, ...row }) => {
      if (row.entity_type === 'UNPLANNED_ACTIVITY' && row.entity_version === 1) originalMcpOperation = operation_id
      return { ...row, old_value: JSON.parse(String(row.old_value)), new_value: JSON.parse(String(row.new_value)) }
    })
    rows = db.prepare('SELECT kind, not_before_date, cleared_at IS NOT NULL AS cleared FROM disposition ORDER BY id').all()
  } finally {
    db.close()
  }
  expect(JSON.stringify({
    outcomes, webReplay: { ...result(webReplay), committed: webReceipt.body.data?.committed },
    mcpReplay: { ...result(mcpReplay), sameReceipt: Boolean(originalMcpOperation) && mcpReplay.operationId === originalMcpOperation },
    readBack: project(observed.items[0], found(observed.unplannedActivities)), activityOperations,
    task: [originalTask, await task()], revisions, rows,
  }, null, 2) + '\n').toMatchSnapshot('s3-disposition-http.json')
})

test('执行页面与 MCP 交错保存后读回最后一次处置意愿', async ({ page, service }) => {
  const { read, planItem, taskId, tag, activities, day } = await setup(page, service)
  if (legacyJar) await service.restartInitialized()
  await service.setClock(date + 'T06:12:00Z')
  const activity = await read<UnplannedActivityVO>('POST', activities, { name: '关联任务的活动', activityTagId: tag, taskId })
  await read('POST', activities, { name: '未关联的活动', activityTagId: tag })
  await page.goto(service.url + '/day/' + date)
  const sidebar = page.locator('.day-selected-item')
  const openDisposition = async (plan = false) => {
    await openDayExecution(page)
    if (plan) await sidebar.getByText('位置、问题与处置意愿', { exact: true }).click()
  }
  const control = sidebar.getByRole('combobox', { name: '处置意愿', exact: true })
  const webSave = async (path: string) => {
    const saved = page.waitForResponse(response => response.url() === service.url + '/api' + path
      && response.request().method() === 'PATCH')
    await sidebar.getByRole('button', { name: '保存处置意愿', exact: true }).click()
    const response = await saved
    return { status: response.status(), code: (await response.json()).code }
  }

  const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' })
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
      env: { PLANLOOM_HOME: service.home },
    }))
    const mcpDay = async () => {
      const result = await client.callTool({ name: 'get_day_plan', arguments: { businessDate: date } })
      if (result.isError) throw new Error(JSON.stringify(result.content))
      return result.structuredContent as DayPlanVO
    }
    const planArgs = { planItemId: planItem.planItemId, disposition: defer, requestId: randomUUID() }
    const activityArgs = {
      unplannedActivityId: activity.unplannedActivityId, baseVersion: activity.version, disposition: cancel,
      requestId: randomUUID(),
    }
    const mcpWrite = async (name: string, args: typeof planArgs | typeof activityArgs) => {
      const result = await client.callTool({ name, arguments: args })
      const data = result.structuredContent as { outcome?: string; code?: string; operationId?: string } | undefined
      return { outcome: data?.code ?? data?.outcome, operationId: data?.operationId }
    }

    await openDisposition(true)
    await control.selectOption('PAUSE')
    const planMcp = await mcpWrite('update_plan_item_disposition', planArgs)
    const planWeb = await webSave('/plan-items/' + planItem.planItemId + '/execution')
    const planReplay = await mcpWrite('update_plan_item_disposition', planArgs)

    await page.getByRole('button', { name: '关联任务的活动', exact: true }).click()
    await openDisposition()
    await control.selectOption('CONTINUE')
    const activityWeb = await webSave('/unplanned-activities/' + activity.unplannedActivityId)
    const activityMcp = await mcpWrite('update_unplanned_activity_disposition', activityArgs)

    const webDay = await day()
    const agentDay = await mcpDay()
    const readDisposition = (plan: DayPlanVO) => {
      const planEntry = plan.items.find(row => row.planItemId === planItem.planItemId)?.execution
      const activityEntry = plan.unplannedActivities.find(row => row.unplannedActivityId === activity.unplannedActivityId)
      return {
        planVersion: plan.formalPlan?.planVersion,
        plan: { value: planEntry?.disposition, source: planEntry?.dispositionChange?.channel },
        activity: { value: activityEntry?.disposition, source: activityEntry?.dispositionChange?.channel },
      }
    }
    await page.getByRole('button', { name: '未关联的活动', exact: true }).click()
    await openDisposition()
    const hint = await sidebar.getByText('关联任务后才能记录处置意愿', { exact: true }).innerText()
    await page.reload()
    await openDisposition(true)
    const selected = async () => ({ value: await control.inputValue(),
      source: await sidebar.getByText(/^最近修改 /).innerText() })
    const renderedPlan = await selected()
    await page.getByRole('button', { name: '关联任务的活动', exact: true }).click()
    await openDisposition()
    const renderedActivity = await selected()
    const layout = []
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport)
      layout.push({ width: viewport.width, overflow: await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth) })
    }
    expect(JSON.stringify({
      planMcp: { outcome: planMcp.outcome, receipt: Boolean(planMcp.operationId) },
      planReplay: { outcome: planReplay.outcome, sameReceipt: Boolean(planReplay.operationId) && planReplay.operationId === planMcp.operationId },
      planWeb, activityWeb, activityMcp: { outcome: activityMcp.outcome, receipt: Boolean(activityMcp.operationId) },
      web: readDisposition(webDay), mcp: readDisposition(agentDay),
      renderedPlan, renderedActivity, hint, layout,
    }, null, 2) + '\n').toMatchSnapshot('s3-disposition-browser.json')
  } finally {
    await client.close()
  }
})
