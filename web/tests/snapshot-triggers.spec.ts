import { expect, type Page } from '@playwright/test'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { goalTestSession } from './goal-detail-fixture'
import { test, templateFromLegacy } from './isolated-server'

async function snapshotFixture(page: Page, service: Parameters<typeof goalTestSession>[1]) {
  const session = await goalTestSession(page, service)
  const file = join(service.workspace, 'snapshot', 'planloom-snapshot.html')
  await session.data('POST', '/snapshot/generate')
  const read = async () => {
    const inode = (await stat(file)).ino
    const html = await readFile(file, 'utf8')
    const status = await session.data('GET', '/snapshot')
    return { status, html, inode }
  }
  const next = async (previous: number) => {
    const deadline = performance.now() + 4000
    do {
      const current = await read()
      if (current.inode !== previous && !current.status.generationInProgress) return current
      await delay(40)
    } while (performance.now() < deadline)
    throw new Error('已提交的变更未更新快照文件')
  }
  return { ...session, read, next }
}

test('只在实际业务日界更新快照窗口和生效配置', async ({ page, service }) => {
  const { data, read, next } = await snapshotFixture(page, service)
  // 固化当前业务日，验证已经开始使用后的延后生效规则。
  await data('POST', '/days/2026-11-19/review/confirmation')
  const initial = await read()
  const changes = { boundaryTime: '06:00', zoneId: 'Asia/Tokyo' }
  const preview = await data('POST', '/settings/business-day/preview', changes)
  const scheduled = await data('PUT', '/settings/business-day', { ...changes, previewBasis: preview.previewBasis })
  const project = (entry: typeof initial) => ({
    success: new Date(entry.status.lastSuccessAt).toISOString(),
    state: entry.status.fileState,
    header: /生成于 ([^<]+)<span class="separator"><\/span>业务日期 ([^<]+)/.exec(entry.html)?.slice(1),
    dates: Array.from(entry.html.matchAll(/href="#day-([\d-]+)"/g), match => match[1]),
  })

  await service.setClock('2026-11-19T19:59:59.999Z')
  await delay(1000)
  const beforeTransition = await read()
  await service.setClock('2026-11-19T20:00:00Z')
  const atTransition = await next(initial.inode)

  await service.setClock('2026-11-20T20:59:59.999Z')
  await delay(1000)
  const beforeNextBoundary = await read()
  await service.setClock('2026-11-20T21:00:00Z')
  const atNextBoundary = await next(atTransition.inode)
  expect(JSON.stringify({
    scheduled: [scheduled.current.zoneId, scheduled.scheduled.zoneId, preview.transitionDay.startAt,
      preview.transitionDay.endAt],
    initial: project(initial),
    beforeTransitionUnchanged: beforeTransition.inode === initial.inode,
    atTransition: project(atTransition),
    beforeNextBoundaryUnchanged: beforeNextBoundary.inode === atTransition.inode,
    atNextBoundary: project(atNextBoundary),
  }, null, 2) + '\n').toMatchSnapshot('snapshot-trigger-day-boundary.json')
})

test('补做复盘只刷新窗口内日期，幂等重放保留原文件', async ({ page, service }) => {
  const { data, request, read, next, web } = await snapshotFixture(page, service)
  const initial = await read()
  const outside = await request('POST', '/days/2026-11-12/review/confirmation')
  await delay(1000)
  const outsideFile = await read()
  const insidePath = '/days/2026-11-13/review/confirmation'
  const inside = await request('POST', insidePath, undefined, web, 'inside')
  const insideFile = await next(initial.inode)
  const replay = await request('POST', insidePath, undefined, web, 'inside')
  await delay(1000)
  const replayFile = await read()
  const reviewSection = insideFile.html.split('<section id="day-2026-11-13">')[1]?.split('</section>')[0]

  expect(JSON.stringify({
    outside: [outside.status, outside.body.data.businessDate, outsideFile.inode === initial.inode,
      insideFile.html.includes('id="day-2026-11-12"')],
    inside: [inside.status, inside.body.data.businessDate, insideFile.status.fileState,
      (await data('GET', '/days/2026-11-13/review')).confirmation?.firstConfirmedAt,
      /复盘 · 已确认<\/span><small>([^<]+)/.exec(reviewSection ?? '')?.[1]],
    replay: [replay.status, replay.body.data.confirmedAt, replayFile.inode === insideFile.inode],
  }, null, 2) + '\n').toMatchSnapshot('snapshot-trigger-review.json')
})

test('发布及三类正式计划项触发刷新，连续修改只替换一次文件', async ({ page, service }) => {
  const { data, request, mcp, web, createTask, read, next } = await snapshotFixture(page, service)
  const date = '2026-11-20'
  const day = '/days/' + date
  const tags = (await data('GET', '/activity-tags')).items as {
    builtinCode: string; activityTagId: string; version: number
  }[]
  const study = tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  const meal = tags.find(tag => tag.builtinCode === 'MEAL')!
  await data('PATCH', '/activity-tags/' + meal.activityTagId, { baseVersion: meal.version, includeInPlan: true })

  const template = {
    baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: date,
    slots: Array.from({ length: 7 }, (_, index) => [
      { start: '04:00', end: '08:00', activityTagId: meal.activityTagId },
      { start: '08:00', end: '04:00', activityTagId: study },
    ].map(slot => ({ ...slot, weekday: index + 1, activityName: null, fixedOccupied: false }))).flat(),
  }
  await data('PUT', '/schedule/template', { ...templateFromLegacy(template.slots), todayRemaining: 'USE_NEW' })
  const taskId = await createTask({ name: '核对正式计划', activityTagId: study })
  const reviewTaskId = await createTask({ name: '回顾索引原理', activityTagId: study, needsReview: true })
  const complete = '/tasks/' + reviewTaskId + '/complete'
  const completion = await data('POST', complete + '/preview', { baseVersion: 0 })
  const { reviewSequenceId } = await data('POST', complete, { baseVersion: 0, previewBasis: completion.previewBasis })
  const timeRange = (start: string, end: string) =>
    ({ start: { local: date + 'T' + start }, end: { local: date + 'T' + end } })
  let current = await read()
  const summary = () => {
    const section = current.html.split('<section id="day-' + date + '">')[1]?.split('</section>')[0] ?? ''
    return {
      status: current.status.fileState,
      staleCauses: current.status.staleCauses,
      version: /已发布 · 第 (\d+) 版/.exec(section)?.[1],
      items: Array.from(section.matchAll(/class="times">([^<]+).*?<div class="body"><strong>([^<]+)/g),
        item => [item[1], item[2]]),
    }
  }
  const unchanged = async () => {
    await delay(1000)
    const later = await read()
    return later.inode === current.inode && later.status.lastSuccessAt === current.status.lastSuccessAt
      && later.html === current.html
  }
  const refreshed = async () => {
    current = await next(current.inode)
    return summary()
  }

  const draft = await request('PUT', day + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: '草稿中的安排',
    unscheduledTasks: [], items: [{ kind: 'LIFE', activityTagId: meal.activityTagId, aiReason: null, timeRange: timeRange('07:00', '07:15') }],
  }, mcp)
  if (!draft.body.data) throw new Error(JSON.stringify(draft))
  const draftUnchanged = await unchanged()
  const publish = '/drafts/' + draft.body.data.draftId + '/publish'
  const publishInput = { baseDraftVersion: draft.body.data.draftVersion }
  const rejected = await request('POST', publish, { baseDraftVersion: publishInput.baseDraftVersion + 1 })
  const rejectedUnchanged = await unchanged()
  const published = await request('POST', publish, publishInput, web, 'publish-once')
  if (!published.body.data) throw new Error(JSON.stringify(published))
  const publication = await refreshed()
  const replayed = await request('POST', publish, publishInput, web, 'publish-once')
  const replayUnchanged = await unchanged()
  const life = (await data('GET', day)).items[0]
  const itemPath = '/plan-items/'
  const movedLife = await data('PATCH', itemPath + life.planItemId, {
    basePlanVersion: life.planVersion, timeRange: timeRange('07:05', '07:20'),
  })
  const lifeChange = await refreshed()
  const task = await data('POST', day + '/plan-items', {
    basePlanVersion: movedLife.planVersion, kind: 'TASK', activityTagId: study, taskId, timeRange: timeRange('09:00', '09:30'),
  })
  const taskCreation = await refreshed()
  const movedTask = await data('PATCH', itemPath + task.planItemId, {
    basePlanVersion: task.planVersion, timeRange: timeRange('09:10', '09:30'),
  })
  const taskChange = await refreshed()
  const review = await data('POST', day + '/plan-items', {
    basePlanVersion: movedTask.planVersion, kind: 'REVIEW', activityTagId: study, taskId: reviewTaskId,
    review: { reviewSequenceId, round: 1 }, timeRange: timeRange('10:00', '10:30'),
  })
  const reviewCreation = await refreshed()
  const moveReview = (basePlanVersion: number, end: string) => data('PATCH', itemPath + review.planItemId, {
    basePlanVersion, timeRange: timeRange('10:00', end),
  })
  const first = await moveReview(review.planVersion, '10:35')
  const beforeLastWriteUnchanged = (await read()).inode === current.inode
  const second = await moveReview(first.planVersion, '10:40')
  const combined = await refreshed()
  const combinedOnce = await unchanged()
  const noOp = await moveReview(second.planVersion, '10:40')
  const noOpUnchanged = await unchanged()
  const database = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  const removal = await (async () => {
    try {
      const sequence = database.prepare('SELECT invalidation_seq FROM snapshot_state')
      const previous = sequence.get()!.invalidation_seq
      const response = await request('DELETE', itemPath + review.planItemId + '?basePlanVersion=' + noOp.planVersion)
      const snapshot = await refreshed()
      return { status: response.status, snapshot, invalidationUnchanged: sequence.get()!.invalidation_seq === previous }
    } finally {
      database.close()
    }
  })()

  const execution = await request('PATCH', itemPath + life.planItemId + '/execution', { baseVersion: 0, note: '普通自动保存' })
  const executionUnchanged = await unchanged()
  const proposal = await request('POST', '/rules', {
    body: '上午先完成重要任务。', goalIds: [], dateFrom: null, dateTo: null,
  }, mcp)
  const proposalUnchanged = await unchanged()
  const exception = await data('POST', '/schedule/exceptions', {
    businessDate: date, slots: [{ activityTagId: study, fixedOccupied: false, start: null, end: null }],
  })
  const deletedException = await request('DELETE', '/schedule/exceptions/' + exception.exceptionId + '?baseVersion=' + exception.version)
  const exceptionUnchanged = await unchanged()

  expect(JSON.stringify({
    draft: [draft.status, draftUnchanged],
    rejectedPublication: [rejected.status, rejected.body.code, rejectedUnchanged],
    publication: [published.status, publication],
    publicationReplay: [replayed.status, replayUnchanged],
    lifeChange,
    taskCreation,
    taskChange,
    reviewCreation,
    coalescedReviewChanges: [first.planVersion, beforeLastWriteUnchanged, second.planVersion, combined, combinedOnce],
    identicalReviewChange: [noOp.planVersion, noOpUnchanged],
    removal,
    nonTriggers: {
      execution: [execution.status, execution.body.data?.execution?.note?.text, executionUnchanged],
      proposal: [proposal.status, proposal.body.code, proposalUnchanged],
      deleteScheduleException: [deletedException.status, exceptionUnchanged],
    },
  }, null, 2) + '\n').toMatchSnapshot('snapshot-trigger-plan-writes.json')
})
