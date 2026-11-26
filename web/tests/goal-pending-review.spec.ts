import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

test('普通目标入口先展示路线，单条待确认入口直接打开同一条变更', async ({ page, service }) => {
  const { createGoal, data, mcp } = await goalTestSession(page, service)
  const { goal: { goal, milestones: [milestone] } } = await createGoal({
    name: '交付订单服务',
    milestones: [{ clientRef: 'order', name: '完成订单接口', expectedDate: '2026-11-30' }],
  })
  const proposal = (await data('PATCH', '/milestones/' + milestone.milestoneId, {
    baseVersion: 0, expectedDate: '2026-12-20', aiNote: '等待接口测试结果。',
  }, mcp)).pendingChange
  await page.goto(service.url + '/goals')
  const title = page.getByRole('link', { name: goal.name, exact: true })
  const reviewLink = page.getByRole('link', { name: goal.name + '：待确认变更' })
  const review = page.getByRole('region', { name: '待确认变更' })
  const route = page.getByRole('region', { name: '目标路线' })
  const trigger = route.getByRole('button', { name: '待确认变更 1' })
  await title.click()
  await trigger.waitFor()
  const regular = [await route.isVisible(), await review.isVisible()]
  await trigger.press('Enter')
  await review.waitFor()
  const inPage = await review.getAttribute('data-pending-change-id')
  await review.getByRole('button', { name: '关闭', exact: true }).press('Enter')
  const closed = await trigger.evaluate(node => document.activeElement === node)
  await page.getByRole('link', { name: '目标', exact: true }).click()
  await reviewLink.press('Enter')
  await review.waitFor()
  const result = {
    regular,
    detailEntryIdentity: inPage === proposal.pendingChangeId,
    closeRestoredFocus: closed,
    listEntryIdentity: await review.getAttribute('data-pending-change-id') === proposal.pendingChangeId,
    object: await review.getByRole('heading').allTextContents(),
    dates: await review.locator('time[datetime="2026-11-30"], time[datetime="2026-12-20"]').allTextContents(),
    note: await review.getByText('等待接口测试结果。', { exact: true }).isVisible(),
    actions: await review.getByRole('button').allTextContents(),
  }
  expect(JSON.stringify(result, null, 2) + '\n').toMatchSnapshot('goal-pending-entry.json')
})

test('多条提议按服务端顺序列出，处理后按变更标识刷新摘要、结果与历史', async ({ page, service }, info) => {
  const { createGoal, data, mcp, request } = await goalTestSession(page, service)
  const { goal: { goal, milestones } } = await createGoal({
    name: '发布服务',
    milestones: [
      { clientRef: 'api', name: '交付接口', expectedDate: '2026-11-28' },
      { clientRef: 'docs', name: '发布手册', expectedDate: '2026-11-29' },
      { clientRef: 'test', name: '完成压力测试', expectedDate: '2026-11-30' },
    ],
  })
  const proposals = new Map<string, string>()
  for (const [index, milestone] of milestones.entries()) {
    const proposal = (await data('PATCH', '/milestones/' + milestone.milestoneId, {
      baseVersion: 0, expectedDate: '2026-12-' + (11 + index),
    }, mcp)).pendingChange
    proposals.set(proposal.pendingChangeId, milestone.name)
  }
  const [first, middle, newest] = proposals.keys()
  const middlePath = '/pending-changes/' + middle
  const forbidden = await request('POST', middlePath + '/confirm', undefined, mcp)
  const mcpReview = await data('GET', middlePath, undefined, mcp)
  await page.goto(service.url + '/goals')
  await page.getByRole('link', { name: '发布服务：待确认变更' }).click()
  const list = page.getByRole('region', { name: '待确认变更摘要' })
  const pane = page.getByRole('region', { name: '待确认变更', exact: true })
  const rows = list.locator('[data-pending-change-id]')
  const selected = (id: string) => rows.and(list.getByRole('button', { name: new RegExp(proposals.get(id)!) }))
  const currentList = () => rows.evaluateAll(items => items.map(item => item.getAttribute('data-pending-change-id') ?? ''))
    .then(ids => ids.map(id => proposals.get(id)))
  await list.waitFor()
  const before = {
    summaryFocused: await list.evaluate(node => node === document.activeElement),
    panel: await pane.count(),
    order: await currentList(),
  }
  await page.screenshot({ path: info.outputPath('审核摘要-1440.png') })
  await selected(middle).click()
  const opened = await pane.getAttribute('data-pending-change-id')
  await page.screenshot({ path: info.outputPath('审核右栏-1440.png') })
  await pane.getByRole('button', { name: '确认执行', exact: true }).click()
  const notice = page.getByRole('status').filter({ hasText: /已执行.*发布手册/ })
  await notice.waitFor()
  await list.waitFor()
  const afterConfirm = {
    focus: await list.evaluate(node => node === document.activeElement),
    order: await currentList(),
    identity: await notice.getAttribute('data-pending-change-id') === middle && opened === middle,
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await selected(newest).press('Enter')
  const active = await pane.getAttribute('data-pending-change-id')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await page.screenshot({ path: info.outputPath('审核右栏-390.png') })
  await pane.getByRole('button', { name: '拒绝', exact: true }).click()
  await pane.getByLabel('拒绝理由（选填）').fill('已排定压测窗口。')
  await pane.getByRole('button', { name: '确认拒绝', exact: true }).click()
  const rejected = page.getByRole('status').filter({ hasText: /已拒绝.*完成压力测试/ })
  await rejected.waitFor()
  const afterReject = {
    order: await currentList(),
    identity: active === newest && await rejected.getAttribute('data-pending-change-id') === newest,
    remaining: (await rows.getAttribute('data-pending-change-id')) === first,
    reason: (await data('GET', '/pending-changes/' + newest)).rejectReason,
  }

  await page.getByRole('button', { name: '变更历史', exact: true }).click()
  const history = page.getByRole('dialog', { name: '变更历史' })
  const matching = (id: string) => history.locator('[data-pending-change-id="' + id + '"]')
  await matching(newest).waitFor()
  const historyResults = await Promise.all([newest, middle, first].map(async id => ({
    proposal: await matching(id).locator('p').allTextContents().then(lines => lines.filter(line => /提议.*里程碑延期/.test(line))),
    execution: await matching(id).locator('p').allTextContents().then(lines => lines.filter(line => line.startsWith('里程碑延期'))),
  })))
  const current = await data('GET', '/goals/' + goal.goalId)
  expect(JSON.stringify({
    before, afterConfirm, afterReject, historyResults, overflow,
    permissions: { status: forbidden.status, code: forbidden.body.code, mcpActions: mcpReview.allowedActions },
    dates: current.milestones.map(({ name, expectedDate }: { name: string; expectedDate: string }) => [name, expectedDate]),
  }, null, 2) + '\n').toMatchSnapshot('goal-pending-order-history.json')
})

test('重大路线变更与取消提议分别展示当前对象、路线差异及失效影响', async ({ page, service }, info) => {
  const { createGoal, data, mcp } = await goalTestSession(page, service)
  const { goal: { goal, phases: [base], milestones: [milestone] } } = await createGoal({
    name: '演练发布',
    phases: [{ clientRef: 'base', name: '准备' }],
    milestones: [{ clientRef: 'check', name: '补齐检查', phaseRef: 'base', expectedDate: '2026-12-04' }],
  })
  const path = '/goals/' + goal.goalId
  const route = await data('POST', path + '/route-changes', {
    baseVersion: goal.version,
    edits: [
      { kind: 'ADD_PHASE', addPhase: { clientRef: 'deploy', name: '部署演练' } },
      { kind: 'ADD_PRECEDENCE', addPrecedence: { predecessor: { phaseId: base.phaseId }, successor: { clientRef: 'deploy' } } },
      { kind: 'MOVE_MILESTONE', moveMilestone: { milestoneId: milestone.milestoneId, phase: { clientRef: 'deploy' } } },
    ],
  }, mcp)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto(service.url + path + '?review=pending')
  const list = page.getByRole('region', { name: '待确认变更摘要' })
  const pane = page.getByRole('region', { name: '待确认变更', exact: true })
  await pane.getByRole('button', { name: '变更后的阶段路线 2 项' }).click()
  const routePreview = {
    identity: (await pane.getAttribute('data-pending-change-id')) === route.pendingChangeId,
    items: await pane.getByRole('listitem').allInnerTexts(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }
  await page.screenshot({ path: info.outputPath('审核路线-1366.png') })

  await pane.getByRole('button', { name: '拒绝', exact: true }).click()
  await pane.getByRole('button', { name: '确认拒绝', exact: true }).click()
  await page.getByRole('status').filter({ hasText: /已拒绝.*重大路线变更/ }).waitFor()
  const delay = (await data('PATCH', '/milestones/' + milestone.milestoneId, {
    baseVersion: milestone.version, expectedDate: '2026-12-11',
  }, mcp)).pendingChange
  const cancel = (await data('POST', path + '/cancel', { baseVersion: goal.version, aiNote: '本期取消发布。' }, mcp)).pendingChange
  await page.reload()
  await list.getByRole('button', { name: /取消目标/ }).click()
  await pane.getByRole('button', { name: '将失效的待确认变更 1 项' }).click()
  const cancelPreview = {
    identity: (await pane.getAttribute('data-pending-change-id')) === cancel.pendingChangeId,
    impact: await pane.getByRole('listitem').allInnerTexts(),
    statusChange: await pane.getByText('演练发布 · 进行中 → 已取消', { exact: true }).innerText(),
    note: await pane.getByText('本期取消发布。', { exact: true }).innerText(),
  }
  await page.screenshot({ path: info.outputPath('审核取消-1366.png') })
  await pane.getByRole('button', { name: '确认执行', exact: true }).click()
  const notice = page.getByRole('status').filter({ hasText: /已执行.*演练发布/ })
  await notice.waitFor()
  await list.waitFor({ state: 'hidden' })
  const after = await data('GET', path)
  expect(JSON.stringify({
    routePreview,
    cancelPreview,
    result: {
      identity: await notice.getAttribute('data-pending-change-id') === cancel.pendingChangeId,
      goal: after.goal.status,
      route: (await data('GET', '/pending-changes/' + route.pendingChangeId)).status,
      delay: (await data('GET', '/pending-changes/' + delay.pendingChangeId)).status,
      pending: after.pendingChanges.length,
    },
  }, null, 2) + '\n').toMatchSnapshot('goal-pending-route-lifecycle.json')
})

test('暂扣单项和多项审核的真实回执时保按键焦点，结果不抢走已转移的焦点', async ({ page, service }) => {
  const { createGoal, data, mcp } = await goalTestSession(page, service)
  const samples = []
  for (const count of [1, 2]) {
    await page.emulateMedia({ reducedMotion: count === 1 ? 'no-preference' : 'reduce' })
    const { goal: { goal, milestones } } = await createGoal({
      name: '交付服务 · ' + count,
      milestones: Array.from({ length: count }, (_, index) => ({
        clientRef: 'delivery-' + index, name: '完成交付 ' + (index + 1), expectedDate: '2026-11-30',
      })),
    })
    for (const milestone of milestones) {
      await data('PATCH', '/milestones/' + milestone.milestoneId, {
        baseVersion: 0, expectedDate: '2026-12-20', aiNote: '等待接口测试结果。',
      }, mcp)
    }
    await page.goto(service.url + '/goals/' + goal.goalId)
    await page.getByRole('button', { name: '待确认变更 ' + count, exact: true }).press('Enter')
    const summary = page.getByRole('region', { name: '待确认变更摘要', exact: true })
    if (count > 1) await summary.getByRole('button', { name: /完成交付 1/ }).press('Enter')
    const pane = page.getByRole('region', { name: '待确认变更', exact: true })
    const confirm = pane.getByRole('button', { name: '确认执行', exact: true })
    const busy = pane.getByRole('button', { name: '执行中…', exact: true })
    const selected = await pane.getAttribute('data-pending-change-id')
    const endpoint = '/pending-changes/' + selected
    let arrived!: () => void
    let release!: () => void
    const observed = new Promise<void>(resolve => { arrived = resolve })
    const hold = new Promise<void>(resolve => { release = resolve })
    const writes: number[] = []
    const route = '**/api' + endpoint + '/confirm'
    await page.route(route, async request => {
      const response = await request.fetch()
      writes.push(response.status())
      arrived()
      await hold
      await request.fulfill({ response })
    })
    const focusInside = () => pane.evaluate(section => section.contains(document.activeElement))
    const settings = page.getByRole('link', { name: '设置', exact: true })
    const focusOnSettings = () => settings.evaluate(node => node === document.activeElement)
    try {
      await confirm.press('Enter')
      await observed
      await busy.waitFor()
      const atSubmit = { focusInside: await focusInside(), busy: await pane.getAttribute('aria-busy') }
      await page.keyboard.press('Escape')
      await page.keyboard.press('Enter')
      const afterKeys = { focusInside: await focusInside(), stillOpen: await busy.isVisible() }
      for (let index = 0; index < 40 && !(await focusOnSettings()); index++) await page.keyboard.press('Tab')
      const deliberatelyLeft = await focusOnSettings()
      const committed = (await data('GET', endpoint)).status
      release()
      await page.getByRole('status').filter({ hasText: /已执行.*完成交付 1/ }).waitFor()
      await pane.waitFor({ state: 'hidden' })
      if (count > 1) await summary.waitFor()
      const afterCompletion = { focusOnSettings: await focusOnSettings(), remaining: await summary.getByRole('listitem').count() }
      samples.push({ count, atSubmit, afterKeys, deliberatelyLeft, committed, writes, afterCompletion })
    } finally {
      release()
      await page.unroute(route)
    }
  }
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('goal-pending-retain-focus.json')
})
