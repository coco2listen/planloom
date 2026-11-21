import { readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'
import { variantEvidence } from './visual-evidence'
import type { HistoryEntry, HistoryPage } from '../src/features/audit/types/history'

const passOperations = ['CONFIRM_REVIEW_PASS', 'UNDO_REVIEW_PASS']
const snapshot = (value: unknown) => JSON.stringify(value, (key, value) =>
  (key === 'id' || key === 'operationId' || key === 'pendingChangeId') && typeof value === 'string' && /^\d+$/.test(value)
    ? '<id>' : value, 2) + '\n'

function passView(entry: HistoryEntry) {
  return [entry.operationType, entry.channel, entry.subject.type, entry.changes.map(change =>
    [change.field, change.oldValue, change.newValue])]
}

test('任务、复习序列和历史归属目标从真实事实读取操作和渠道', async ({ page, service }) => {
  await service.setClock('2026-11-15T06:00:00Z')
  const { data, createGoal, createTask, mcp } = await goalTestSession(page, service, '2026-11-15')
  const fromGoalId = (await createGoal({ name: '原归属' })).goal.goal.goalId
  const toGoalId = (await createGoal({ name: '更正归属' })).goal.goal.goalId
  const outside = (await createGoal({ name: '未涉目标' })).goal.goal.goalId
  const study = (await data('GET', '/activity-tags')).items.find((row: { builtinCode: string }) => row.builtinCode === 'STUDY').activityTagId
  const taskId = await createTask({ name: '刷 MySQL 面试题', needsReview: true, activityTagId: study,
    attributions: [{ goalId: fromGoalId }, { goalId: toGoalId }] })
  const taskPath = '/tasks/' + taskId
  await data('POST', '/days/2026-11-15/unplanned-activities', { name: '已有投入', activityTagId: study, taskId,
    timeRange: { start: { local: '2026-11-15T09:00' }, end: { local: '2026-11-15T09:20' } } })
  const completion = await data('POST', taskPath + '/complete/preview', { baseVersion: 0 })
  const { reviewSequenceId } = await data('POST', taskPath + '/complete', { baseVersion: 0, previewBasis: completion.previewBasis })
  await service.setClock('2026-11-16T06:00:00Z')
  const proposed = await data('POST', taskPath + '/attribution-corrections', {
    baseVersion: 1, fromGoalId, toGoalId, dateFrom: '2026-11-15', dateTo: '2026-11-15',
  }, mcp)
  await data('POST', '/pending-changes/' + proposed.pendingChange.pendingChangeId + '/confirm')
  const passPath = '/review-sequences/' + reviewSequenceId + '/rounds/1/pass'
  const carrier = async (name: string) => (await data('POST', '/days/2026-11-16/unplanned-activities', {
    name, taskId, activityTagId: study, review: { reviewSequenceId, round: 1 },
  })).unplannedActivityId as string
  const first = await carrier('首次复习')
  await data('POST', passPath, { baseVersion: 0, carrier: { unplannedActivityId: first } })
  await data('POST', passPath + '/undo', { baseVersion: 1 })
  const second = await carrier('再次复习')
  await data('POST', passPath, { baseVersion: 2, carrier: { unplannedActivityId: second } })
  const sequencePath = '/history/REVIEW_SEQUENCE/' + reviewSequenceId
  const reviewPage: HistoryPage = await data('GET', sequencePath + '?limit=1')
  const next: HistoryPage = await data('GET', sequencePath + '?before=' + reviewPage.nextCursor)
  const review: HistoryPage = await data('GET', sequencePath, undefined, mcp)
  const tasks: HistoryPage = await data('GET', '/history/TASK/' + taskId)
  const detail = await data('GET', taskPath)
  const traced = await Promise.all([fromGoalId, toGoalId, outside].map(goalId => data('GET', '/history/GOAL/' + goalId))) as HistoryPage[]
  const extract = (entries: HistoryPage) => entries.items.filter(entry => entry.operationType === 'CORRECT_TASK_ATTRIBUTION_HISTORY')
    .map(entry => ({
      channel: entry.channel,
      via: entry.viaPendingChange?.proposedChannel ?? null,
      proposal: entry.proposal?.status ?? null,
      subject: entry.subject,
      changes: entry.changes,
    }))
  const rows = [...reviewPage.items, ...next.items]
  await page.goto(service.url + taskPath)
  await page.locator('.entity-history-card').getByRole('button', { name: '查看全部' }).click()
  const history = page.getByRole('dialog', { name: '变更历史' })
  await history.getByText('撤销复习达标', { exact: true }).waitFor()
  const ui = await history.locator('.entity-history-line').filter({ hasText: /确认复习达标|撤销复习达标/ }).allTextContents()
  expect(snapshot({
    passOrder: rows.filter(entry => passOperations.includes(entry.operationType)).map(passView),
    counts: [reviewPage.total, rows.length, new Set(rows.map(entry => entry.operationId)).size, next.nextCursor],
    sameRead: JSON.stringify(review.items) === JSON.stringify(rows),
    sameTaskPasses: JSON.stringify(tasks.items.filter(entry => passOperations.includes(entry.operationType)))
      === JSON.stringify(rows.filter(entry => passOperations.includes(entry.operationType))),
    sameTaskRecent: JSON.stringify(detail.recentHistory) === JSON.stringify(tasks.items.slice(0, 2)),
    corrections: [extract(tasks), ...traced.map(extract)],
    ui,
  })).toMatchSnapshot('history-business-sources.json')
})

test('作息例外重建后可查各自历史，永久删除的阶段和里程碑只保留允许的元数据', async ({ page, service }, info) => {
  const { data, request, createGoal, createTask, mcp } = await goalTestSession(page, service)
  const target = (await createGoal({ name: 'Java 后端', phases: [
    { clientRef: 'prior', name: '应清理阶段', description: '阶段私有字段', exitConditions: [{ content: '退出条件私有字段' }] },
    { clientRef: 'remaining', name: '保留阶段', predecessorRefs: ['prior'] },
  ], milestones: [
    { clientRef: 'purged', name: '应清理里程碑', conditions: [{ content: '成果条件私有字段' }] },
  ] })).goal
  const goalId = target.goal.goalId
  const phaseId = target.phases[0].phaseId
  const milestoneId = target.milestones[0].milestoneId
  const taskId = await createTask({ name: '刷 MySQL 面试题', priority: 'HIGH', dueDate: '2026-11-30',
    estimatedMinutes: 360, attributions: [{ goalId, phaseId }] })
  await data('PUT', '/tasks/' + taskId + '/attributions', { baseVersion: 0, attributions: [{ goalId }] }, mcp)
  const paths = ['/phases/' + phaseId, '/milestones/' + milestoneId]
  for (const path of paths) {
    const preview = await data('POST', path + '/deletion-preview')
    await data('DELETE', path + '?' + new URLSearchParams({ baseVersion: '0', previewBasis: preview.previewBasis }))
  }
  const direct = await Promise.all(paths.map(path => request('POST', path + '/deletion-preview')))
  const history = await data('GET', '/history/GOAL/' + goalId) as HistoryPage
  const task = await data('GET', '/history/TASK/' + taskId) as HistoryPage
  const removed = history.items.filter(entry => entry.deletion === 'PERMANENT').map(entry =>
    [entry.operationType, entry.channel, entry.subject, entry.changes])
  const references = task.items.flatMap(entry => entry.changes)
    .filter(change => change.field === 'ATTRIBUTIONS').map(change => [change.oldValue, change.newValue])
  const stillPrivate = ['应清理阶段', '阶段私有字段', '退出条件私有字段', '应清理里程碑', '成果条件私有字段']
    .filter(text => JSON.stringify([history, task]).includes(text))
  const study = (await data('GET', '/activity-tags')).items.find((row: { builtinCode: string }) => row.builtinCode === 'STUDY').activityTagId
  const day = '2026-11-20'
  const slot = { start: '04:00', end: '04:00', fixedOccupied: false, activityName: null, activityTagId: study }
  const template = { baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: day, slots: Array.from({ length: 7 }, (_, index) => ({ ...slot, weekday: index + 1 })) }
  const templatePreview = await data('POST', '/schedule/week-template/preview', template)
  await data('PUT', '/schedule/week-template', { ...template, previewBasis: templatePreview.previewBasis })
  const makeException = () => data('POST', '/schedule/exceptions', { businessDate: day,
    slots: [{ ...slot, start: null, end: null }] })
  const prior = await makeException()
  await data('DELETE', '/schedule/exceptions/' + prior.exceptionId + '?baseVersion=0')
  const replacement = await makeException()
  const exception = (id: string) => data('GET', '/history/SCHEDULE_EXCEPTION/' + id) as Promise<HistoryPage>
  const exceptionView = (result: HistoryPage) => [result.total, result.items.map(entry =>
    [entry.operationType, entry.channel, entry.deletion, entry.changes.map(change => [change.field, change.oldValue?.type, change.newValue?.type])])]
  const oldRows = await exception(prior.exceptionId)
  const newRows = await exception(replacement.exceptionId)
  await page.goto(service.url + '/tasks/' + taskId)
  const card = page.locator('.entity-history-card')
  await card.getByRole('heading', { name: '变更历史' }).waitFor()
  const formal = []
  const overflow = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    const folder = viewport.width === 1440 ? 'wide-formal' : 'narrow-formal'
    const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder
      + '/task-detail_变体_变更历史_子任务已永久删除.png', import.meta.url))
    await page.evaluate(() => document.fonts.ready)
    const measured = await variantEvidence(info, '任务历史删除占位-' + viewport.width,
      await page.screenshot({ animations: 'disabled' }), reference, { left: viewport.width - 472, right: viewport.width - 32, top: 176 })
    formal.push({ width: viewport.width, withinTolerance: measured.differingPixels <= 7_000 })
    overflow.push(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
  }
  await card.getByRole('button', { name: '查看全部' }).click()
  const popup = page.getByRole('dialog', { name: '变更历史' })
  await popup.getByText(/已删除的阶段/).last().waitFor()
  const placeholder = (await popup.getByText(/已删除的阶段/).allTextContents()).join('\n')
  expect(snapshot({
    removed, references, stillPrivate, direct: direct.map(response => [response.status, response.body.code]),
    ownerTotal: [history.total, new Set(history.items.map(entry => entry.operationId)).size],
    oldId: exceptionView(oldRows), newId: exceptionView(newRows), reusesId: prior.exceptionId === replacement.exceptionId,
    placeholder, overflow,
  })).toMatchSnapshot('history-deletion-sources.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(snapshot(formal)).toMatchSnapshot('history-deletion-formal.json')
  }
})
