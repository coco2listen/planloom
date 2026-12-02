import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, type Page, type Request } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

const date = '2026-11-20'
const target = '/days/' + date
const draftPage = '/day/' + date + '/draft'
const dayPage = '/day/' + date

async function seedDraft(session: Awaited<ReturnType<typeof goalTestSession>>) {
  const { data, mcp } = session
  const meal = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'MEAL')
  if (!meal) throw new Error('隔离夹具缺少用餐标签')
  await data('PATCH', '/activity-tags/' + meal.activityTagId, { baseVersion: meal.version, includeInPlan: true })
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '12:00', endTime: '13:00', activityTagId: meal.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  })
  return data('PUT', target + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: '按有效作息安排用餐。', unscheduledTasks: [],
    items: [{ kind: 'LIFE', activityTagId: meal.activityTagId, aiReason: '沿用用餐时段。',
      timeRange: { start: { local: date + 'T12:00' }, end: { local: date + 'T12:10' } } }],
  }, mcp)
}

function focus(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement
    return { tag: element?.tagName, text: element?.getAttribute('aria-label') ?? element?.textContent?.trim().slice(0, 40) }
  })
}

test('发布已生效但浏览器丢回执时凭原请求的读回直接到正式计划', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const draft = await seedDraft(session)
  const path = '/api/drafts/' + draft.draftId + '/publish'
  const writes: { status: number; key?: string; body: string | null }[] = []
  const reads: { status: number; key?: string; body: string | null }[] = []
  let releaseRead: (() => void) | undefined
  const heldRead = new Promise<void>(resolve => { releaseRead = resolve })
  await page.route(service.url + path, async route => {
    const response = await route.fetch()
    writes.push({ status: response.status(), key: route.request().headers()['idempotency-key'], body: route.request().postData() })
    await route.abort('failed')
  })
  await page.route(service.url + path + '/result', async route => {
    await heldRead
    const response = await route.fetch()
    reads.push({ status: response.status(), key: route.request().headers()['idempotency-key'], body: route.request().postData() })
    await route.fulfill({ response })
  })

  await page.goto(service.url + draftPage)
  await page.getByRole('button', { name: '发布草稿', exact: true }).click()
  const initialFocus = await focus(page)
  const resultRequested = page.waitForRequest(service.url + path + '/result')
  const dialog = page.getByRole('dialog')
  const busy = dialog.getByRole('button', { name: '提交中…', exact: true })
  let recovering
  try {
    await page.getByRole('button', { name: '确认发布', exact: true }).click()
    await resultRequested
    await busy.waitFor()
    recovering = {
      busy: await busy.isVisible(),
      alert: await dialog.getByRole('alert').isVisible(),
      manualRead: await dialog.getByRole('button', { name: '读取最新结果', exact: true }).isVisible(),
    }
  } finally {
    releaseRead?.()
  }
  await page.waitForURL(service.url + dayPage, { timeout: 5_000 })
  await page.getByRole('heading', { level: 1 }).waitFor()

  const plan = await session.data('GET', target)
  const versions = await session.data('GET', target + '/plan-versions')
  const report = {
    initialFocus,
    recovering,
    route: new URL(page.url()).pathname,
    focus: await focus(page),
    writes: writes.map(write => write.status),
    reads: reads.map(read => read.status),
    sameKey: Boolean(writes[0]?.key) && writes[0]?.key === reads[0]?.key,
    sameBody: writes[0]?.body === reads[0]?.body,
    formalVersion: plan.formalPlan?.versionNo,
    items: plan.items.length,
    history: versions.items.map((row: { versionNo: number; origin: string }) => [row.versionNo, row.origin]),
  }
  expect(JSON.stringify(report, null, 2) + '\n').toMatchSnapshot('day-publish-recovered.json')
})

test('开始和停止已提交但浏览器丢回执时凭执行时段身份收敛', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const draft = await seedDraft(session)
  await session.data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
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
  const segment = await loseReceipt('开始', '/api/plan-items/' + item.planItemId + '/timer', '开始计时', /^现在停止$/)
  const timing = page.getByText(/^计时中 · .* 开始$/)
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
  await page.clock.pauseAt(new Date('2026-11-20T04:05:01Z'))
  await page.clock.runFor(1000)
  const halfProgress = await ringOutput()
  await page.clock.fastForward('06:00')
  await page.clock.runFor(1000)
  results['进度环'] = [halfProgress, await ringOutput()]
  await page.clock.resume()
  await service.setClock('2026-11-20T04:10:00Z')
  await loseReceipt('停止', '/api/execution-segments/' + segment + '/stop', '现在停止', /^(开始|继续)计时$/)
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
    const draft = await seedDraft(session)
    await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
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
    await page.getByRole('button', { name: '现在停止', exact: true }).press('Enter')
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
    const draft = await seedDraft(session)
    await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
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
    await page.getByRole('button', { name: '现在停止', exact: true }).press('Enter')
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
    const submit = dialog.getByRole('button', { name: '现在停止', exact: true })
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
  test('发布、开始和停止：' + title, async ({ page, service }) => {
    const session = await goalTestSession(page, service)
    const draft = await seedDraft(session)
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

    await page.goto(service.url + draftPage)
    await page.getByRole('button', { name: '发布草稿', exact: true }).click()
    const published = await recover('发布', '/drafts/' + draft.draftId + '/publish', '确认发布',
      () => page.waitForURL(service.url + dayPage))
    await service.setClock('2026-11-20T04:00:00Z')
    await page.reload()
    const started = await recover('开始', '/plan-items/' + published.items[0].planItemId + '/timer', '开始计时',
      () => page.getByRole('button', { name: '现在停止', exact: true }).waitFor())
    await service.setClock('2026-11-20T04:10:00Z')
    await recover('停止', '/execution-segments/' + started.runningTimer.segmentId + '/stop', '现在停止',
      () => page.getByRole('button', { name: /^(开始|继续)计时$/ }).waitFor())
    const versions = await session.data('GET', target + '/plan-versions')
    results['版本历史'] = versions.items.map((row: { versionNo: number; origin: string }) => [row.versionNo, row.origin])
    expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('day-commands-' + fault + '.json')
  })
}

test('发布中主动返回仍留在当前日期，重进原草稿可继续核实', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const draft = await seedDraft(session)
  const path = '/api/drafts/' + draft.draftId + '/publish'
  let releaseWrite: (() => void) | undefined
  const writeHeld = new Promise<void>(resolve => { releaseWrite = resolve })
  let committed: ((status: number) => void) | undefined
  const writeCommitted = new Promise<number>(resolve => { committed = resolve })
  const requests: (string | undefined)[] = []
  const reads: (number | null)[] = []
  await page.route(service.url + path, async route => {
    requests.push(route.request().headers()['idempotency-key'])
    const response = await route.fetch()
    committed?.(response.status())
    await writeHeld
    await route.abort('failed')
  })
  await page.route(service.url + path + '/result', async route => {
    requests.push(route.request().headers()['idempotency-key'])
    if (reads.length === 0) {
      reads.push(null)
      await route.abort('failed')
      return
    }
    const response = await route.fetch()
    reads.push(response.status())
    await route.fulfill({ response })
  })
  const prior = '/day/2026-11-19'
  await page.goto(service.url + '/schedule')
  await page.getByRole('region', { name: '作息周矩阵', exact: true }).waitFor()
  await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '日计划', exact: true }).click()
  await page.waitForURL(service.url + prior)
  await page.getByRole('button', { name: '后一天', exact: true }).click()
  await page.getByRole('link', { name: '审阅草稿', exact: true }).click()
  await page.getByRole('button', { name: '发布草稿', exact: true }).click()
  await page.getByRole('button', { name: '确认发布', exact: true }).click()
  const published = await writeCommitted
  await page.evaluate(() => history.go(-2))
  await page.waitForURL(service.url + prior)
  const firstRead = page.waitForEvent('requestfailed', { predicate: request => request.url().endsWith(path + '/result'), timeout: 5_000 })
  releaseWrite?.()
  await firstRead
  const retainedRoute = new URL(page.url()).pathname

  await page.getByRole('button', { name: '后一天', exact: true }).click()
  await page.getByRole('link', { name: '草稿历史', exact: true }).click()
  await page.getByRole('button', { name: '核实上次操作', exact: true }).click({ timeout: 5_000 })
  await page.waitForURL(service.url + dayPage)
  const versions = await session.data('GET', target + '/plan-versions')
  expect(JSON.stringify({
    retainedRoute,
    returnedRoute: new URL(page.url()).pathname,
    focus: await focus(page),
    published,
    reads,
    originalKey: Boolean(requests[0]) && requests.every(key => key === requests[0]),
    versions: versions.items.length,
  }, null, 2) + '\n').toMatchSnapshot('day-publish-return-to-recovery.json')
})

test('另端发布、开始和停止的相同事实与更高版本不能冒充浏览器原请求', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const draft = await seedDraft(session)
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
      if (name === '发布' && other.status === 201) {
        const item = (await session.data('GET', target)).items[0]
        await session.data('POST', target + '/plan-items', {
          basePlanVersion: other.body.data.planVersion,
          kind: 'LIFE', activityTagId: item.activityTag.activityTagId,
          timeRange: { start: { local: date + 'T12:20' }, end: { local: date + 'T12:30' } },
        })
      }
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

  await page.goto(service.url + draftPage)
  await page.getByRole('button', { name: '发布草稿', exact: true }).click()
  await competitor('发布', '/drafts/' + draft.draftId + '/publish', '确认发布', async () => {
    const versions = await session.data('GET', target + '/plan-versions')
    return versions.items.map((row: { versionNo: number; origin: string }) => [row.versionNo, row.origin])
  })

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
  await competitor('停止', '/execution-segments/' + segment.segmentId + '/stop', '现在停止', async () => {
    const day = await session.data('GET', target)
    return { sameSegment: day.items[0].execution.segments[0].segmentId === segment.segmentId, seconds: day.items[0].execution.actualSeconds }
  })

  expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('day-commands-competing.json')
})

test('已归因的原发布请求接续到后来合法编辑的正式计划', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const draft = await seedDraft(session)
  const path = '/api/drafts/' + draft.draftId + '/publish'
  let originalKey: string | undefined
  let originalBody: string | null = null
  const responses: unknown[] = []
  await page.route(service.url + path, async route => {
    originalKey = route.request().headers()['idempotency-key']
    originalBody = route.request().postData()
    const applied = await route.fetch()
    const appliedBody = (await applied.json()).data
    responses.push(['发布写入', applied.status(), appliedBody?.versionNo])
    const item = (await session.data('GET', target)).items[0]
    const updated = await session.request('POST', target + '/plan-items', {
      basePlanVersion: appliedBody.planVersion, kind: 'LIFE', activityTagId: item.activityTag.activityTagId,
      timeRange: { start: { local: date + 'T12:20' }, end: { local: date + 'T12:30' } },
    })
    responses.push(['另端编辑', updated.status])
    await route.abort('failed')
  })
  await page.route(service.url + path + '/result', async route => {
    const result = await route.fetch()
    responses.push(['发布核实', result.status(), (await result.json()).data?.versionNo,
      Boolean(originalKey) && route.request().headers()['idempotency-key'] === originalKey,
      route.request().postData() === originalBody])
    await route.fulfill({ response: result })
  })
  await page.goto(service.url + draftPage)
  await page.getByRole('button', { name: '发布草稿', exact: true }).click()
  await page.getByRole('button', { name: '确认发布', exact: true }).click()
  await page.waitForURL(service.url + dayPage)
  await page.getByRole('button', { name: '版本历史', exact: true }).waitFor()
  const versions = await session.data('GET', target + '/plan-versions')
  expect(JSON.stringify({
    responses, focus: await focus(page),
    history: versions.items.map((row: { versionNo: number; origin: string }) => [row.versionNo, row.origin]),
  }, null, 2) + '\n').toMatchSnapshot('day-publish-later-version.json')
})

test('计时切换只写一个新时段，复盘确认保持运行并可跨日结束', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const draft = await seedDraft(session)
  const plan = await session.data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  const firstItem = (await session.data('GET', target)).items[0]
  const secondItem = await session.data('POST', target + '/plan-items', {
    basePlanVersion: plan.planVersion, kind: 'LIFE', activityTagId: firstItem.activityTag.activityTagId,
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
  const firstStop = page.locator('#plan-item-' + firstItem.planItemId).getByRole('button', { name: '现在停止', exact: true })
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
  await page.getByRole('link', { name: '开始复盘', exact: true }).click()
  const beforeReview = await review()
  const beforeStats = await session.data('GET', '/stats?period=DAY&anchor=' + date)
  await page.getByRole('button', { name: '确认今日复盘', exact: true }).click()
  await page.getByRole('button', { name: '确认复盘', exact: true }).click()
  await page.getByText('复盘 · 已确认', { exact: true }).waitFor()
  const afterReview = await review()
  const secondConfirm = await session.request('POST', target + '/review/confirmation')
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
    review: { confirmedAt: afterReview.confirmation.firstConfirmedAt, first: secondConfirm.body.dayReviewConfirmedAt,
      repeated: [secondConfirm.status, secondConfirm.body.code], unchanged: JSON.stringify(executions(beforeReview)) === JSON.stringify(executions(afterReview)),
      running: beforeReview.runningTimer.segmentId === afterReview.runningTimer.segmentId,
      mcpRead: authorizedReview.confirmation.firstConfirmedAt },
    crossDay: { reminder: crossDay, originalSegment: restored.runningTimer.segmentId === switched.runningTimer.segmentId,
      stoppedOn: new URL(page.url()).pathname, focus: await focus(page),
      ended: final.runningTimer == null, seconds: executions(final), firstConfirmedAt: final.confirmation.firstConfirmedAt,
      plannedActual: [beforeStats.measures.plannedActualSeconds, stats.measures.plannedActualSeconds, nextStats.measures.plannedActualSeconds],
      versions: versions.items.map((row: { versionNo: number; origin: string }) => [row.versionNo, row.origin]) },
  }, null, 2) + '\n').toMatchSnapshot('day-switch-cross-day-review.json')
})

test('已提交结果的真实 HTTP 读取校验原键、请求用途和 Web 渠道', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const draft = await seedDraft(session)
  const publish = '/drafts/' + draft.draftId + '/publish'
  const draftBody = { baseDraftVersion: draft.draftVersion }
  const publishKey = 'publish-receipt-test'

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
  const exactBefore = await send(publish + '/result', draftBody, publishKey)
  const blockedPublish = await send(publish, draftBody, publishKey, session.mcp)
  const applied = await send(publish, draftBody, publishKey)
  const exact = await send(publish + '/result', draftBody, publishKey)
  const wrongBody = await send(publish + '/result', { baseDraftVersion: draft.draftVersion + 1 }, publishKey)
  const wrongScope = await send('/drafts/' + (BigInt(draft.draftId) + 1n) + '/publish/result', draftBody, publishKey)
  const withoutCsrf = await send(publish + '/result', draftBody, publishKey, { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' })
  const blockedResult = await send(publish + '/result', draftBody, publishKey, session.mcp)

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
    publish: {
      before: [outcome(exactBefore), exactBefore.json.data], forbiddenWrite: outcome(blockedPublish),
      applied: [outcome(applied), applied.json.data?.versionNo], result: [outcome(exact), exact.json.data?.versionNo],
      wrongBody: outcome(wrongBody), wrongScope: outcome(wrongScope), wrongChannel: outcome(blockedResult),
      withoutCsrf: outcome(withoutCsrf),
    },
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

test('拒绝草稿在原规划空间换进程后按原理由核实并返回业务日', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const draft = await seedDraft(session)
  const path = '/api/drafts/' + draft.draftId + '/reject'
  const before = await service.health()
  const space = await service.readWorkspace()
  const observations: { status: number | null; key?: string; body: string | null }[] = []
  let releaseRead: (() => void) | undefined
  const readHeld = new Promise<void>(resolve => { releaseRead = resolve })
  const recoveryReadFailed = Promise.withResolvers<void>()
  await page.route(service.url + path, async route => {
    const response = await route.fetch()
    observations.push({ status: response.status(), key: route.request().headers()['idempotency-key'], body: route.request().postData() })
    await route.abort('failed')
  })
  await page.route(service.url + path + '/result', async route => {
    const request = route.request()
    if (observations.length === 1) {
      observations.push({ status: null, key: request.headers()['idempotency-key'], body: request.postData() })
      await readHeld
      await route.abort('failed')
    } else if (observations.length === 2) {
      observations.push({ status: null, key: request.headers()['idempotency-key'], body: request.postData() })
      await route.abort('failed')
      recoveryReadFailed.resolve()
    } else {
      const response = await route.fetch()
      observations.push({ status: response.status(), key: request.headers()['idempotency-key'], body: request.postData() })
      await route.fulfill({ response })
    }
  })
  await page.goto(service.url + draftPage)
  await page.getByRole('button', { name: '拒绝草稿', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '拒绝这份草稿？', exact: true })
  await dialog.getByLabel('拒绝理由（选填）').fill('需重新安排用餐')
  const readIssued = page.waitForRequest(request => request.url().endsWith(path + '/result'))
  await dialog.getByRole('button', { name: '拒绝草稿', exact: true }).click()
  await readIssued
  await service.stopProcess()
  await page.locator('.connection').filter({ hasText: '服务不可用' }).waitFor({ timeout: 24000 })
  releaseRead?.()
  await service.restartInitialized()
  await recoveryReadFailed.promise
  const failed = await dialog.getByText(/^读取失败：/).textContent()
  await dialog.getByRole('button', { name: '读取最新结果', exact: true }).click()
  await page.waitForURL(service.url + dayPage)
  await page.getByRole('heading', { level: 1 }).waitFor()
  const active = await session.data('GET', target)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const history = await session.data('GET', target + '/draft-revisions', undefined, mcp)
  const after = await service.health()
  const afterSpace = await service.readWorkspace()
  expect(JSON.stringify({
    route: new URL(page.url()).pathname, focus: await focus(page),
    newProcess: before.pid !== after.pid, sameWorkspace: space.database.path === afterSpace.database.path,
    responses: observations.map(row => row.status), failureCanBeRetried: Boolean(failed),
    sameKey: Boolean(observations[0]?.key) && observations.every(row => row.key === observations[0].key),
    sameBody: observations.every(row => row.body === observations[0].body),
    formal: Boolean(active.formalPlan),
    draft: history.items.map((record: { draft: { status: string; rejectedReason: string } }) =>
      [record.draft.status, record.draft.rejectedReason]),
  }, null, 2) + '\n').toMatchSnapshot('day-reject-recovery-restart.json')
})

test('离开草稿后收到明确发布成功时不改动活动路由', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const draft = await seedDraft(session)
  const path = '/api/drafts/' + draft.draftId + '/publish'
  const prior = '/day/2026-11-19'
  let releaseWrite: (() => void) | undefined
  const paused = new Promise<void>(resolve => { releaseWrite = resolve })
  let writeCommitted: (() => void) | undefined
  const submitted = new Promise<void>(resolve => { writeCommitted = resolve })
  let writes = 0
  await page.route(service.url + path, async route => {
    writes += 1
    const response = await route.fetch()
    writeCommitted?.()
    await paused
    await route.fulfill({ response })
  })
  await page.goto(service.url + prior)
  await page.getByRole('button', { name: '后一天', exact: true }).click()
  await page.getByRole('link', { name: '审阅草稿', exact: true }).click()
  await page.getByRole('button', { name: '发布草稿', exact: true }).click()
  await page.getByRole('button', { name: '确认发布', exact: true }).click()
  await submitted
  await page.evaluate(() => history.go(-2))
  await page.waitForURL(service.url + prior)
  const received = page.waitForResponse(response => response.url().endsWith(path))
  releaseWrite?.()
  const result = await received
  const published = (await result.json()).data
  const versions = await session.data('GET', target + '/plan-versions')
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const retainedRoute = new URL(page.url()).pathname
  await page.getByRole('button', { name: '前一天', exact: true }).click()
  await page.waitForURL(service.url + '/day/2026-11-18')
  expect(JSON.stringify({
    retainedRoute, nextUserRoute: new URL(page.url()).pathname,
    writes, status: result.status(), publishedDate: published.businessDate, versions: versions.items.length,
  }, null, 2) + '\n').toMatchSnapshot('day-publish-keeps-active-route.json')
})

test('新规划空间同日期可以独立发布，回到原空间才接续原请求', async ({ page, service }) => {
  const originalSession = await goalTestSession(page, service)
  const originalDraft = await seedDraft(originalSession)
  const originalSpace = await service.readWorkspace()
  const originalEndpoint = '/api/drafts/' + originalDraft.draftId + '/publish'
  const originalEvidence = await observeFault(page, service.url + originalEndpoint, 'before-commit')
  const recovery = page.getByRole('button', { name: '核实上次操作', exact: true })
  const publish = page.getByRole('button', { name: '发布草稿', exact: true })
  const confirm = page.getByRole('button', { name: '确认发布', exact: true })

  await page.goto(service.url + draftPage)
  await publish.click()
  await confirm.click()
  await page.getByRole('button', { name: '已读取，可手动重试', exact: true }).waitFor()
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click()
  await recovery.waitFor()

  await originalSession.data('POST', '/settings/planning-space/relocation', {
    mode: 'NEW', directory: join(service.userHome, 'independent-workspace'), deleteOldDirectory: false,
  })
  await service.restartInitialized()
  await page.getByText('此业务日期没有待审核草稿。', { exact: true }).waitFor({ timeout: 25_000 })
  const setupTab = await page.context().newPage()
  const secondSession = await goalTestSession(setupTab, service)
  const secondDraft = await seedDraft(secondSession)
  await page.getByRole('link', { name: '日计划', exact: true }).click()
  await page.getByRole('button', { name: '后一天', exact: true }).click()
  await page.getByRole('link', { name: '审阅草稿', exact: true }).click()
  await publish.and(page.locator(':enabled')).waitFor({ timeout: 5_000 })
  const secondSpace = await service.readWorkspace()
  const separate = {
    differentWorkspace: secondSpace.database.path !== originalSpace.database.path,
    differentDraft: secondDraft.draftId !== originalDraft.draftId,
    oldNotice: await recovery.isVisible(),
    canPublish: await publish.isEnabled(),
  }
  await publish.click({ timeout: 5_000 })
  await confirm.click()
  await page.waitForURL(service.url + dayPage)
  const independent = (await secondSession.data('GET', target)).formalPlan?.versionNo
  await setupTab.close()

  // 仅在隔离夹具中重新打开保留的原 SQLite。
  await service.stopProcess()
  const configPath = join(service.home, 'config.json')
  const config = JSON.parse(await readFile(configPath, 'utf8'))
  await writeFile(configPath, JSON.stringify({ ...config, workspace: originalSpace.directory }))
  await service.restartInitialized()
  await page.getByRole('link', { name: '审阅草稿', exact: true }).click()
  await recovery.click()
  await page.getByRole('button', { name: '已读取，可手动重试', exact: true }).waitFor()
  await page.getByRole('button', { name: '按原请求重试', exact: true }).click()
  await page.waitForURL(service.url + dayPage)
  const original = await originalSession.data('GET', target)
  expect(JSON.stringify({
    separate, independent,
    original: { sameWorkspace: (await service.readWorkspace()).database.path === originalSpace.database.path,
      version: original.formalPlan?.versionNo, focus: await focus(page), ...originalEvidence() },
  }, null, 2) + '\n').toMatchSnapshot('day-commands-space-switch.json')
})
