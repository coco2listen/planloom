import { openDayExecution } from './day-plan-interactions'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Locator, type Page, type TestInfo } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test, templateFromLegacy } from './isolated-server'
import { dialogEvidence } from './visual-evidence'

const date = '2026-11-19'
const timeRange = (from: string, to: string, businessDate = date) => ({
  start: { local: businessDate + 'T' + from }, end: { local: businessDate + 'T' + to },
})

function conflict(response: { status: number; body: { code: string; versionConflict?: {
  operation: string; fields: { field: string; currentValue: unknown; proposedValue?: unknown; lastChange: unknown }[];
} } }) {
  const details = response.body.versionConflict
  return [response.status, response.body.code, details?.operation,
    details?.fields.map(field => [field.field, field.currentValue, 'proposedValue' in field, field.lastChange])]
}

function result(response: { status: number; body: { code: string; data?: unknown } }) {
  return [response.status, response.body.code, response.body.data ?? null]
}

test('执行时段删除清理归属、修订及实际耗时，同键重放保留原结果', async ({ page, service }) => {
  const { data, request, createGoal, createTask, web, mcp } = await goalTestSession(page, service, date)
  const tags = (await data('GET', '/activity-tags')).items
  const activityTagId = tags.find((row: { builtinCode: string }) => row.builtinCode === 'STUDY').activityTagId
  const goalId = (await createGoal({ name: '测试归属' })).goal.goal.goalId
  const taskId = await createTask({ name: '删除执行时段测试', attributions: [{ goalId }], activityTagId })
  await service.setClock('2026-11-19T05:00:00Z')
  const activity = await data('POST', '/days/' + date + '/unplanned-activities', {
    name: '时段删除活动', activityTagId, taskId,
  })
  const setupPath = '/unplanned-activities/' + activity.unplannedActivityId + '/execution-segments'
  const createBody = { timeRange: timeRange('12:10', '12:20') }
  const segment = await data('POST', setupPath, createBody, web, 'segment-create')
  const path = '/execution-segments/' + segment.segmentId
  const updated = await data('PATCH', path, { baseVersion: segment.version, timeRange: timeRange('12:10', '12:25') })
  const deletionPath = path + '?baseVersion=' + updated.version
  const forbidden = result(await request('DELETE', deletionPath, undefined, mcp))
  const withoutCsrf = result(await request('DELETE', deletionPath, undefined, { Origin: service.url }))
  const stale = conflict(await request('DELETE', path + '?baseVersion=' + segment.version))
  using db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  const attributions = () => db.prepare('SELECT COUNT(*) AS count FROM execution_segment_goal WHERE execution_segment_id = ?').get(segment.segmentId)
  const priorAttributions = attributions()
  const deletion = result(await request('DELETE', deletionPath, undefined, web, 'segment-delete'))
  await service.setClock('2026-11-19T05:01:00Z')
  const replay = result(await request('DELETE', deletionPath, undefined, web, 'segment-delete'))
  const ordinaryReplay = await request('POST', setupPath, createBody, web, 'segment-create')
  const ordinaryWrite = await request('POST', path + '/void', { baseVersion: updated.version })
  const day = await data('GET', '/days/' + date)
  const matrix = {
    attributions: [priorAttributions, attributions()],
    revisions: db.prepare("SELECT field_name FROM field_revision WHERE entity_type = 'EXECUTION_SEGMENT' AND entity_id = ?").all(segment.segmentId),
    deletion: db.prepare("SELECT entity_type, field_name, owner_entity_type, owner_entity_id FROM deletion_record WHERE entity_type = 'EXECUTION_SEGMENT' AND entity_id = ?").all(segment.segmentId),
  }
  const running = await data('POST', '/unplanned-activities/' + activity.unplannedActivityId + '/timer',
    { baseVersion: activity.version })
  const runningDelete = result(await request('DELETE', '/execution-segments/' + running.segmentId + '?baseVersion=' + running.version))
  expect(JSON.stringify({
    forbidden, withoutCsrf, stale, deletion, replay, runningDelete,
    ordinaryReplay: [ordinaryReplay.status, ordinaryReplay.body.code],
    ordinaryWrite: [ordinaryWrite.status, ordinaryWrite.body.code],
    remaining: day.unplannedActivities.map((row: { actualSeconds: number | null; segments: unknown[] }) => [row.actualSeconds ?? null, row.segments.length]),
    matrix,
  }, null, 2) + '\n').toMatchSnapshot('s5-delete-execution-segment.json')
})

async function planForDeletion(page: Page, service: Parameters<typeof goalTestSession>[1],
  { businessDate = date, taskName = '核对删除记录' } = {}) {
  const previousDate = new Date(Date.parse(businessDate + 'T00:00:00Z') - 86_400_000).toISOString().slice(0, 10)
  await service.setClock(previousDate + 'T13:00:00Z')
  const session = await goalTestSession(page, service, previousDate)
  const { data, mcp, createTask } = session
  const tags = (await data('GET', '/activity-tags')).items
  const activityTagId = tags.find((row: { builtinCode: string }) => row.builtinCode === 'STUDY').activityTagId
  const taskId = await createTask({ name: taskName, activityTagId })
  const slots = Array.from({ length: 7 }, (_, index) => ({ start: '04:00', end: '04:00',
    weekday: index + 1, fixedOccupied: false, activityTagId }))
  const schedule = { baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: businessDate, slots }
  await data('PUT', '/schedule/template', { ...templateFromLegacy(schedule.slots) })
  const draft = await data('PUT', '/days/' + businessDate + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{ kind: 'TASK', taskId, activityTagId, aiReason: null, timeRange: timeRange('09:00', '10:00', businessDate) }],
  }, mcp)
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  await service.setClock(businessDate + 'T04:00:00Z')
  return { ...session, activityTagId, id: draft.items[0].planItemId as string }
}

test.describe('隔离业务时钟', () => {
  test.use({ initialClock: '2026-11-17T00:00:00Z' })
test('快捷反馈和两类备注版本校验、内容清理及重放均走真实 HTTP', async ({ page, service }) => {
  const { data, request, id, activityTagId, web } = await planForDeletion(page, service)
  const item = '/plan-items/' + id
  const plan = await data('PATCH', item + '/execution', { baseVersion: 0, note: '计划原备注', issue: '保留问题' })
  const feedbackRequest = { kind: 'TIME_LONG', reasonableMinutes: 30 }
  const feedback = await data('POST', item + '/quick-feedback', feedbackRequest, web, 'feedback-create')
  const feedbackPath = '/quick-feedback/' + feedback.quickFeedbackId
  const feedbackEdited = await data('PATCH', feedbackPath, { baseVersion: feedback.version, reasonableMinutes: 40 })
  const activity = await data('POST', '/days/' + date + '/unplanned-activities', {
    name: '活动保留', activityTagId, note: '活动原备注',
  })
  const activityPath = '/unplanned-activities/' + activity.unplannedActivityId
  const activityVoided = await data('POST', activityPath + '/note/void', { baseVersion: activity.version })
  const planVoided = await data('POST', item + '/execution/note/void', { baseVersion: plan.execution.version })
  const baseVersions = [
    [feedbackPath, feedback.version, feedbackEdited.version],
    [item + '/execution/note', plan.execution.version, planVoided.execution.version],
    [activityPath + '/note', activity.version, activityVoided.version],
  ] as const
  using db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  const mutations = []
  for (const [index, [path, staleVersion, version]] of baseVersions.entries()) {
    const exact = path + '?baseVersion=' + version
    const key = 'delete-' + index
    const stale = await request('DELETE', path + '?baseVersion=' + staleVersion)
    const deleted = await request('DELETE', exact, undefined, web, key)
    await service.setClock(date + 'T04:0' + (index + 1) + ':00Z')
    const replay = await request('DELETE', exact, undefined, web, key)
    const repeatedWithoutKey = await request('DELETE', exact)
    const reused = await request('DELETE', path + '?baseVersion=' + staleVersion, undefined, web, key)
    mutations.push({
      stale: conflict(stale),
      deleted: result(deleted), replay: result(replay),
      repeatedWithoutKey: result(repeatedWithoutKey), reused: result(reused),
    })
  }

  const updateRemovedFeedback = result(await request('PATCH', feedbackPath, { baseVersion: 1, reasonableMinutes: 20 }))
  const replayRemovedFeedback = result(await request('POST', item + '/quick-feedback', feedbackRequest, web, 'feedback-create'))
  const stalePlanNote = await request('PATCH', item + '/execution', { baseVersion: planVoided.execution.version, note: '计划原备注' })
  const staleActivityNote = await request('PATCH', activityPath, { baseVersion: activityVoided.version, note: '活动原备注' })
  const staleNotes = [stalePlanNote, staleActivityNote].map(row => [
    row.status, row.body.code, row.body.versionConflict?.fields.map((field: { field: string; lastChange: { channel: string } }) => [
      field.field, field.lastChange.channel,
    ]),
    row.body.versionConflict?.fields[0]?.currentValue?.text ?? null,
  ])
  const latest = await data('GET', '/days/' + date)
  const execution = latest.items[0].execution
  const surviving = latest.unplannedActivities[0]
  const revisions = (type: string, entityId: string) => db.prepare(
    'SELECT field_name FROM field_revision WHERE entity_type = ? AND entity_id = ? ORDER BY field_name',
  ).all(type, entityId).map(row => row.field_name)

  const remainingRevisions = [revisions('QUICK_FEEDBACK', feedback.quickFeedbackId), revisions('PLAN_ITEM_EXECUTION', id),
    revisions('UNPLANNED_ACTIVITY', activity.unplannedActivityId)]
  await data('PATCH', item + '/execution', { baseVersion: execution.version, issue: '其他标签页更新的问题' })
  await data('PATCH', activityPath, { baseVersion: surviving.version, name: '其他标签页更新的名称' })
  const freshNotes = [
    await request('PATCH', item + '/execution', { baseVersion: execution.version, note: '删除后新增计划备注' }),
    await request('PATCH', activityPath, { baseVersion: surviving.version, note: '删除后新增活动备注' }),
  ].map(row => [row.status, row.body.code])
  const fresh = await data('GET', '/days/' + date)

  expect(JSON.stringify({
    mutations, updateRemovedFeedback, replayRemovedFeedback, staleNotes,
    latest: [execution.note ?? null, execution.issue, execution.quickFeedback.length, surviving.note ?? null, surviving.name],
    revisions: remainingRevisions,
    postDeletionMerge: [freshNotes, [fresh.items[0].execution.note?.text, fresh.items[0].execution.issue,
      fresh.unplannedActivities[0].note?.text, fresh.unplannedActivities[0].name]],
    deletion: db.prepare(`
      SELECT d.entity_type, d.field_name, d.owner_entity_type, d.owner_entity_id, o.channel, o.operation_type
      FROM deletion_record d JOIN operation_record o ON o.id = d.operation_id
      ORDER BY d.entity_type
    `).all(),
  }, null, 2) + '\n').toMatchSnapshot('s5-delete-feedback-notes.json')
})
})

async function observeDialog(info: TestInfo, dialog: Locator, board: string, width: number) {
  const screenshot = () => dialog.screenshot({ animations: 'disabled' });
  const first = await screenshot();
  const repeat = await screenshot();
  return dialogEvidence(info, board, width, first, repeat);
}

async function confirmationContent(dialog: Locator) {
  return {
    facts: await dialog.locator('.day-delete-fact').innerText(),
    impact: await dialog.locator('fieldset > .muted').innerText(),
    footer: await dialog.locator('footer > span').innerText(),
  };
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
  test.describe('隔离业务时钟', () => {
    test.use({ initialClock: '2026-11-15T00:00:00Z' })
  test(`执行时段取消确认与永久删除 · ${viewport.width}×${viewport.height}`, async ({ page, service }) => {
    const businessDate = '2026-11-16'
    const { data, id } = await planForDeletion(page, service, { businessDate, taskName: '刷 MySQL 面试题' })
    await service.setClock(businessDate + 'T04:10:00Z')
    const item = '/plan-items/' + id
    await data('PATCH', item + '/execution', { baseVersion: 0, note: '随计划删除的备注' })
    const segment = await data('POST', item + '/execution-segments', {
      baseVersion: 1, timeRange: timeRange('11:58', '12:06', businessDate),
    })
    await data('POST', '/execution-segments/' + segment.segmentId + '/void', { baseVersion: segment.version })
    await page.setViewportSize(viewport)
    await page.goto(service.url + '/day/' + businessDate)
    await openDayExecution(page)
    const segmentMenu = page.locator('summary[aria-label="执行时段操作"]')
    const segmentDelete = page.locator('.day-segment').getByRole('button', { name: '永久删除', exact: true })
    await segmentMenu.click()
    await segmentDelete.click()
    const confirmation = page.getByRole('dialog', { name: '永久删除执行时段？' })
    const segmentConfirmation = await confirmationContent(confirmation)
    await confirmation.getByRole('button', { name: '取消', exact: true }).click()
    await confirmation.waitFor({ state: 'hidden' })
    const cancellation = await data('GET', '/days/' + businessDate)
    const layout = {
      segmentsAfterCancel: cancellation.items[0].execution.segments.length,
      confirmation: segmentConfirmation,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    }
    let deleted: { notice: string | null; remainingSegments: number } | undefined
    if (viewport.width === 1440) {
      if (!await segmentDelete.isVisible()) await segmentMenu.click()
      await segmentDelete.click()
      await confirmation.getByRole('button', { name: '永久删除', exact: true }).click()
      const notice = page.getByRole('status').filter({ hasText: '已永久删除执行时段 11:58–12:06' })
      await notice.waitFor()
      const after = await data('GET', '/days/' + businessDate)
      deleted = { notice: await notice.textContent(), remainingSegments: after.items[0].execution.segments.length }
    }
    expect(JSON.stringify({ ...layout, deleted }, null, 2) + '\n').toMatchSnapshot('s5-delete-layout-' + viewport.width + '.json')
  })
  })
}

test.describe('隔离业务时钟', () => {
  test.use({ initialClock: '2026-11-17T00:00:00Z' })
test('复盘从已作废的快捷反馈、计划外活动备注进入确认并回读成功', async ({ page, service }, info) => {
  const { data, id, activityTagId } = await planForDeletion(page, service)
  const feedback = await data('POST', '/plan-items/' + id + '/quick-feedback', {
    kind: 'NOT_NOW', reconsiderDate: '2026-11-20',
  })
  await data('POST', '/quick-feedback/' + feedback.quickFeedbackId + '/void', { baseVersion: feedback.version })
  await data('POST', '/days/' + date + '/unplanned-activities', {
    name: '复盘活动确认', activityTagId, note: '连接池最大连接数改为 20 后恢复',
  })

  await page.goto(service.url + '/day/' + date + '/review')
  const sidebar = page.locator('.day-sidebar')
  await sidebar.getByRole('button', { name: '永久删除', exact: true }).click()
  const feedbackConfirm = page.getByRole('dialog', { name: '永久删除快捷反馈「暂时不想做」？' })
  const width = page.viewportSize()!.width
  const visual = [await observeDialog(info, feedbackConfirm, 's5-delete-feedback-confirm', width)]
  const feedbackContent = await confirmationContent(feedbackConfirm)
  await feedbackConfirm.getByRole('button', { name: '永久删除' }).click()
  await page.getByText('已永久删除快捷反馈「暂时不想做」', { exact: true }).waitFor()

  await page.getByRole('button', { name: '复盘活动确认', exact: true }).click()
  await sidebar.locator('summary[aria-label="备注操作"]').click()
  await sidebar.getByRole('button', { name: '永久删除', exact: true }).click()
  const noteConfirm = page.getByRole('dialog', { name: '永久删除备注？' })
  visual.push(await observeDialog(info, noteConfirm, 's5-delete-activity-note-confirm', width))
  const noteContent = await confirmationContent(noteConfirm)
  await noteConfirm.getByRole('button', { name: '永久删除' }).click()
  await page.getByText('已永久删除备注', { exact: true }).waitFor()
  const day = await data('GET', '/days/' + date + '/review')
  expect(JSON.stringify({
    remaining: [day.items[0].item.execution.quickFeedback.length, day.unplannedActivities[0].note ?? null],
    feedback: feedbackContent, note: noteContent,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }, null, 2) + '\n').toMatchSnapshot('s5-delete-review-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(visual, null, 2) + '\n').toMatchSnapshot('s5-delete-review-visual.json')
  }
})
})
