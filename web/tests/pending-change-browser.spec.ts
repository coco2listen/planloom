import { readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { componentEvidence, variantEvidence } from './visual-evidence'

test.use({ initialClock: '2026-11-15T13:40:00Z' })

test('目标详情就地审核并显示实际结果，导航在待确认清空后隐藏徽标', async ({ page, request, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-15$/)

  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const call = async (method: string, path: string, key: string, data: object) => {
    const response = await request.fetch(service.url + '/api' + path, { method, data, headers: { ...mcp, 'Idempotency-Key': key } })
    if (!response.ok()) throw new Error(await response.text())
    return (await response.json()).data
  }
  const created = await call('POST', '/goals', 'preview-goal', {
    name: 'Java 后端', priority: 'HIGH', deadlineDate: '2027-03-31',
    phases: [{ clientRef: 'foundation', name: '基础' }, { clientRef: 'practice', name: '项目实践', predecessorRefs: ['foundation'] }],
    milestones: [{ clientRef: 'service', name: '完成订单服务', phaseRef: 'practice', expectedDate: '2026-11-30' }],
    tasks: ['编写接口', '编写单元测试', '准备压测'].map((name, index) => ({
      clientRef: 'task' + index, name, attribution: { phaseRef: 'practice', milestoneRef: 'service' },
    })),
  })
  const goalId = created.goal.goal.goalId
  const milestoneId = created.idMappings[2].id
  const milestonePath = '/milestones/' + milestoneId
  const explanation = '单元测试进度落后约一周，按当前每周投入估算需要多两周。'
  const propose = (key: string, baseVersion: number) => call('PATCH', milestonePath, key,
    { baseVersion, expectedDate: '2026-12-15', aiNote: explanation })
  const first = await propose('first', 0)
  await page.goto(service.url + '/goals/' + goalId)
  const card = page.getByRole('region', { name: '待确认变更' })
  const badge = page.getByRole('navigation', { name: '主导航' }).locator('.pending-change-nav-badge')
  const confirm = card.getByRole('button', { name: '确认执行' })
  const reject = card.getByRole('button', { name: '拒绝', exact: true })
  await confirm.waitFor()
  await badge.waitFor()

  const overflow: Record<string, number> = {}
  const pixels: { label: string; differingPixels: number }[] = []
  const localBoard = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/ticket57/goal-detail_局部状态.png', import.meta.url))
  async function captureLocal(label: string, left: number, top: number, height: number, offset = 0) {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.evaluate(() => window.scrollTo(0, 0))
    overflow[label] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const screen = await page.screenshot({ animations: 'disabled' })
    const measurement = await componentEvidence(info, label, screen, localBoard,
      { left: 32, right: 944, top: 176 + offset, bottom: 176 + offset + height },
      { left, right: left + 912, top, bottom: top + height })
    pixels.push({ label, differingPixels: measurement.differingPixels })
  }
  async function capture(label: string, file: string, width: number, region: { left: number; right: number; top: number; bottom: number }) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 768 })
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    overflow[label] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const folder = width === 1366 && file.includes('变体') ? 'narrow-candidate' : 'ticket57'
    const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder + '/' + file + '.png', import.meta.url))
    const measurement = await variantEvidence(info, label, await page.screenshot({ animations: 'disabled' }), reference, region)
    pixels.push({ label, differingPixels: measurement.differingPixels })
  }

  await capture('待确认-1440', 'goal-detail_1440×900', 1440, { left: 32, right: 944, top: 176, bottom: 408 })
  await capture('待确认-1366', 'goal-detail_1366×768', 1366, { left: 32, right: 880, top: 176, bottom: 408 })
  const before = { badge: await badge.allTextContents(), value: await card.locator('time').allTextContents(), note: await card.locator('.pending-change-note p').textContent() }

  await reject.click()
  await card.getByLabel('拒绝理由（选填）').fill('先补齐单元测试再看是否需要延期')
  const rejectForm = await card.getByLabel('拒绝理由（选填）').inputValue()
  await captureLocal('拒绝理由选填', 992, 661, 131, 215)
  await card.getByRole('button', { name: '返回' }).click()

  let releaseRevalidate!: () => void
  const revalidateGate = new Promise<void>(done => { releaseRevalidate = done })
  const firstRevalidate = '**/api/pending-changes/' + first.pendingChange.pendingChangeId + '/revalidate'
  await page.route(firstRevalidate, async handler => { await revalidateGate; await handler.continue() })
  await card.getByRole('button', { name: '重新校验' }).click()
  await card.getByRole('button', { name: '校验中…' }).waitFor()
  await captureLocal('重新校验中', 40, 70, 232)
  releaseRevalidate()
  await card.getByRole('button', { name: '重新校验', exact: true }).waitFor()
  await page.unroute(firstRevalidate)

  await page.getByRole('button', { name: '里程碑「完成订单服务」更多操作' }).click()
  await page.getByRole('menuitem', { name: '编辑名称与说明' }).click()
  await page.getByLabel('说明', { exact: true }).fill('准备压测')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await card.getByText(/可能已失效/).waitFor()
  const stale = await card.getByText(/可能已失效/).textContent()
  await captureLocal('可能已失效', 1944, 285, 36, 215)
  await confirm.click()
  await card.getByRole('alert').waitFor()
  await badge.waitFor({ state: 'hidden' })
  const invalidated = {
    text: await card.getByRole('alert').textContent(),
    badge: await badge.allTextContents(),
    success: await page.locator('.pending-change-toast').allTextContents(),
    actions: await card.getByRole('button').allTextContents(),
  }
  await capture('确认后已失效-1366', 'goal-detail_变体_确认后已失效', 1366, { left: 32, right: 880, top: 176, bottom: 451 })
  await capture('确认后已失效-1440', 'goal-detail_变体_确认后已失效', 1440, { left: 32, right: 944, top: 176, bottom: 451 })
  await card.getByRole('button', { name: '知道了' }).click()

  const second = await propose('second', 1)
  await page.reload()
  await confirm.waitFor()
  await page.route('**/api/pending-changes/' + second.pendingChange.pendingChangeId + '/revalidate', handler => handler.abort())
  await card.getByRole('button', { name: '重新校验' }).click()
  await card.getByRole('alert').waitFor()
  const uncertain = await card.getByRole('alert').innerText()
  await captureLocal('结果待核实', 1944, 705, 36, 215)
  await card.getByRole('button', { name: '重新读取' }).click()
  await card.getByRole('alert').waitFor({ state: 'hidden' })
  await page.route('**/api/pending-changes/' + second.pendingChange.pendingChangeId + '/confirm',
    handler => handler.fulfill({ status: 500, contentType: 'application/problem+json',
      json: { title: '服务内部错误', detail: '服务返回错误，变更没有执行。', status: 500, code: 'INTERNAL_ERROR' },
    }), { times: 1 })
  await confirm.click()
  const failed = await card.getByRole('alert').innerText()
  await captureLocal('保存失败', 1944, 661, 36, 215)

  let release!: () => void
  const gate = new Promise<void>(done => { release = done })
  const confirmUrl = '**/api/pending-changes/' + second.pendingChange.pendingChangeId + '/confirm'
  await page.route(confirmUrl, async handler => { await gate; await handler.continue() })
  await confirm.click()
  await card.getByRole('button', { name: '执行中…' }).waitFor()
  const inFlight = await card.getByRole('button', { name: '执行中…' }).isDisabled()
  await captureLocal('执行中', 992, 70, 232)
  release()
  await page.locator('.pending-change-toast').waitFor()
  await page.getByText('项目实践 · 预计 12月15日', { exact: true }).waitFor()
  await badge.waitFor({ state: 'hidden' })
  await capture('确认执行成功-1440', 'goal-detail_变体_确认执行成功', 1440,
    { left: 500, right: 940, top: 60, bottom: 108 })
  const success = {
    notice: await page.locator('.pending-change-toast').textContent(),
    badge: await badge.allTextContents(), pendingCards: await card.count(),
  }
  const board = Object.fromEntries(pixels.map(({ label, differingPixels }) => [label, differingPixels <= 7_000]))
  expect(JSON.stringify({ before, stale, rejectForm, inFlight, invalidated, uncertain, failed, success, overflow }, null, 2) + '\n')
    .toMatchSnapshot('pending-change-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(board, null, 2) + '\n').toMatchSnapshot('pending-change-formal.json')
  }
  await info.attach('审核卡片像素差异', { body: JSON.stringify(pixels), contentType: 'application/json' })
})

test('阶段切换审核显示每条当前退出条件，补齐证明后可以确认', async ({ page, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-15$/)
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
  await page.goto(service.url + goalPath)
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
  await page.getByRole('status').filter({ hasText: '已执行：阶段切换' }).waitFor()
  const finished = await call('GET', goalPath, 'read-finished')
  expect(JSON.stringify({ before, after, phase: finished.phases[0].status }, null, 2) + '\n')
    .toMatchSnapshot('pending-phase-evidence.json')
})
