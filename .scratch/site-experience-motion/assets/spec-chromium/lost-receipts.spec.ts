import { expect } from '@playwright/test'
import { test } from '../../../../web/tests/isolated-server'
import { goalTestSession } from '../../../../web/tests/goal-detail-fixture'

test('观察发布、开始和停止计时在服务端已提交但浏览器未收到响应后的状态', async ({ page, service }) => {
  const { data, mcp } = await goalTestSession(page, service)
  const meal = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'MEAL')
  if (!meal) throw new Error('隔离夹具缺少用餐标签')
  await data('PATCH', '/activity-tags/' + meal.activityTagId, { baseVersion: meal.version, includeInPlan: true })
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '12:00', endTime: '13:00', activityTagId: meal.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  })
  const date = '2026-11-20'
  const target = '/days/' + date
  await data('PUT', target + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: '按有效作息安排用餐。', unscheduledTasks: [],
    items: [{ kind: 'LIFE', activityTagId: meal.activityTagId, aiReason: '沿用用餐时段。',
      timeRange: { start: { local: date + 'T12:00' }, end: { local: date + 'T12:10' } } }],
  }, mcp)
  const route = () => new URL(page.url()).pathname
  const focus = () => page.evaluate(() => {
    const node = document.activeElement
    return { tag: node?.tagName, label: node?.getAttribute('aria-label') ?? node?.textContent?.trim().slice(0, 40) }
  })
  const samples: Record<string, unknown> = {}
  async function loseReceipt(name: string, pattern: RegExp, trigger: () => Promise<void>, readFact: () => Promise<unknown>, settled: () => Promise<void>) {
    const attempts: { status: number; key: string | undefined; body: string | null }[] = []
    await page.route(pattern, async intercepted => {
      const request = intercepted.request()
      const response = await intercepted.fetch()
      attempts.push({ status: response.status(), key: request.headers()['idempotency-key'], body: request.postData() })
      if (attempts.length === 1) await intercepted.abort('failed')
      else await intercepted.fulfill({ response })
    })
    await trigger()
    const uncertain = page.getByText('结果待核实。请先读取最新数据。', { exact: true })
    await uncertain.waitFor()
    const readback = page.getByRole('button', { name: '读取最新结果', exact: true })
    const beforeRead = { route: route(), focus: await focus() }
    await readback.click()
    const read = page.getByRole('button', { name: '已读取，可手动重试', exact: true })
    await read.waitFor()
    const afterRead = { route: route(), focus: await focus(), uncertain: await uncertain.isVisible(), writes: attempts.length, fact: await readFact() }
    await page.getByRole('button', { name: '按原请求重试', exact: true }).click()
    await uncertain.waitFor({ state: 'hidden' })
    await settled()
    samples[name] = { beforeRead, afterRead, afterRetry: { route: route(), focus: await focus(), fact: await readFact() },
      statuses: attempts.map(attempt => attempt.status), sameIdentity: Boolean(attempts[0]?.key) && attempts[1]?.key === attempts[0].key,
      sameBody: attempts[1]?.body === attempts[0]?.body }
    await page.unroute(pattern)
  }

  await page.goto(service.url + '/day/' + date)
  await page.getByRole('link', { name: '审阅草稿' }).click()
  await page.getByRole('button', { name: '发布草稿' }).click()
  await loseReceipt('发布', /\/api\/drafts\/\d+\/publish$/, () => page.getByRole('button', { name: '确认发布' }).click(),
    async () => {
      const plan = await data('GET', target)
      const versions = await data('GET', target + '/plan-versions')
      return { version: plan.formalPlan?.planVersion, items: plan.items.length, versions: versions.items.length }
    }, async () => { await page.waitForURL(service.url + '/day/' + date) })

  await service.setClock('2026-11-20T04:00:00Z')
  await page.reload()
  const timerFact = async () => {
    const day = await data('GET', target)
    return { running: Boolean(day.runningTimer), actualSeconds: day.items[0]?.execution.actualSeconds ?? null }
  }
  const start = page.getByRole('button', { name: '开始计时', exact: true })
  const stop = page.getByRole('button', { name: '现在停止', exact: true })
  await loseReceipt('开始计时', /\/api\/plan-items\/\d+\/timer$/, () => start.click(), timerFact, () => stop.waitFor())
  await service.setClock('2026-11-20T04:10:00Z')
  await loseReceipt('停止计时', /\/api\/execution-segments\/\d+\/stop$/, () => stop.click(),
    timerFact, async () => { await page.getByRole('button', { name: /开始计时|继续计时/ }).waitFor() })
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('lost-receipts.json')
})
