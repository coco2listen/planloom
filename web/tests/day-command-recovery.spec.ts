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

test('开始和停止已提交但浏览器丢回执时凭执行时段身份收敛', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  await seedPlan(session)
  await service.setClock('2026-11-20T04:00:00Z')
  const item = (await session.data('GET', target)).items[0]

  const results: Record<string, unknown> = {}
  async function loseReceipt(name: string, path: string, actionName: string, nextName: RegExp) {
    const writes: { status: number; key?: string; body: string | null }[] = []
    const reads: { status: number; key?: string; body: string | null; result: { segmentId?: string; ownerId?: string; businessDate?: string } }[] = []
    await page.route(service.url + path, async route => {
      const response = await route.fetch()
      writes.push({ status: response.status(), key: route.request().headers()['idempotency-key'], body: route.request().postData() })
      await route.abort('failed')
    })
    await page.route(service.url + path + '/result', async route => {
      const response = await route.fetch()
      reads.push({ status: response.status(), key: route.request().headers()['idempotency-key'], body: route.request().postData(), result: (await response.json()).data })
      await route.fulfill({ response })
    })
    await page.getByRole('button', { name: actionName, exact: true }).click()
    await page.getByRole('button', { name: nextName }).waitFor({ timeout: 5_000 })
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 5_000 })
    const day = await session.data('GET', target)
    const execution = day.items[0].execution
    const latest = execution.segments.at(-1)
    results[name] = {
      focus: await focus(page),
      route: new URL(page.url()).pathname,
      writes: writes.map(row => row.status),
      reads: reads.map(row => row.status),
      key: Boolean(writes[0]?.key) && writes[0]?.key === reads[0]?.key,
      body: writes[0]?.body === reads[0]?.body,
      segment: reads[0]?.result.segmentId === latest.segmentId,
      owner: reads[0]?.result.ownerId === item.planItemId,
      date: reads[0]?.result.businessDate,
      state: latest.state,
      running: day.runningTimer?.segmentId === latest.segmentId,
      count: execution.segments.length,
      actualSeconds: execution.actualSeconds,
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

for (const firstReadFails of [false, true]) {
  test(`计时回执丢失后${firstReadFails ? '重试' : '自动'}核实已永久删除的执行时段并解锁原日期`, async ({ page, service }) => {
    const session = await goalTestSession(page, service)
    const { data, request } = session
    await seedPlan(session)
    await service.setClock('2026-11-20T04:00:00Z')
    const item = (await data('GET', target)).items[0]
    const segment = await data('POST', '/plan-items/' + item.planItemId + '/timer', { baseVersion: item.execution.version })
    await service.setClock('2026-11-20T04:10:00Z')
    const segmentPath = '/execution-segments/' + segment.segmentId
    const stopPath = service.url + '/api' + segmentPath + '/stop'
    const writes: number[] = []
    const deletions: number[] = []
    const reads: unknown[] = []
    let original: { key: string | undefined; body: string | null } | undefined
    await page.route(stopPath, async route => {
      original = { key: route.request().headers()['idempotency-key'], body: route.request().postData() }
      const stopped = await route.fetch()
      writes.push(stopped.status())
      const { data: ended } = await stopped.json()
      const deleted = await request('DELETE', segmentPath + '?baseVersion=' + ended.version)
      deletions.push(deleted.status)
      await route.abort('failed')
    })
    await page.route(stopPath + '/result', async route => {
      const identity = { sameKey: !!original?.key && original.key === route.request().headers()['idempotency-key'],
        sameBody: original?.body === route.request().postData() }
      if (firstReadFails && !reads.length) {
        reads.push({ status: null, ...identity })
        await route.abort('failed')
        return
      }
      const receipt = await route.fetch()
      reads.push({ status: receipt.status(), code: (await receipt.json()).code, ...identity })
      await route.fulfill({ response: receipt })
    })

    await page.goto(service.url + dayPage)
    await page.getByRole('button', { name: '暂停计时', exact: true }).press('Enter')
    if (firstReadFails) await page.getByRole('button', { name: '读取最新结果' }).press('Enter')
    const message = page.getByText(/^(原执行时段已永久删除。|读取失败：找不到执行时段)$/)
    await message.waitFor()
    const notice = await message.textContent()
    const announcement = await message.getAttribute('role')
    const dialog = page.getByRole('dialog')
    const dialogVisible = await dialog.isVisible()
    if (dialogVisible) await dialog.getByRole('button', { name: '取消', exact: true }).click()
    const plan = await data('GET', target)
    const start = page.getByRole('button', { name: '开始计时', exact: true })
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())))
    expect(JSON.stringify({ writes, deletions, reads, message: notice, announcement, dialog: dialogVisible,
      recovery: await page.getByRole('button', { name: '核实上次操作' }).isVisible(),
      canStart: await start.isVisible() && await start.isEnabled(),
      focus: await focus(page),
      route: new URL(page.url()).pathname,
      plan: { version: plan.formalPlan.versionNo, running: !!plan.runningTimer, segments: plan.items[0].execution.segments.length },
    }, null, 2) + '\n').toMatchSnapshot(firstReadFails ? 'day-timer-deleted-receipt-retry.json' : 'day-timer-deleted-receipt.json')
  })
}

for (const originalCommitted of [true, false]) {
  test(`计时重放返回 410 时按原键区分${originalCommitted ? '已提交后删除' : '独立删除'}`, async ({ page, service }) => {
    const session = await goalTestSession(page, service)
    const { data, request, web } = session
    await seedPlan(session)
    await service.setClock('2026-11-20T04:00:00Z')
    const item = (await data('GET', target)).items[0]
    const segment = await data('POST', '/plan-items/' + item.planItemId + '/timer', { baseVersion: item.execution.version })
    await service.setClock('2026-11-20T04:10:00Z')
    const segmentPath = '/execution-segments/' + segment.segmentId
    const stopPath = service.url + '/api' + segmentPath + '/stop'
    let original: Request | undefined
    const replayResults: unknown[] = []
    const reads: unknown[] = []
    const matchOriginal = (sent: Request) => ({
      sameKey: !!original && sent.headers()['idempotency-key'] === original.headers()['idempotency-key'],
      sameBody: !!original && sent.postData() === original.postData(),
    })
    const replayed = Promise.withResolvers<void>()
    await page.route(stopPath, async route => {
      if (!original) {
        original = route.request()
        return route.abort('failed')
      }
      const response = await route.fetch()
      replayResults.push([response.status(), (await response.json()).code, matchOriginal(route.request())])
      await route.fulfill({ response })
      replayed.resolve()
    })
    await page.route(stopPath + '/result', async route => {
      if (originalCommitted && reads.length === 1) {
        reads.push([null, matchOriginal(route.request())])
        return route.abort('failed')
      }
      const response = await route.fetch()
      const body = await response.json()
      reads.push([response.status(), body.code, body.data == null, matchOriginal(route.request())])
      await route.fulfill({ response })
    })

    await page.goto(service.url + dayPage)
    await page.getByRole('button', { name: '暂停计时', exact: true }).press('Enter')
    const retry = page.getByRole('button', { name: '按原请求重试', exact: true })
    await page.getByRole('button', { name: '已读取，可手动重试' }).waitFor()
    const first = original as Request | undefined
    if (!first) throw new Error('未截获原计时请求')
    const key = originalCommitted ? first.headers()['idempotency-key'] : 'external-stop'
    const stopped = await data('POST', segmentPath + '/stop', first.postDataJSON(), web, key)
    const deletion = await request('DELETE', segmentPath + '?baseVersion=' + stopped.version)
    await retry.press('Enter')
    await replayed.promise
    let readFailure: unknown = null
    if (originalCommitted) {
      const failure = page.getByText(/^(读取失败：连接已中断，请检查本地服务。|找不到执行时段)$/)
      await failure.waitFor()
      if (reads.length === 2) {
        readFailure = { notice: await failure.textContent(), disabled: await retry.isDisabled() }
        await page.getByRole('button', { name: '读取最新结果' }).press('Enter')
      }
    }
    const message = page.getByText(/^(原执行时段已永久删除。|原计时请求未提交。找不到执行时段|找不到执行时段)$/)
    await message.waitFor()
    const notice = await message.textContent()
    const dialog = page.getByRole('dialog')
    const dialogVisible = await dialog.isVisible()
    const submit = dialog.getByRole('button', { name: '暂停计时', exact: true })
    const submitDisabled = dialogVisible ? await submit.isDisabled() : null
    if (dialogVisible) await dialog.getByRole('button', { name: '取消', exact: true }).press('Enter')
    const start = page.getByRole('button', { name: '开始计时', exact: true })
    const plan = await data('GET', target)
    expect(JSON.stringify({ deletion: deletion.status, replayResults, reads, readFailure, notice, dialogVisible, submitDisabled,
      recovery: await page.getByRole('button', { name: '核实上次操作' }).isVisible(),
      canStart: await start.isVisible() && await start.isEnabled(), running: !!plan.runningTimer,
      segments: plan.items[0].execution.segments.length,
    }, null, 2) + '\n').toMatchSnapshot(originalCommitted ? 'day-timer-replay-deleted-receipt.json' : 'day-timer-replay-deleted-target.json')
  })
}

type Fault = 'before-commit' | 'first-read'
type NetworkSample = { status: number | null; key?: string; body: string | null; attributed?: boolean }

async function observeFault(page: Page, url: string, fault: Fault) {
  const writes: NetworkSample[] = []
  const reads: NetworkSample[] = []
  const identify = (request: Request) => ({
    key: request.headers()['idempotency-key'], body: request.postData(),
  })
  await page.route(url, async route => {
    const identity = identify(route.request())
    if (writes.length === 0 && fault === 'before-commit') {
      writes.push({ ...identity, status: null })
      await route.abort('failed')
      return
    }
    const response = await route.fetch()
    writes.push({ ...identity, status: response.status() })
    if (writes.length === 1) await route.abort('failed')
    else await route.fulfill({ response })
  })
  await page.route(url + '/result', async route => {
    const identity = identify(route.request())
    if (reads.length === 0 && fault === 'first-read') {
      reads.push({ ...identity, status: null })
      await route.abort('failed')
      return
    }
    const response = await route.fetch()
    reads.push({ ...identity, status: response.status(), attributed: (await response.json()).data != null })
    await route.fulfill({ response })
  })
  return () => ({
    writes: writes.map(row => row.status),
    reads: reads.map(({ status, attributed }) => [status, attributed ?? null]),
    originalKey: Boolean(writes[0]?.key) && [...writes, ...reads].every(row => row.key === writes[0].key),
    originalBody: [...writes, ...reads].every(row => row.body === writes[0].body),
  })
}

for (const fault of ['before-commit', 'first-read'] as const) {
  const title = fault === 'before-commit' ? '提交前断线才允许重放同键同体' : '第一次读回失败时继续核实，成功后无需重放'
  test('开始和停止：' + title, async ({ page, service }) => {
    const session = await goalTestSession(page, service)
    await seedPlan(session)
    const results: Record<string, unknown> = {}

    async function recover(name: string, endpoint: string, button: string, next: () => Promise<unknown>) {
      const evidence = await observeFault(page, service.url + '/api' + endpoint, fault)
      await page.getByRole('button', { name: button, exact: true }).click()
      const uncertain = page.getByRole('dialog').getByText('结果待核实。请先读取最新数据。', { exact: true })
      const replay = page.getByRole('button', { name: '按原请求重试' })
      if (fault === 'before-commit') {
        await page.getByRole('button', { name: '已读取，可手动重试' }).waitFor()
      } else {
        await page.getByText('读取失败：连接已中断，请检查本地服务。', { exact: true }).waitFor()
      }
      const before = await session.data('GET', target)
      const waiting = {
        route: new URL(page.url()).pathname,
        uncertain: await uncertain.isVisible(),
        replayAllowed: await replay.isEnabled(),
        formal: Boolean(before.formalPlan),
        segments: before.items[0]?.execution.segments.length ?? 0,
        state: before.items[0]?.execution.segments.at(-1)?.state ?? null,
      }
      if (fault === 'before-commit') await replay.click()
      else await page.getByRole('button', { name: '读取最新结果', exact: true }).click()
      await next()
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      const after = await session.data('GET', target)
      results[name] = {
        waiting,
        after: {
          route: new URL(page.url()).pathname,
          focus: await focus(page),
          formal: Boolean(after.formalPlan),
          segments: after.items[0]?.execution.segments.length ?? 0,
          state: after.items[0]?.execution.segments.at(-1)?.state ?? null,
          seconds: after.items[0]?.execution.actualSeconds ?? null,
        },
        ...evidence(),
      }
      return after
    }

    await service.setClock('2026-11-20T04:00:00Z')
    await page.goto(service.url + dayPage)
    const plan = await session.data('GET', target)
    const started = await recover('开始', '/plan-items/' + plan.items[0].planItemId + '/timer', '开始计时',
      () => page.getByRole('button', { name: '暂停计时', exact: true }).waitFor())
    await service.setClock('2026-11-20T04:10:00Z')
    await recover('停止', '/execution-segments/' + started.runningTimer.segmentId + '/stop', '暂停计时',
      () => page.getByRole('button', { name: /^(开始|继续)计时$/ }).waitFor())
    const versions = await session.data('GET', target + '/plan-versions')
    results['版本历史'] = versions.items.map((row: { versionNo: number; origin: string }) => [row.versionNo, row.origin])
    expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('day-commands-' + fault + '.json')
  })
}

test('另端开始和停止的相同事实不能冒充浏览器原请求', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  await seedPlan(session)
  const results: Record<string, unknown> = {}

  async function competitor(name: string, endpoint: string, button: string, inspect: () => Promise<unknown>) {
    let originalKey: string | undefined
    let originalBody: string | null = null
    let competingStatus: number | undefined
    let read: { status: number; attributed: boolean; sameKey: boolean; sameBody: boolean } | undefined
    await page.route(service.url + '/api' + endpoint, async route => {
      originalKey = route.request().headers()['idempotency-key']
      originalBody = route.request().postData()
      if (!originalBody) throw new Error('写请求缺少请求体')
      const other = await session.request('POST', endpoint, JSON.parse(originalBody), session.web, 'competing-' + endpoint)
      competingStatus = other.status
      await route.abort('failed')
    })
    await page.route(service.url + '/api' + endpoint + '/result', async route => {
      const response = await route.fetch()
      read = {
        status: response.status(),
        attributed: (await response.json()).data != null,
        sameKey: Boolean(originalKey) && route.request().headers()['idempotency-key'] === originalKey,
        sameBody: route.request().postData() === originalBody,
      }
      await route.fulfill({ response })
    })
    await page.getByRole('button', { name: button, exact: true }).first().click()
    await page.getByRole('button', { name: '已读取，可手动重试', exact: true }).waitFor()
    results[name] = {
      route: new URL(page.url()).pathname, competingStatus, read, facts: await inspect(),
      pending: await page.getByText('结果待核实。请先读取最新数据。', { exact: true }).isVisible(),
    }
    await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click()
  }

  await service.setClock('2026-11-20T04:00:00Z')
  await page.goto(service.url + dayPage)
  const itemId = (await session.data('GET', target)).items[0].planItemId
  await competitor('开始', '/plan-items/' + itemId + '/timer', '开始计时', async () => {
    const day = await session.data('GET', target)
    return { sameOwner: day.runningTimer.ownerId === itemId, count: day.items[0].execution.segments.length }
  })

  await service.setClock('2026-11-20T04:10:00Z')
  await page.reload()
  const segment = (await session.data('GET', target)).runningTimer
  await competitor('停止', '/execution-segments/' + segment.segmentId + '/stop', '暂停计时', async () => {
    const day = await session.data('GET', target)
    return { sameSegment: day.items[0].execution.segments[0].segmentId === segment.segmentId, seconds: day.items[0].execution.actualSeconds }
  })

  expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('day-commands-competing.json')
})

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
