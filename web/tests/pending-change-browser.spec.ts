import { expect } from '@playwright/test'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'
import { prepareWorkspace, test } from './isolated-server'

test.use({ initialClock: '2026-11-15T13:40:00Z' })

test('目标变动后重新校验，失效保留原值，待核实经读回恢复或确认实际结果', async ({ page, service }, info) => {
  const { createGoal, data, mcp } = await goalTestSession(page, service, '2026-11-15', '04:00')
  const { goal: { goal, milestones: [milestone] } } = await createGoal({
    name: 'Java 后端',
    milestones: [{ clientRef: 'service', name: '完成订单服务', expectedDate: '2026-11-30' }],
  })
  const path = '/goals/' + goal.goalId
  const milestonePath = '/milestones/' + milestone.milestoneId
  const propose = async (baseVersion: number) => (await data('PATCH', milestonePath, {
    baseVersion, expectedDate: '2026-12-15', aiNote: '单元测试进度落后约一周。',
  }, mcp)).pendingChange
  const initial = await propose(0)
  await data('PATCH', milestonePath + '/info', { baseVersion: 0, description: '准备压测' })
  await page.goto(service.url + path + '?review=pending')
  const card = page.getByRole('region', { name: '待确认变更', exact: true })
  const badge = page.getByRole('navigation', { name: '主导航' }).locator('.pending-change-nav-badge')
  const confirm = card.getByRole('button', { name: '确认执行', exact: true })
  const revalidate = card.getByRole('button', { name: '重新校验', exact: true })
  await revalidate.waitFor()
  const stale = {
    status: await card.getByText('需要重新校验', { exact: true }).textContent(),
    actions: await card.getByRole('button').allTextContents(),
  }
  await revalidate.click()
  const invalid = card.getByRole('alert')
  await invalid.waitFor()
  await badge.waitFor({ state: 'hidden' })
  const initialAfter = await data('GET', '/pending-changes/' + initial.pendingChangeId)
  const invalidated = {
    identity: await card.getAttribute('data-pending-change-id') === initial.pendingChangeId,
    text: await invalid.innerText(),
    date: await card.getByText('当前日期', { exact: true }).locator('..').innerText(),
    serverStatus: initialAfter.status,
    actualDate: (await data('GET', path)).milestones[0].expectedDate,
  }
  await page.screenshot({ path: info.outputPath('审核失效-1440.png') })
  await card.getByRole('button', { name: '关闭', exact: true }).click()

  const second = await propose(1)
  const secondPath = '/pending-changes/' + second.pendingChangeId
  const api = '**/api' + secondPath
  await page.reload()
  await confirm.waitFor()
  await revalidate.click()
  await card.getByText('可以执行', { exact: true }).waitFor()
  await page.route(api + '/confirm', handler => handler.fulfill({
    status: 500,
    contentType: 'application/problem+json',
    json: { type: 'urn:planloom:problem:internal-error', title: '服务内部错误', detail: '服务返回错误。', status: 500, code: 'INTERNAL_ERROR' },
  }), { times: 1 })
  await confirm.click()
  const serverError = await card.getByRole('alert').innerText()
  const reread = card.getByRole('button', { name: '重新读取', exact: true })
  await reread.click()
  await card.getByText('待确认变更仍待处理，可以重试。', { exact: true }).waitFor()

  const sentKeys: string[] = []
  let finishFirst!: () => void
  const sendFirst = new Promise<void>(resolve => { finishFirst = resolve })
  await page.route(api + '/confirm', async handler => {
    sentKeys.push(handler.request().headers()['idempotency-key'])
    await sendFirst
    await handler.abort()
  }, { times: 1 })
  await confirm.click()
  const executing = card.getByRole('button', { name: '执行中…', exact: true })
  await executing.waitFor()
  const inFlight = await executing.isDisabled()
  finishFirst()
  await reread.waitFor()
  const uncertain = [await confirm.isDisabled(), await card.getByRole('alert').innerText()]
  await page.route(api, handler => handler.abort(), { times: 1 })
  await reread.click()
  await card.getByText('重新读取失败', { exact: true }).waitFor()
  const readFailed = await confirm.isDisabled()
  await reread.click()
  await card.getByText('待确认变更仍待处理，可以重试。', { exact: true }).waitFor()
  const pendingAfterRead = (await data('GET', secondPath)).status

  await page.route(api + '/confirm', async handler => {
    sentKeys.push(handler.request().headers()['idempotency-key'])
    const response = await handler.fetch()
    if (!response.ok()) throw new Error(await response.text())
    await handler.abort()
  }, { times: 1 })
  await confirm.click()
  await reread.waitFor()
  await reread.click()
  const success = page.getByRole('status').filter({ hasText: /已执行.*完成订单服务/ })
  await success.waitFor()
  await badge.waitFor({ state: 'hidden' })
  const actual = await data('GET', path)
  const history = await data('GET', '/history/GOAL/' + goal.goalId)
  const executions = history.items.filter((item: { viaPendingChange?: { pendingChangeId: string } }) =>
    item.viaPendingChange?.pendingChangeId === second.pendingChangeId)
  const resolution = await withGoalMcp(service.home, call =>
    call('get_pending_change', { pendingChangeId: second.pendingChangeId }))
  expect(JSON.stringify({
    stale, invalidated, serverError, inFlight, uncertain, readFailed, pendingAfterRead,
    recorded: {
      identity: await success.getAttribute('data-pending-change-id') === second.pendingChangeId,
      keyReused: sentKeys.length === 2 && Boolean(sentKeys[0]) && sentKeys[0] === sentKeys[1],
      executions: executions.length,
      proposalOperation: Boolean(second.proposedOperationId)
        && resolution.proposedOperationId === second.proposedOperationId,
      resolvedOperation: Boolean(resolution.resolvedOperationId)
        && resolution.resolvedOperationId === executions[0]?.operationId,
      approvalChannels: [resolution.proposedBy.channel, resolution.resolvedBy.channel],
      result: await success.innerText(),
      date: actual.milestones[0].expectedDate,
    },
  }, null, 2) + '\n').toMatchSnapshot('pending-change-browser.json')
})

test('阶段切换审核显示每条当前退出条件，补齐证明后可以确认', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const web = { 'Sec-Fetch-Site': 'same-origin', Origin: service.url,
    'X-XSRF-TOKEN': decodeURIComponent((await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function call(method: string, path: string, key: string, data?: object, headers: Record<string, string> = web) {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, data, headers: { ...headers, 'Idempotency-Key': key },
    })
    if (!response.ok()) throw new Error(await response.text())
    return (await response.json()).data
  }
  const created = await call('POST', '/goals', 'proof-goal', {
    name: '发布流程',
    phases: [{ clientRef: 'release', name: '交付', exitConditions: [{ content: '验收条件' }, { content: '上线条件' }] }],
  }, mcp)
  const { goal, phases: [phase] } = created.goal
  const goalPath = '/goals/' + goal.goalId
  const switchPath = goalPath + '/phase-switches'
  const start = await call('POST', switchPath, 'start-proof-phase', {
    baseVersion: goal.version, startPhaseIds: [phase.phaseId], completePhaseIds: [],
  }, mcp)
  await call('POST', '/pending-changes/' + start.pendingChangeId + '/confirm', 'confirm-start-proof-phase')
  const started = await call('GET', goalPath, 'read-started')
  const proof = (index: number, baseVersion: number, content: string) => call('PUT',
    '/outcome-conditions/' + phase.exitConditions[index].conditionId + '/evidence',
    'proof-' + index + '-' + baseVersion, { baseVersion, content })
  await proof(0, 0, '初版验收报告')
  await call('POST', switchPath, 'finish-proof-phase', {
    baseVersion: started.goal.version, startPhaseIds: [], completePhaseIds: [phase.phaseId],
  }, mcp)
  await page.goto(service.url + goalPath + '?review=pending')
  const card = page.getByRole('region', { name: '待确认变更' })
  const confirm = card.getByRole('button', { name: '确认执行' })
  const lines = card.locator('.goal-conditions .goal-condition-body')
  await card.getByText('初版验收报告', { exact: true }).waitFor({ timeout: 3000 })
  const before = { conditions: await lines.allInnerTexts(), confirmBlocked: await confirm.isDisabled() }
  await proof(0, 1, '新版验收报告')
  await proof(1, 0, '上线已核对')
  await card.getByRole('button', { name: '重新校验' }).click()
  await card.getByText('新版验收报告', { exact: true }).waitFor()
  const after = { conditions: await lines.allInnerTexts(), confirmBlocked: await confirm.isDisabled() }
  await confirm.click()
  await page.getByRole('status').filter({ hasText: '已执行「发布流程」的阶段切换' }).waitFor()
  const finished = await call('GET', goalPath, 'read-finished')
  expect(JSON.stringify({ before, after, phase: finished.phases[0].status }, null, 2) + '\n')
    .toMatchSnapshot('pending-phase-evidence.json')
})
