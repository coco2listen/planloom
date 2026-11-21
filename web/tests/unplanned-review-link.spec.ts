import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Page } from '@playwright/test'
import type { UnplannedActivityVO } from '../src/features/execution/types/execution'
import type { DayPlanVO } from '../src/features/dayplan/types/dayplan'
import type { TaskDetail } from '../src/features/task/types/task'
import { test } from './isolated-server'
import { componentEvidence } from './visual-evidence'

const date = '2026-11-16'
const scope = '运行时数据区（堆、栈、方法区）、对象分配与 TLAB、happens-before 规则'
const criteria = '不看笔记画出运行时数据区，并讲清 volatile 的可见性与有序性保证'
const activityName = '回看 JVM 内存模型笔记'
const taskName = 'JVM 内存模型'

test.use({ initialClock: '2026-11-15T04:00:00Z' })

async function session(page: Page, service: {
  url: string; workspace: string; mcpToken: () => Promise<string>; setClock: (instant: string) => Promise<void>;
}) {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL('**/day/2026-11-15')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function send(method: string, path: string, data?: object, bearer = false) {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, data, headers: { ...(bearer ? mcp : web), 'Idempotency-Key': randomUUID() },
    })
    return { status: response.status(), body: await response.json() }
  }
  async function read<T>(method: string, path: string, data?: object, bearer = false): Promise<T> {
    const response = await send(method, path, data, bearer)
    if (response.status >= 400) throw new Error(JSON.stringify({ method, path, ...response }))
    return response.body.data
  }
  async function task(name: string) {
    const row = await read<{ taskId: string; version: number }>('POST', '/tasks', {
      name, needsReview: true, executionScope: scope, completionCriteria: criteria,
    }, true)
    const path = '/tasks/' + row.taskId
    const { previewBasis } = await read<{ previewBasis: string }>('POST', path + '/complete/preview', { baseVersion: row.version })
    await read('POST', path + '/complete', { baseVersion: row.version, previewBasis })
    const detail = await read<TaskDetail>('GET', path)
    return { id: row.taskId, review: { reviewSequenceId: detail.review.sequences[0].reviewSequenceId, round: 1 } }
  }
  const tagList = await read<{ items: { name: string; activityTagId: string }[] }>('GET', '/activity-tags')
  const reviewTag = tagList.items.find(row => row.name === '复习')!.activityTagId
  const dayPath = '/days/' + date
  return { send, read, task, reviewTag, dayPath, activityPath: dayPath + '/unplanned-activities' }
}

test('计划外活动的复习关联验证原任务、轮次、版本和清除语义', async ({ page, service }) => {
  const { send, read, task, reviewTag, dayPath, activityPath } = await session(page, service)
  const original = await task(taskName)
  const other = await task('其他任务')
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    db.prepare("UPDATE review_sequence SET status = 'PAUSED' WHERE id = ?").run(original.review.reviewSequenceId)
  } finally {
    db.close()
  }
  await service.setClock(date + 'T12:20:00Z')
  const data = { name: activityName, activityTagId: reviewTag }
  const project = (row?: UnplannedActivityVO) => row && ({
    version: row.version, task: row.task?.name, review: row.review ? {
      round: row.review.round, dueDate: row.review.dueDate, source: row.review.sourceTaskName,
      scope: row.review.lockedScope, criteria: row.review.completionCriteria,
      passedAt: row.review.passedAt, roundPlanItems: row.review.roundPlanItems,
    } : null,
  })
  const created = await send('POST', activityPath, { ...data, taskId: original.id, review: original.review })
  const outcome = (result: Awaited<ReturnType<typeof send>>) => [result.status, result.body.code]
  const attempts = {
    unlinked: outcome(await send('POST', activityPath, { ...data, review: original.review })),
    wrongTask: outcome(await send('POST', activityPath, { ...data, taskId: other.id, review: original.review })),
    outOfRange: outcome(await send('POST', activityPath, { ...data, taskId: original.id, review: { ...original.review, round: 6 } })),
    undefinedRound: outcome(await send('POST', activityPath, { ...data, taskId: original.id, review: { ...original.review, round: 2 } })),
    mcp: outcome(await send('POST', activityPath, { ...data, taskId: original.id, review: original.review }, true)),
  }
  const snapshots: Record<string, unknown> = { create: [outcome(created), project(created.body.data)], attempts }
  if (created.status === 201) {
    const itemId = created.body.data.unplannedActivityId
    const path = '/unplanned-activities/' + itemId
    const row = async (bearer = false) => (await read<DayPlanVO>('GET', dayPath, undefined, bearer))
      .unplannedActivities.find(activity => activity.unplannedActivityId === itemId)
    const field = { baseVersion: 0 }
    snapshots.unlinkWithoutClearing = outcome(await send('PATCH', path, { ...field, taskId: null }))
    snapshots.swapWithoutRelinking = outcome(await send('PATCH', path, { ...field, taskId: other.id }))
    snapshots.readAfterFailure = project(await row())
    snapshots.mcpRead = project(await row(true))
    const retargeted = await send('PATCH', path, { ...field, taskId: other.id, review: other.review })
    snapshots.retargeted = [outcome(retargeted), project(retargeted.body.data)]
    const stale = await send('PATCH', path, { ...field, review: null })
    snapshots.stale = [outcome(stale), stale.body.versionConflict?.fields.map((entry: { field: string }) => entry.field)]
    snapshots.readAfterStale = project(await row())
    const cleared = await send('PATCH', path, { baseVersion: 1, taskId: null, review: null })
    snapshots.cleared = [outcome(cleared), project(await row())]
  }
  // 达标写入在 09 交付。这里用真实约束准备已结束及已作废序列，只经 HTTP 验收活动关联。
  await service.setClock('2027-01-10T12:00:00Z')
  const progressDates = [date, '2026-11-19', '2026-11-26', '2026-12-10', '2027-01-09']
  const anchors = []
  for (const date of progressDates) {
    const anchor = await read<UnplannedActivityVO>('POST', '/days/' + date + '/unplanned-activities', {
      ...data, name: '历史达标承载记录', taskId: original.id,
    })
    anchors.push(anchor.unplannedActivityId)
  }
  const history = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    history.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE')
    const operation = history.prepare(
      "INSERT INTO operation_record (id, channel, operation_type, occurred_at) VALUES (?, 'WEB', 'CONFIRM_REVIEW_PASS', ?)")
    const pass = history.prepare(
      'INSERT INTO review_pass (id, review_sequence_id, round_no, unplanned_activity_id, completion_business_date, confirmed_at, operation_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
    for (const [index, date] of progressDates.entries()) {
      const at = Date.parse(date + 'T12:00:00Z')
      operation.run(index + 1, at)
      pass.run(index + 1, original.review.reviewSequenceId, index + 1, anchors[index], date, at, index + 1)
    }
    history.prepare("UPDATE review_sequence SET status = 'ENDED' WHERE id = ?").run(original.review.reviewSequenceId)
    history.prepare("UPDATE review_sequence SET status = 'VOIDED' WHERE id = ?").run(other.review.reviewSequenceId)
    history.exec('COMMIT')
  } finally {
    history.close()
  }
  const ended = await send('POST', activityPath, { ...data, taskId: original.id, review: original.review })
  snapshots.ended = [outcome(ended), project(ended.body.data)]
  snapshots.voided = outcome(await send('POST', activityPath, { ...data, taskId: other.id, review: other.review }))
  expect(JSON.stringify(snapshots, null, 2) + '\n').toMatchSnapshot('s3-unplanned-review-link.json')
})

test('计划外活动更改复习关联并在详情展示冻结范围', async ({ page, service }, info) => {
  const { read, task, reviewTag, dayPath, activityPath } = await session(page, service)
  const original = await task(taskName)
  const slots = Array.from({ length: 7 }, (_, i) => ({
    weekday: i + 1, start: '04:00', end: '04:00', activityTagId: reviewTag, fixedOccupied: false,
  }))
  const template = {
    baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: date, slots,
  }
  const { previewBasis } = await read<{ previewBasis: string }>('POST', '/schedule/week-template/preview', template)
  await read('PUT', '/schedule/week-template', { ...template, previewBasis })
  await service.setClock(date + 'T14:30:00Z')
  await read('POST', activityPath, {
    name: activityName, activityTagId: reviewTag, taskId: original.id,
    timeRange: { start: { local: date + 'T17:20' }, end: { local: date + 'T17:50' } },
  })
  await page.goto(service.url + '/day/' + date)
  await page.getByRole('button', { name: activityName, exact: true }).click()
  await page.getByRole('button', { name: '编辑活动', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '编辑计划外活动', exact: true })
  await dialog.getByRole('switch', { name: '标记为复习' }).check()
  const round = dialog.getByRole('combobox', { name: '复习序列与轮次' })
  await round.selectOption(original.review.reviewSequenceId + ':1')
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  const details = page.getByRole('region', { name: '复习范围与完成标准' })
  await details.getByText(scope, { exact: true }).waitFor()
  const measurements = []
  const layout = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0) })
    const screen = await page.screenshot({ animations: 'disabled' })
    const folder = viewport.width === 1440 ? 'candidate' : 'narrow-candidate'
    const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder
      + '/day-review_变体_计划外活动详情_复习待确认.png', import.meta.url))
    const region = { left: viewport.width - 462, right: viewport.width - 32, top: 176, bottom: 600 }
    const pixels = await componentEvidence(info, '计划外活动复习关联-' + viewport.width, screen, reference, region, region)
    measurements.push({ width: viewport.width, withinTolerance: pixels.differingPixels <= 7_000 })
    layout.push({ width: viewport.width, overflow: await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth) })
  }
  await page.getByRole('button', { name: '记录计划外活动', exact: true }).click()
  const create = page.getByRole('dialog', { name: '记录计划外活动', exact: true })
  const switchControl = create.getByRole('switch', { name: '标记为复习' })
  const linkedTask = create.getByRole('combobox', { name: '关联任务（选填）' })
  const initiallyDisabled = await switchControl.isDisabled()
  await create.getByLabel('活动名称', { exact: true }).fill('追加复习')
  await linkedTask.selectOption(original.id)
  await switchControl.check()
  await linkedTask.selectOption('')
  const unlink = { disabled: await switchControl.isDisabled(), checked: await switchControl.isChecked() }
  await linkedTask.selectOption(original.id)
  await switchControl.check()
  await create.getByRole('combobox', { name: '复习序列与轮次' }).selectOption(original.review.reviewSequenceId + ':1')
  await create.getByRole('combobox', { name: '活动标签', exact: true }).selectOption(reviewTag)
  await create.getByRole('button', { name: '保存', exact: true }).click()
  await create.waitFor({ state: 'hidden' })
  const day = await read<DayPlanVO>('GET', dayPath)
  const savedReviews = day.unplannedActivities.map(row => [row.name, row.review?.sourceTaskName, row.review?.round])
  expect(JSON.stringify({
    savedReviews,
    controls: { initiallyDisabled, unlink },
    details: (await details.innerText()).split('\n'), layout,
  }, null, 2) + '\n').toMatchSnapshot('s3-unplanned-review-layout.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(measurements, null, 2) + '\n').toMatchSnapshot('s3-unplanned-review-formal.json')
  }
})
