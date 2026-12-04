import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, type Page, type Request } from '@playwright/test'
import { goalTestSession, withGoalMcpClient } from './goal-detail-fixture'
import { test } from './isolated-server'
import type { ExecutionSegmentVO } from '../src/features/execution/types/execution'
import type { EffectiveScheduleVO } from '../src/features/schedule/types/schedule'

const date = '2026-11-20'
const target = '/days/' + date
const dayPage = '/day/' + date

async function preparePlan(session: Awaited<ReturnType<typeof goalTestSession>>) {
  const { data } = session
  const meal = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'MEAL')
  if (!meal) throw new Error('隔离夹具缺少用餐标签')
  await data('PATCH', '/activity-tags/' + meal.activityTagId, { baseVersion: meal.version, includeInPlan: true })
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '12:00', endTime: '13:00', activityTagId: meal.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  })
  return {
    items: [{ kind: 'LIFE', activityTagId: meal.activityTagId, aiReason: '沿用用餐时段。',
      timeRange: { start: { local: date + 'T12:00' }, end: { local: date + 'T12:10' } } }],
  }
}

async function seedPlan(session: Awaited<ReturnType<typeof goalTestSession>>) {
  await session.data('POST', target + '/plan', await preparePlan(session), session.mcp)
  return session.data('GET', target)
}

function focus(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement
    return { tag: element?.tagName, text: element?.getAttribute('aria-label') ?? element?.textContent?.trim().slice(0, 40) }
  })
}

test('开始计时丢响应、停止计时缺失业务数据时凭执行时段核实', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  await seedPlan(session)
  await service.setClock('2026-11-20T04:00:00Z')
  const item = (await session.data('GET', target)).items[0]

  const results: Record<string, unknown> = {}
  async function loseReceipt(name: string, path: string, actionName: string, nextName: RegExp) {
    const writes: [number, boolean][] = []
    const legacyRequests: string[] = []
    const reads: string[] = []
    await page.route(service.url + path, async route => {
      const response = await route.fetch()
      writes.push([response.status(), !!route.request().headers()['idempotency-key']])
      if (name === '停止') {
        await route.fulfill({ status: response.status(), json: { code: 'SUCCESS', message: '成功', data: null } })
      } else await route.abort('failed')
    })
    await page.route(service.url + path + '/result', async route => {
      legacyRequests.push(route.request().method())
      await route.abort('failed')
    })
    const dateUrl = service.url + '/api' + target
    const read = (request: Request) => { if (writes.length && request.url() === dateUrl) reads.push(request.method()) }
    page.on('request', read)
    await page.getByRole('button', { name: actionName, exact: true }).click()
    const dialog = page.getByRole('dialog');
    const observation = await dialog.getByText(/当前业务状态已达到本次操作的目的/).textContent()
    await dialog.getByRole('button', { name: '完成核实' }).click()
    await page.getByRole('button', { name: nextName }).waitFor({ timeout: 5_000 })
    await dialog.waitFor({ state: 'hidden', timeout: 5_000 })
    page.off('request', read)
    const day = await session.data('GET', target)
    const execution = day.items[0].execution
    const latest = execution.segments.at(-1)
    results[name] = {
      route: new URL(page.url()).pathname, writes, legacyRequests, reads: [...new Set(reads)], observation,
      date: latest.businessDate, state: latest.state,
      running: day.runningTimer?.segmentId === latest.segmentId,
      count: execution.segments.length, actualSeconds: execution.actualSeconds,
    }
    return latest.segmentId
  }

  await page.clock.install({ time: new Date('2026-11-20T04:00:00Z') })
  await page.goto(service.url + dayPage)
  const segment = await loseReceipt('开始', '/api/plan-items/' + item.planItemId + '/timer', '开始计时', /^暂停计时$/)
  const timing = page.locator('.day-live-reading').getByText('计时中', { exact: true })
  const timerOutput = () => timing.evaluate(element => ({
    text: element.textContent,
    live: Boolean(element.closest('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]')),
  }))
  const firstTick = await timerOutput()
  await page.clock.runFor(3100)
  results['运行中'] = [firstTick, await timerOutput()]
  const ring = page.getByRole('progressbar', { name: '执行时间进度', exact: true })
  const ringOutput = () => ring.evaluate(element => ({
    percent: element.getAttribute('aria-valuenow'),
    description: element.getAttribute('aria-valuetext'),
    overtime: element.getAttribute('data-overtime'),
  }))
  await service.setClock('2026-11-20T04:05:01Z')
  await page.reload()
  await ring.waitFor()
  const halfProgress = await ringOutput()
  await service.setClock('2026-11-20T04:11:01Z')
  await page.reload()
  await ring.waitFor()
  results['进度环'] = [halfProgress, await ringOutput()]
  await loseReceipt('停止', '/api/execution-segments/' + segment + '/stop', '暂停计时', /^继续计时$/)
  const versions = await session.data('GET', target + '/plan-versions')
  const review = await session.data('GET', target + '/review')
  results['读取'] = {
    versions: versions.items.length,
    reviewSeconds: review.items[0].item.execution.actualSeconds,
  }
  expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('day-timers-recovered.json')
})

test('计时丢响应后可在恢复读取时核实已删除的时段', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  await seedPlan(session)
  await service.setClock('2026-11-20T04:00:00Z')
  const item = (await session.data('GET', target)).items[0]
  const segment = await session.data('POST', '/plan-items/' + item.planItemId + '/timer', { baseVersion: item.execution.version })
  await service.setClock('2026-11-20T04:10:00Z')
  const segmentPath = '/execution-segments/' + segment.segmentId
  const stopPath = service.url + '/api' + segmentPath + '/stop'
  const reads: [string, number | null][] = []
  const writes: [number, boolean][] = []
  await page.route(stopPath, async route => {
    const stopped = await route.fetch()
    writes.push([stopped.status(), !!route.request().headers()['idempotency-key']])
    const { data: ended } = await stopped.json()
    const deleted = await session.request('DELETE', segmentPath + '?baseVersion=' + ended.version)
    if (deleted.status !== 200) throw new Error(JSON.stringify(deleted))
    await route.abort('failed')
  })
  await page.route('**/api' + target + '/execution-deletions?*', async route => {
    if (!reads.length) {
      reads.push([route.request().method(), null])
      await route.abort('failed')
      return
    }
    const response = await route.fetch({ headers: { ...route.request().headers(), 'Sec-Fetch-Site': 'same-origin' } })
    reads.push([route.request().method(), response.status()])
    await route.fulfill({ response })
  })
  await page.goto(service.url + dayPage)
  await page.getByRole('button', { name: '暂停计时', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const readFailure = await dialog.getByText(/^读取失败：/).textContent()
  await dialog.getByRole('button', { name: '读取最新结果' }).click()
  const observation = await dialog.getByText('原执行时段已永久删除。', { exact: true }).textContent()
  await dialog.getByRole('button', { name: '完成核实' }).click()
  await dialog.waitFor({ state: 'hidden' })
  const day = await session.data('GET', target)
  expect(JSON.stringify({ writes, reads, readFailure, observation, segments: day.items[0].execution.segments.length,
    planVersion: day.formalPlan.versionNo, running: !!day.runningTimer,
    canStart: await page.getByRole('button', { name: '开始计时', exact: true }).isEnabled(),
  }, null, 2) + '\n').toMatchSnapshot('day-timer-deleted-receipt-retry.json')
})

for (const competing of [false, true]) {
  test(competing ? '另端开始同一计时后仅说明当前事实' : '计时结果待核实期间不重发，用户可从最新状态发起新操作', async ({ page, service }) => {
    const session = await goalTestSession(page, service)
    await seedPlan(session)
    await service.setClock('2026-11-20T04:00:00Z')
    const item = (await session.data('GET', target)).items[0]
    const endpoint = '/plan-items/' + item.planItemId + '/timer'
    const requests: boolean[] = []
    let otherStatus: number | undefined
    await page.route(service.url + '/api' + endpoint, async route => {
      requests.push(!!route.request().headers()['idempotency-key'])
      if (requests.length > 1) return route.continue()
      if (competing) otherStatus = (await session.request('POST', endpoint, route.request().postDataJSON(), session.web, 'other timer')).status
      await route.abort('failed')
    })
    await page.goto(service.url + dayPage)
    await page.getByRole('button', { name: '开始计时', exact: true }).click()
    const dialog = page.getByRole('dialog')
    const action = dialog.getByRole('button', { name: competing ? '完成核实' : '关闭核实' })
    await action.waitFor()
    const feedback = await dialog.getByRole('alert').textContent()
    const before = (await session.data('GET', target)).items[0].execution.segments.length
    await action.click()
    await dialog.waitFor({ state: 'hidden' })
    if (!competing) await page.getByRole('button', { name: '开始计时', exact: true }).click()
    await page.getByRole('button', { name: '暂停计时', exact: true }).waitFor()
    const latest = await session.data('GET', target)
    expect(JSON.stringify({ otherStatus, feedback, before, requests, segments: latest.items[0].execution.segments.length,
      sameOwner: latest.runningTimer.ownerId === item.planItemId,
    }, null, 2) + '\n').toMatchSnapshot(competing ? 'day-commands-competing.json' : 'day-commands-before-commit.json')
  })
}

test('计时切换只写一个新时段，读取回顾时保持运行并可跨日结束', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const seeded = await seedPlan(session)
  const firstItem = seeded.items[0]
  const secondItem = await session.data('POST', target + '/plan-items', {
    basePlanVersion: seeded.formalPlan.planVersion, kind: 'LIFE', activityTagId: firstItem.activityTag.activityTagId,
    timeRange: { start: { local: date + 'T12:20' }, end: { local: date + 'T12:30' } },
  })
  const secondTimerPath = '/api/plan-items/' + secondItem.planItemId + '/timer'
  let releaseSwitch: (() => void) | undefined
  const hold = new Promise<void>(resolve => { releaseSwitch = resolve })
  const switches: (number | string)[][] = []
  let stoppedSegmentId: string | undefined
  await page.route(service.url + secondTimerPath, async route => {
    stoppedSegmentId = route.request().postDataJSON().stopRunningSegmentId
    await hold
    const response = await route.fetch()
    switches.push([response.status(), (await response.json()).data?.ownerType])
    await route.fulfill({ response })
  })
  const read = () => session.data('GET', target)
  const review = () => session.data('GET', target + '/review')
  const originalButton = page.locator('#plan-item-' + firstItem.planItemId).getByRole('button', { name: '开始计时', exact: true })
  const nextButton = page.locator('#plan-item-' + secondItem.planItemId).getByRole('button', { name: '开始计时', exact: true })
  await service.setClock('2026-11-20T19:54:00Z')
  await page.goto(service.url + dayPage)
  await originalButton.click()
  const firstStop = page.locator('#plan-item-' + firstItem.planItemId).getByRole('button', { name: '暂停计时', exact: true })
  await firstStop.waitFor()
  const before = await read()

  await service.setClock('2026-11-20T19:56:00Z')
  await nextButton.click()
  const modal = page.getByRole('dialog', { name: '暂停并开始', exact: true })
  const confirmSwitch = modal.getByRole('button', { name: '暂停并开始', exact: true })
  const prompts = await modal.getByText('暂停「', { exact: false }).textContent()
  const issued = page.waitForRequest(response => response.url().endsWith(secondTimerPath))
  await confirmSwitch.focus()
  await page.keyboard.press('Enter')
  await issued
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  releaseSwitch?.()
  await modal.waitFor({ state: 'hidden' })
  const switched = await read()
  await service.setClock('2026-11-20T19:57:00Z')
  await page.getByRole('link', { name: '查看复盘', exact: true }).click()
  const beforeReview = await review()
  const beforeStats = await session.data('GET', '/stats?period=DAY&anchor=' + date)
  await page.getByRole('region', { name: '运行中计时' }).waitFor()
  const authorizedReview = await session.data('GET', target + '/review', undefined, session.mcp)

  await service.setClock('2026-11-20T20:06:00Z')
  await page.getByRole('link', { name: '返回日计划', exact: true }).click()
  await page.getByRole('button', { name: '后一天', exact: true }).click()
  const runningReminder = page.getByRole('region', { name: '未结束计时', exact: true })
  await runningReminder.waitFor()
  const crossDay = await runningReminder.isVisible()
  await runningReminder.getByRole('link', { name: '查看原业务日期', exact: true }).click()
  await page.waitForURL(service.url + dayPage)
  const restored = await read()
  await page.getByRole('button', { name: '后一天', exact: true }).click()
  await runningReminder.getByRole('button', { name: '现在停止', exact: true }).click()
  await runningReminder.waitFor({ state: 'hidden' })
  const final = await review()
  const stats = await session.data('GET', '/stats?period=DAY&anchor=' + date)
  const nextStats = await session.data('GET', '/stats?period=DAY&anchor=2026-11-21')
  const versions = await session.data('GET', target + '/plan-versions')
  const executions = (value: typeof final) => value.items.map((row: { item: { execution: { segments: unknown[]; actualSeconds: number | null } } }) =>
    ({ count: row.item.execution.segments.length, seconds: row.item.execution.actualSeconds }))
  expect(JSON.stringify({
    switch: { prompts, requests: switches, bound: stoppedSegmentId === before.runningTimer.segmentId,
      runningSecond: switched.runningTimer.ownerId === secondItem.planItemId,
      segments: switched.items.map((item: { execution: { segments: unknown[] } }) => item.execution.segments.length) },
    review: { seconds: executions(beforeReview),
      running: beforeReview.runningTimer.segmentId === switched.runningTimer.segmentId,
      mcpRead: authorizedReview.runningTimer.segmentId === switched.runningTimer.segmentId },
    crossDay: { reminder: crossDay, originalSegment: restored.runningTimer.segmentId === switched.runningTimer.segmentId,
      stoppedOn: new URL(page.url()).pathname, focus: await focus(page),
      ended: final.runningTimer == null, seconds: executions(final),
      plannedActual: [beforeStats.measures.plannedActualSeconds, stats.measures.plannedActualSeconds, nextStats.measures.plannedActualSeconds],
      versions: versions.items.map((row: { versionNo: number; origin: string }) => [row.versionNo, row.origin]) },
  }, null, 2) + '\n').toMatchSnapshot('day-switch-cross-day-review.json')
})

test('已提交结果的真实 HTTP 读取校验原键、请求用途和 Web 渠道', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  await seedPlan(session)

  async function send(path: string, body: object, key: string, headers: Record<string, string> = session.web) {
    const response = await page.request.post(service.url + '/api' + path, {
      data: body, headers: { ...headers, 'Idempotency-Key': key },
    })
    const json = await response.json()
    return { status: response.status(), type: response.headers()['content-type'], json }
  }
  const outcome = (response: Awaited<ReturnType<typeof send>>) => [
    response.status, response.type, response.json.code,
  ]
  await service.setClock('2026-11-20T04:00:00Z')
  const planned = (await session.data('GET', target)).items[0]
  const start = '/plan-items/' + planned.planItemId + '/timer'
  const startBody = { baseVersion: planned.execution.version }
  const startKey = 'start-receipt-test'
  const blockedStart = await send(start, startBody, startKey, session.mcp)
  const started = await send(start, startBody, startKey)
  const startResult = await send(start + '/result', startBody, startKey)
  const wrongStart = await send(start + '/result', { ...startBody, resumeExecution: true }, startKey)
  const blockedStartResult = await send(start + '/result', startBody, startKey, session.mcp)

  await service.setClock('2026-11-20T04:10:00Z')
  const segment = started.json.data
  const stop = '/execution-segments/' + segment.segmentId + '/stop'
  const stopBody = { baseVersion: segment.version }
  const stopKey = 'stop-receipt-test'
  const blockedStop = await send(stop, stopBody, stopKey, session.mcp)
  const stopped = await send(stop, stopBody, stopKey)
  const stopResult = await send(stop + '/result', stopBody, stopKey)
  const wrongStop = await send(stop + '/result', stopBody, startKey)
  const blockedStopResult = await send(stop + '/result', stopBody, stopKey, session.mcp)
  const readFromMcp = await session.data('GET', target, undefined, session.mcp)

  expect(JSON.stringify({
    start: {
      applied: outcome(started), result: [outcome(startResult), startResult.json.data?.segmentId === segment.segmentId],
      wrongBody: outcome(wrongStart), forbiddenWrite: outcome(blockedStart), wrongChannel: outcome(blockedStartResult),
    },
    stop: {
      applied: outcome(stopped), result: [outcome(stopResult), stopResult.json.data?.segmentId === segment.segmentId],
      wrongOperation: outcome(wrongStop), forbiddenWrite: outcome(blockedStop), wrongChannel: outcome(blockedStopResult),
      visibleFact: readFromMcp.items[0].execution.actualSeconds,
    },
  }, null, 2) + '\n').toMatchSnapshot('day-command-http-boundaries.json')
})

test('执行永久删除证据按业务日和对象读取，作废与未命中保持独立', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const { data } = session
  await seedPlan(session)
  await service.setClock('2026-11-20T04:00:00Z')
  const item = (await data('GET', target)).items[0]
  const segment = await data('POST', '/plan-items/' + item.planItemId + '/timer', { baseVersion: item.execution.version })
  await service.setClock('2026-11-20T04:10:00Z')
  const path = '/execution-segments/' + segment.segmentId
  const ended = await data('POST', path + '/stop', { baseVersion: segment.version })
  await data('POST', path + '/void', { baseVersion: ended.version })
  const args = { targetType: 'EXECUTION_SEGMENT', targetId: segment.segmentId }
  const query = '?' + new URLSearchParams(args)
  const before = await data('GET', target + '/execution-deletions' + query, undefined, session.web, '')
  const voided = (await data('GET', target)).items[0].execution.segments[0].voided
  const version = (await data('GET', target)).items[0].execution.segments[0].version
  await data('DELETE', path + '?baseVersion=' + version)
  const web = await data('GET', target + '/execution-deletions' + query, undefined, session.web, '')
  await withGoalMcpClient(service.home, async client => {
    const read = async (businessDate: string) => {
      const result = await client.callTool({
        name: 'get_execution_deletion', arguments: { operationAffectedBusinessDate: businessDate, ...args },
      })
      const content = result.content[0]
      if (result.isError || content?.type !== 'text') throw new Error(JSON.stringify(result))
      return JSON.parse(content.text)
    }
    const known = await read(date)
    const otherDate = await read('2026-11-19')
    const otherType = await data('GET', target + '/execution-deletions?' + new URLSearchParams({
      ...args, targetType: 'QUICK_FEEDBACK',
    }))
    const review = await data('GET', target + '/review')
    expect(JSON.stringify({
      before, voided, afterSegments: review.actualSegments.length,
      evidence: { ...web, targetId: web.targetId === segment.segmentId, operationId: /^\d+$/.test(web.operationId) },
      sameFact: JSON.stringify(web) === JSON.stringify(known),
      otherDate, otherType,
    }, null, 2) + '\n').toMatchSnapshot('execution-deletion-business-evidence.json')
  })
})

test('跨日级联删除按同一次操作的受影响日期定位每个对象', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const { data } = session
  await preparePlan(session)
  const nextDate = '2026-11-21'
  const activityDate = '2026-11-20'
  await service.setClock('2026-11-20T04:00:00Z')
  const schedule: EffectiveScheduleVO = await data('GET', '/schedule/effective?from=' + activityDate + '&to=' + activityDate)
  const meal = schedule.days[0].slots.find(slot => slot.activityTag?.builtinCode === 'MEAL')
  if (!meal?.activityTag) throw new Error('缺少测试日期的作息用餐时段')
  const activity = await data('POST', '/days/' + activityDate + '/schedule-activities', {
    activityTagId: meal.activityTag.activityTagId, timeRange: meal.timeRange,
  })
  const activityPath = '/unplanned-activities/' + activity.unplannedActivityId
  const startAndStop = async (end: string) => {
    const segment = await data('POST', activityPath + '/timer', { baseVersion: activity.version })
    await service.setClock(end)
    return data('POST', '/execution-segments/' + segment.segmentId + '/stop', { baseVersion: segment.version })
  }
  const first = await startAndStop('2026-11-20T04:05:00Z')
  await service.setClock('2026-11-21T04:00:00Z')
  const second = await startAndStop('2026-11-21T04:05:00Z')
  const voided = await data('POST', activityPath + '/void', { baseVersion: activity.version })
  const reviewDates = [activityDate, nextDate]
  const reviewSegments = (businessDate: string): Promise<ExecutionSegmentVO[]> =>
    data('GET', '/days/' + businessDate + '/review').then(review => review.actualSegments)
  const before = await Promise.all(reviewDates.map(reviewSegments))
  const { previewBasis } = await data('POST', activityPath + '/deletion-preview', undefined, session.web, '')
  await data('DELETE', activityPath + '?' + new URLSearchParams({ baseVersion: String(voided.version), previewBasis }))

  await withGoalMcpClient(service.home, async client => {
    const read = async (operationAffectedBusinessDate: string, targetId: string, targetType = 'EXECUTION_SEGMENT') => {
      const result = await client.callTool({
        name: 'get_execution_deletion', arguments: { operationAffectedBusinessDate, targetType, targetId },
      })
      const content = result.content[0]
      if (result.isError || content?.type !== 'text') throw new Error(JSON.stringify(result))
      return JSON.parse(content.text)
    }
    const activityDeletion = await read(nextDate, activity.unplannedActivityId, 'UNPLANNED_ACTIVITY')
    const firstOnOwnDate = await read(activityDate, first.segmentId)
    const firstOnSecondDate = await read(nextDate, first.segmentId)
    const secondOnFirstDate = await read(activityDate, second.segmentId)
    const secondOnOwnDate = await read(nextDate, second.segmentId)
    const web = await data('GET', '/days/' + nextDate + '/execution-deletions?' + new URLSearchParams({
      targetType: 'EXECUTION_SEGMENT', targetId: first.segmentId,
    }), undefined, session.web, '')
    const after = await Promise.all(reviewDates.map(reviewSegments))
    const describeDeletion = (deletion: {
      targetType: string
      targetId: string
      operationAffectedBusinessDate: string
      operationId: string
      change: { channel: string }
    }, id: string) => ({
      type: deletion.targetType, exactTarget: deletion.targetId === id,
      operationAffectedBusinessDate: deletion.operationAffectedBusinessDate,
      sameOperation: deletion.operationId === activityDeletion.operationId,
      channel: deletion.change.channel,
    })
    expect(JSON.stringify({
      activityDate,
      actualSegmentDatesBeforeDeletion: [first.businessDate, second.businessDate],
      reviewHadEachActualSegment: [before[0].some(segment => segment.segmentId === first.segmentId),
        before[1].some(segment => segment.segmentId === second.segmentId)],
      reviewSegmentsAfterDeletion: after.map(segments => segments.length),
      activity: describeDeletion(activityDeletion, activity.unplannedActivityId),
      firstSegment: [firstOnOwnDate, firstOnSecondDate].map(deletion => describeDeletion(deletion, first.segmentId)),
      secondSegment: [secondOnFirstDate, secondOnOwnDate].map(deletion => describeDeletion(deletion, second.segmentId)),
      firstSegmentWebResult: describeDeletion(web, first.segmentId),
      outsideOperationDates: await read('2026-11-19', first.segmentId),
      unknownSegmentId: await read(nextDate, '1'),
    }, null, 2) + '\n').toMatchSnapshot('execution-cascade-deletion-business-evidence.json')
  })
})
