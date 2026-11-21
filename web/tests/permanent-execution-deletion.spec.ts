import { execFileSync } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Locator, type Page, type TestInfo } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'
import { withPublicationBreakpoint } from './snapshot-publication-breakpoint'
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
  await data('POST', '/snapshot/generate', undefined, web, '')
  using db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  const attributions = () => db.prepare('SELECT COUNT(*) AS count FROM execution_segment_goal WHERE execution_segment_id = ?').get(segment.segmentId)
  const before = await data('GET', '/snapshot')
  const priorAttributions = attributions()
  const file = join(service.workspace, 'snapshot/planloom-snapshot.html')
  const priorHtml = await readFile(file, 'utf8')
  const deletion = result(await request('DELETE', deletionPath, undefined, web, 'segment-delete'))
  const snapshot = await data('GET', '/snapshot')
  const invalidation = () => db.prepare('SELECT invalidation_seq AS seq FROM snapshot_state').get()!.seq
  const seq = invalidation()
  const removed = (await readFile(file, 'utf8')).includes('15 分钟')
  await service.setClock('2026-11-19T05:01:00Z')
  const replay = result(await request('DELETE', deletionPath, undefined, web, 'segment-delete'))
  const after = await data('GET', '/snapshot')
  const replayEvidence = [seq, invalidation(), snapshot.fileState, after.fileState, removed,
    (await readFile(file, 'utf8')).includes('15 分钟')]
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
    snapshot: [before.fileState, snapshot.fileState, priorHtml.includes('15 分钟'),
      (await readFile(file, 'utf8')).includes('15 分钟')],
    replayEvidence, matrix,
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
    weekday: index + 1, fixedOccupied: false, activityName: null, activityTagId }))
  const schedule = { baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: businessDate, slots }
  const preview = await data('POST', '/schedule/week-template/preview', schedule)
  await data('PUT', '/schedule/week-template', { ...schedule, previewBasis: preview.previewBasis })
  const draft = await data('PUT', '/days/' + businessDate + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{ kind: 'TASK', taskId, activityTagId, aiReason: null, timeRange: timeRange('09:00', '10:00', businessDate) }],
  }, mcp)
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  await service.setClock(businessDate + 'T04:00:00Z')
  return { ...session, activityTagId, id: draft.items[0].planItemId as string }
}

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
  const seq = () => db.prepare('SELECT invalidation_seq AS seq FROM snapshot_state').get()!.seq
  const mutations = []
  const file = join(service.workspace, 'snapshot/planloom-snapshot.html')
  const deletedSamples = ['40 分钟', '计划原备注', '活动原备注']
  for (const [index, [path, staleVersion, version]] of baseVersions.entries()) {
    const exact = path + '?baseVersion=' + version
    const key = 'delete-' + index
    const stale = await request('DELETE', path + '?baseVersion=' + staleVersion)
    const deleted = await request('DELETE', exact, undefined, web, key)
    const snapshot = await data('GET', '/snapshot')
    const appliedSeq = seq()
    const text = deletedSamples[index]
    const removed = (await readFile(file, 'utf8')).includes(text)
    await service.setClock(date + 'T04:0' + (index + 1) + ':00Z')
    const replay = await request('DELETE', exact, undefined, web, key)
    const after = await data('GET', '/snapshot')
    const replayEvidence = [appliedSeq, seq(), snapshot.fileState, after.fileState, removed,
      (await readFile(file, 'utf8')).includes(text)]
    const repeatedWithoutKey = await request('DELETE', exact)
    const reused = await request('DELETE', path + '?baseVersion=' + staleVersion, undefined, web, key)
    mutations.push({
      stale: conflict(stale),
      deleted: result(deleted), replay: result(replay), replayEvidence,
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
  const html = await readFile(join(service.workspace, 'snapshot/planloom-snapshot.html'), 'utf8')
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
    html: [html.includes('计划原备注'), html.includes('活动原备注'), html.includes('活动保留')],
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

test.describe('真实删除事务与 HTML 文件替换的次序', () => {
  test.use({ debugSetup: true })

  for (const mode of ['BEFORE_TRANSACTION', 'AFTER_REPLACE'] as const) {
    test(mode === 'BEFORE_TRANSACTION' ? '替换前两种失效原因并存，旧 HTML 未发布' : '替换后提交删除，最终 HTML 反映删除',
      async ({ page, service }) => {
        const { request, data, web } = await goalTestSession(page, service, date)
        const tags = (await data('GET', '/activity-tags')).items
        const activityTagId = tags.find((row: { builtinCode: string }) => row.builtinCode === 'STUDY').activityTagId
        const start = await data('GET', '/snapshot')
        if (!start.includeNotes) {
          await data('PATCH', '/snapshot/settings', { baseVersion: start.version, includeNotes: true })
        }
        const secret = '并发清除的备注'
        const activity = await data('POST', '/days/' + date + '/unplanned-activities', {
          name: '并发活动保留', activityTagId, note: secret,
        })
        const generate = () => request('POST', '/snapshot/generate', undefined, web, '')
        const remove = () => request('DELETE', '/unplanned-activities/' + activity.unplannedActivityId
          + '/note?baseVersion=' + activity.version)
        await generate()
        const snapshot = await data('GET', '/snapshot')
        using db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
        const row = () => db.prepare(`
          SELECT invalidation_seq AS seq, stale_by_deletion AS deletion, stale_by_notes_excluded AS notes,
            stale_since_at AS since FROM snapshot_state`).get()!
        const file = join(service.workspace, 'snapshot/planloom-snapshot.html')
        const observe = async () => {
          const state = row()
          const html = await readFile(file, 'utf8')
          const note = db.prepare('SELECT note FROM unplanned_activity WHERE id = ?').get(activity.unplannedActivityId)
          const directory = join(service.workspace, 'snapshot')
          const temporary = (await readdir(directory)).filter(name => /^\.planloom-snapshot-\d+\.html\.tmp$/.test(name))
          return { ...state, note: note?.note === secret, html: html.includes(secret), owner: html.includes('并发活动保留'),
            temporary: await Promise.all(temporary.map(async name => (await readFile(join(directory, name), 'utf8')).includes(secret))) }
        }
        async function waitForCause(cause: 'deletion' | 'notes') {
          const deadline = Date.now() + 5000
          while (!row()[cause] && Date.now() < deadline) await delay(20)
          if (!row()[cause]) throw new Error('未观察到已提交的失效原因 ' + cause)
        }
        const initial = await observe()
        await service.setClock('2026-11-19T04:01:00Z')
        const samples = await withPublicationBreakpoint(service.debugPort, mode, async ({ pause, proceed, release }) => {
          const writing = generate()
          await pause()
          if (mode === 'AFTER_REPLACE') {
            const deleting = remove()
            const replacement = await observe()
            await release()
            return [replacement, [await writing, await deleting].map(value => [value.status, value.body.code])]
          }
          const closing = request('PATCH', '/snapshot/settings', { baseVersion: snapshot.version, includeNotes: false })
          await waitForCause('notes')
          const closed = await observe()
          await service.setClock('2026-11-19T04:02:00Z')
          const deleting = remove()
          await waitForCause('deletion')
          const combined = await observe()
          proceed()
          await pause()
          const newTemporaryFile = await observe()
          await release()
          return [closed, combined, newTemporaryFile,
            [await writing, await closing, await deleting].map(value => [value.status, value.body.code])]
        })
        expect(JSON.stringify({ initial, samples, final: await observe() }, null, 2) + '\n')
          .toMatchSnapshot(`s5-delete-snapshot-${mode.toLowerCase()}.json`)
      })
  }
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
  test(`删除确认、实际快照残留和状态未确认 · ${viewport.width}×${viewport.height}`, async ({ page, service }, info) => {
    const businessDate = '2026-11-16'
    const { data, web, id } = await planForDeletion(page, service, { businessDate, taskName: '刷 MySQL 面试题' })
    await service.setClock(businessDate + 'T04:10:00Z')
    const item = '/plan-items/' + id
    await data('PATCH', item + '/execution', { baseVersion: 0, note: '随计划删除的备注' })
    const segment = await data('POST', item + '/execution-segments', {
      baseVersion: 1, timeRange: timeRange('11:58', '12:06', businessDate),
    })
    await data('POST', '/execution-segments/' + segment.segmentId + '/void', { baseVersion: segment.version })
    const snapshot = await data('GET', '/snapshot')
    if (!snapshot.includeNotes) await data('PATCH', '/snapshot/settings', { baseVersion: snapshot.version, includeNotes: true })
    await data('POST', '/snapshot/generate', undefined, web, '')
    const file = join(service.workspace, 'snapshot/planloom-snapshot.html')
    await page.setViewportSize(viewport)
    await page.goto(service.url + '/day/' + businessDate)
    const segmentMenu = page.locator('summary[aria-label="执行时段操作"]')
    const segmentDelete = page.locator('.day-segment').getByRole('button', { name: '永久删除', exact: true })
    await segmentMenu.click()
    await segmentDelete.click()
    const confirmation = page.getByRole('dialog', { name: '永久删除执行时段？' })
    const visual = [await observeDialog(info, confirmation, 's5-delete-segment-confirm', viewport.width)]
    const segmentConfirmation = await confirmationContent(confirmation)
    await confirmation.getByRole('button', { name: '取消', exact: true }).click()
    const cancellation = await data('GET', '/days/' + businessDate)
    expect(JSON.stringify({
      segmentsAfterCancel: cancellation.items[0].execution.segments.length,
      confirmation: segmentConfirmation,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    }, null, 2) + '\n').toMatchSnapshot('s5-delete-layout-' + viewport.width + '.json')

    if (!await segmentDelete.isVisible()) await segmentMenu.click()
    await segmentDelete.click()
    execFileSync('/usr/bin/chflags', ['uchg', file])
    try {
      await confirmation.getByRole('button', { name: '永久删除', exact: true }).click()
      const residue = page.getByRole('dialog', { name: '已永久删除执行时段 11:58–12:06' })
      await residue.getByRole('button', { name: '复制快照文件' }).waitFor()
      visual.push(await observeDialog(info, residue, 's5-delete-snapshot-residue', viewport.width))
      await residue.getByRole('button', { name: '知道了' }).click()
    } finally {
      execFileSync('/usr/bin/chflags', ['nouchg', file])
    }

    await page.route('**/api/snapshot', route => route.abort('failed'))
    await page.locator('summary[aria-label="备注操作"]').click()
    await page.getByRole('region', { name: '备注', exact: true })
      .getByRole('button', { name: '永久删除', exact: true }).click()
    const deleteNote = page.getByRole('dialog', { name: '永久删除备注？' })
    await deleteNote.getByRole('button', { name: '永久删除', exact: true }).click()
    const pending = page.getByRole('dialog', { name: '已永久删除备注' })
    await pending.getByText('删除成功，快照清理结果尚未确认：暂时无法读取快照状态。', { exact: true }).waitFor()
    visual.push(await observeDialog(info, pending, 's5-delete-snapshot-unconfirmed', viewport.width))
    if (viewport.width === 1440) {
      await page.unroute('**/api/snapshot')
      await pending.getByRole('link', { name: '前往设置' }).click()
      const heading = page.getByRole('heading', { name: 'HTML 只读快照', exact: true })
      await heading.waitFor()
      const url = new URL(page.url())
      const active = page.getByRole('navigation', { name: '设置分类' }).locator('a[aria-current=page]')
      expect(JSON.stringify({
        path: url.pathname, category: url.searchParams.get('category'),
        selected: await active.innerText(), section: await heading.innerText(),
      }, null, 2) + '\n').toMatchSnapshot('s5-delete-snapshot-settings-destination.json')
    }
    if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
      expect(JSON.stringify(visual, null, 2) + '\n').toMatchSnapshot('s5-delete-day-visual.json')
    }
  })
}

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
