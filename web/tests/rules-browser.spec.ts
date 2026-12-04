import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'
import type { RuleList } from '../src/features/rule/types/rule'

const activeFilter = '生效中'
const expiredFilter = '已过期'
const disabledFilter = '已停用'

test('规则页就地审核新规则，确认后显示规则与正文编辑', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const response = await page.request.post(service.url + '/api/rules', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': 'proposal' },
    data: { body: '每周完成一次模拟面试。', goalIds: [], dateFrom: null, dateTo: null },
  })
  if (response.status() !== 202) throw new Error(await response.text())
  await page.goto(service.url + '/rules')
  const nav = page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '规则与决策' })
  await page.getByRole('region', { name: '提议审核' }).waitFor()
  await nav.getByText('1', { exact: true }).waitFor()
  const pending = await nav.innerText()
  await page.getByRole('button', { name: '确认创建' }).press('Enter')
  const group = page.getByRole('region', { name: '规则列表', exact: true })
  await group.getByText('每周完成一次模拟面试。', { exact: true }).waitFor()
  await nav.getByText('1', { exact: true }).waitFor({ state: 'detached' })
  const toast = await page.getByRole('status').filter({ hasText: '新规则已生效' }).innerText()
  const focused = () => page.evaluate(() => {
    const element = document.activeElement
    return element === document.body ? 'BODY' : element instanceof HTMLInputElement
      ? element.labels?.[0]?.textContent?.trim()
      : element?.getAttribute('aria-label') ?? element?.textContent?.trim()
  })
  const focusAfterConfirm = await focused()
  await page.keyboard.press('Tab')
  const focusAfterTab = await focused()
  const ruleRow = group.getByRole('button', { name: '每周完成一次模拟面试。', exact: true })
  const details = page.getByRole('dialog', { name: '规则详情' })
  await ruleRow.click()
  const frame = await details.elementHandle()
  await details.getByRole('button', { name: '编辑正文' }).click()
  const dialog = page.getByRole('dialog', { name: '编辑规则' })
  const sameFrame = await dialog.evaluate((node, original) => node === original, frame)
  await dialog.getByLabel('新正文').fill('   ')
  const inputFailure = await dialog.getByText('请输入规则正文。').innerText()
  const invalidSaveBlocked = await dialog.getByRole('button', { name: '保存新版本' }).isDisabled()
  await dialog.getByLabel('新正文').fill('每周完成两次模拟面试。')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  const focus = await ruleRow.and(page.locator(':focus')).innerText()
  await ruleRow.click()
  await details.getByRole('button', { name: '编辑正文' }).click()
  const restored = await dialog.getByLabel('新正文').inputValue()
  await dialog.getByRole('button', { name: '保存新版本' }).click()
  const updated = await group.getByText('每周完成两次模拟面试。', { exact: true }).innerText()
  expect(JSON.stringify({ pending, after: await nav.innerText(), toast, focusAfterConfirm, focusAfterTab,
    focus, sameFrame, restored, updated, inputFailure, invalidSaveBlocked }, null, 2))
    .toMatchSnapshot('rules-browser.json')
})

test('规则页核对适用范围并恢复目标范围已清空的规则', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const headers = { Authorization: 'Bearer ' + await service.mcpToken() }
  const send = async (path: string, key: string, data: object) => {
    const response = await page.request.post(service.url + '/api' + path, { headers: { ...headers, 'Idempotency-Key': key }, data })
    if (!response.ok()) throw new Error(await response.text())
    return (await response.json()).data
  }
  const goal = (await send('/goals', 'goal', { name: '数据库专项' })).goal.goal.goalId as string
  const create = (key: string, body: string, goalIds: string[]) => send('/rules', key, {
    body, goalIds, dateFrom: '2026-11-19', dateTo: '2026-11-21',
  })
  const primary = await create('primary', '练习事务与索引。', [])
  const seeded = await create('seeded', '继续实践。', [goal])
  // 目标永久删除由 S5 提供。此处让规则恢复表单读取已经清空的范围。
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  db.exec('BEGIN IMMEDIATE')
  db.prepare('DELETE FROM rule_goal WHERE rule_id = ?').run(seeded.rule.ruleId)
  db.prepare("UPDATE rule SET status = 'DISABLED', disabled_reason = 'GOAL_SCOPE_EMPTIED', version = 1 WHERE id = ?")
    .run(seeded.rule.ruleId)
  db.exec('COMMIT')
  db.close()

  await page.goto(service.url + '/rules')
  const ruleList = page.getByRole('region', { name: '规则列表', exact: true })
  const ruleRow = ruleList.getByRole('button', { name: primary.rule.body, exact: true })
  const details = page.getByRole('dialog', { name: '规则详情' })
  await ruleRow.click()
  await details.getByRole('button', { name: '调整适用范围', exact: true }).click()
  const scope = page.getByRole('dialog', { name: '调整适用范围' })
  await scope.getByRole('checkbox', { name: /数据库专项/ }).check()
  await scope.getByLabel('开始日期').fill('')
  await scope.getByLabel('结束日期').fill('')
  await scope.getByRole('button', { name: '预览影响' }).click()
  const impacts = await scope.getByRole('region', { name: '影响预览' }).innerText()
  await scope.getByRole('button', { name: '确认调整' }).click()
  await scope.waitFor({ state: 'hidden' })
  await ruleRow.click()
  await details.getByRole('button', { name: '停用', exact: true }).click()
  const disable = page.getByRole('dialog', { name: '停用规则' })
  const disablePreview = await disable.getByRole('region', { name: '影响预览' }).innerText()
  await disable.getByRole('button', { name: '停用规则' }).click()
  await disable.waitFor({ state: 'hidden' })
  await ruleRow.waitFor({ state: 'hidden' })
  const focusedAfterListChange = () => page.evaluate(() => {
    const focused = document.activeElement
    if (focused instanceof HTMLInputElement) return focused.labels?.[0]?.textContent?.trim()
    return focused === document.body ? 'BODY' : focused?.textContent?.trim()
  })
  const afterDisable = {
    message: await ruleList.getByText('没有生效中的规则', { exact: true }).innerText(),
    focus: await focusedAfterListChange(),
  }
  await ruleList.getByRole('radio', { name: disabledFilter }).press('Space')
  const disabled = await ruleList.getByRole('button').allTextContents()
  const cleared = ruleList.getByRole('button', { name: seeded.rule.body, exact: true })
  await cleared.click()
  await details.getByRole('button', { name: '恢复', exact: true }).click()
  const enable = page.getByRole('dialog', { name: '恢复规则' })
  const mustSelect = await enable.getByText('请至少选择一个目标', { exact: true }).innerText()
  const previewState = await enable.getByRole('button', { name: '预览影响' }).isDisabled()
  await enable.getByRole('checkbox', { name: /数据库专项/ }).check()
  await enable.getByRole('button', { name: '预览影响' }).click()
  await enable.getByRole('button', { name: '恢复规则' }).click()
  await enable.waitFor({ state: 'hidden' })
  await cleared.waitFor({ state: 'hidden' })
  const restoreFocus = await focusedAfterListChange()
  await ruleList.getByRole('radio', { name: activeFilter }).press('Space')
  await cleared.click()
  const restored = await details.getByText('数据库专项', { exact: true }).innerText()
  const readBack = await page.request.get(service.url + '/api/rules?includeDisabled=true', {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  })
  if (!readBack.ok()) throw new Error(await readBack.text())
  const { data }: { data: RuleList } = await readBack.json()
  expect(JSON.stringify({ impacts, disablePreview, afterDisable, disabled, mustSelect, previewState,
    restoreFocus, restored, readBack: data.items.map(item =>
      [item.body, item.displayStatus, item.scope.goals.map(({ goal }) => goal.name)]),
  }, null, 2)).toMatchSnapshot('rules-browser-scope.json')
})

test('确认已失效的规则提议时显示真实结果和导航计数', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const token = 'Bearer ' + await service.mcpToken()
  const write = async (method: string, path: string, key: string, data: object) => {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { Authorization: token, 'Idempotency-Key': key }, data,
    })
    if (!response.ok()) throw new Error(await response.text())
    return (await response.json()).data
  }
  const created = await write('POST', '/rules', 'temporary', {
    body: '每周练习两次。', goalIds: [], dateFrom: '2026-11-19', dateTo: '2026-11-24',
  })
  const path = '/rules/' + created.rule.ruleId
  await write('PUT', path + '/scope', 'proposal', { baseVersion: 0, goalIds: [], dateFrom: null, dateTo: null })
  await write('PATCH', path, 'edit', { baseVersion: 0, body: '每周练习三次。' })
  await page.goto(service.url + '/rules')
  const review = page.getByRole('region', { name: '提议审核' })
  await review.getByRole('button', { name: '确认调整范围' }).click()
  const invalid = await review.getByRole('alert').innerText()
  const nav = page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '规则与决策' })
  await nav.getByText('1', { exact: true }).waitFor({ state: 'detached' })
  expect(JSON.stringify({ invalid, alerts: await page.getByText('规则变更已生效', { exact: true }).count(),
    nav: await nav.innerText(), active: await page.getByRole('region', { name: '规则列表' }).getByRole('button', { name: '每周练习三次。', exact: true }).count(),
  }, null, 2)).toMatchSnapshot('rules-browser-invalidated.json')
})

test('业务日切换后在原规则页刷新生效状态并保留显示选项', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const seeded = await page.request.post(service.url + '/api/rules', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': 'clock-rule' },
    data: { body: '仅本业务日复习。', goalIds: [], dateFrom: '2026-11-19', dateTo: '2026-11-19' },
  })
  if (seeded.status() !== 201) throw new Error(await seeded.text())
  await page.goto(service.url + '/rules')
  const list = page.getByRole('region', { name: '规则列表' })
  const row = list.getByRole('button', { name: '仅本业务日复习。', exact: true })
  await row.waitFor()
  const activeBefore = await list.getByRole('radio', { name: activeFilter }).isChecked()
  const option = list.getByRole('radio', { name: expiredFilter })
  await option.press('Space')
  await row.waitFor({ state: 'hidden' })
  const location = page.url()
  await service.setClock('2026-11-20T04:00:00Z')
  const after = await row.innerText()
  expect(JSON.stringify({ activeBefore, after, sameLocation: page.url() === location,
    optionRetained: await option.isChecked() }, null, 2) + '\n')
    .toMatchSnapshot('rules-day-refresh.json')
})

test('窄屏规则编辑保留在途正文，Web 写入后重放 MCP 原请求', async ({ page, service }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { data, mcp } = await goalTestSession(page, service)
  const original = '每天先复习。'
  const external = '调整先后顺序。'
  const edited = '我的复习安排。'
  const { rule } = await data('POST', '/rules', {
    body: original, dateFrom: '2026-11-19', dateTo: '2026-11-24', goalIds: [],
  }, mcp)
  const ruleId = rule.ruleId
  const path = '/api/rules/' + ruleId
  await page.goto(service.url + '/rules')
  const list = page.getByRole('region', { name: '规则列表' })
  await list.getByRole('button', { name: original, exact: true }).click()
  await page.getByRole('dialog', { name: '规则详情' }).getByRole('button', { name: '编辑正文' }).click()
  const dialog = page.getByRole('dialog', { name: '编辑规则' })
  const input = dialog.getByLabel('新正文')
  await input.fill(edited)
  await input.evaluate(node => (node as HTMLTextAreaElement).setSelectionRange(1, 4))
  const observed = await withGoalMcp(service.home, async call => {
    const args = { ruleId, requestId: 'f7429c02-bcf0-4e74-8eb9-d0d87b97ee51', body: external }
    const first = await call('update_rule_text', args)
    const reloaded = page.waitForResponse(response => response.url().includes('/api/rules?') && response.ok())
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
    await reloaded
    const inProgress = await input.evaluate(node => {
      const field = node as HTMLTextAreaElement
      return { body: field.value, selection: [field.selectionStart, field.selectionEnd] }
    })
    const overflow = await dialog.evaluate(node => [node.scrollWidth - node.clientWidth,
      document.documentElement.scrollWidth - document.documentElement.clientWidth])
    const submitted = page.waitForResponse(response => response.url().endsWith(path) && response.request().method() === 'PATCH')
    await dialog.getByRole('button', { name: '保存新版本' }).click()
    const web = await submitted
    await list.getByRole('button', { name: edited, exact: true }).waitFor()
    const replay = await call('update_rule_text', args)
    const history = await data('GET', '/history/RULE/' + ruleId)
    return {
      first: [first.outcome, first.data.body], inProgress, overflow,
      web: [web.status(), web.request().postDataJSON()],
      replay: [Boolean(first.operationId) && first.operationId === replay.operationId, replay.outcome, replay.data.body],
      history: history.items.map((entry: { channel: string; changes: { field: string; oldValue: unknown; newValue: unknown }[] }) =>
        [entry.channel, ...entry.changes.filter(field => field.field === 'BODY').map(field => [field.oldValue, field.newValue])]),
    }
  })
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('rules-narrow-text-edit.json')
})

test('窄屏逐项拒绝与确认规则提议，核对导航数量和实际生效范围', async ({ page, service }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { data, mcp } = await goalTestSession(page, service)
  const proposal = (body: string) => data('POST', '/rules', { body, dateFrom: null, dateTo: null, goalIds: [] }, mcp)
  const kept = '使用规划中的复习分类。'
  const rejected = '不适用的提议。'
  await proposal(kept)
  const rejectedProposal = await proposal(rejected)
  await page.goto(service.url + '/rules')
  const nav = page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '规则与决策' })
  const pending = page.getByRole('region', { name: '提议审核' })
  const filter = page.getByRole('radio', { name: expiredFilter })
  await pending.waitFor()
  await filter.press('Space')
  await nav.getByText('2', { exact: true }).waitFor()
  const before = await nav.getAttribute('aria-description')
  const rejectedCard = pending.getByRole('article', { name: '全局规则：' + rejected })
  await rejectedCard.getByRole('button', { name: '拒绝', exact: true }).press('Enter')
  const rejectDialog = page.getByRole('dialog', { name: '拒绝提议' })
  const reason = rejectDialog.getByLabel('拒绝理由（选填）')
  await reason.fill('采用另一条适用的规则。')
  await rejectDialog.getByRole('button', { name: '确认拒绝', exact: true }).press('Enter')
  const rejectedResult = page.getByRole('status').filter({ hasText: '已拒绝待确认变更' })
  await rejectedResult.waitFor()
  await nav.getByText('1', { exact: true }).waitFor()
  const keptCard = pending.getByRole('article', { name: '全局规则：' + kept })
  const detailButton = keptCard.getByRole('button', { name: '查看提议详情' })
  const rejection = await data('GET', '/pending-changes/' + rejectedProposal.pendingChange.pendingChangeId)
  const declined = { feedback: await rejectedResult.innerText(), nav: await nav.getAttribute('aria-description'),
    focused: await detailButton.and(page.locator(':focus')).count(), outcome: [rejection.status, rejection.rejectReason] }
  await detailButton.press('Enter')
  const detail = page.getByRole('dialog', { name: '提议详情' })
  const impact = await detail.getByText(/确认后创建这条规则/).textContent()
  await page.keyboard.press('Escape')
  await keptCard.getByRole('button', { name: '确认创建', exact: true }).press('Enter')
  await pending.waitFor({ state: 'hidden' })
  const applied = await page.getByRole('status').filter({ hasText: '新规则已生效' }).innerText()
  await nav.getByText('1', { exact: true }).waitFor({ state: 'detached' })
  const facts = await data('GET', '/rules?includeDisabled=true')
  expect(JSON.stringify({ before, declined, impact, applied, after: await nav.getAttribute('aria-description'),
    active: facts.items.map((item: { body: string; scope: { kind: string } }) => [item.body, item.scope.kind]),
    filter: await filter.isChecked(), overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }, null, 2) + '\n').toMatchSnapshot('rules-narrow-review-result.json')
})

test('正文写入后收到无效回执，保留草稿并读取另一渠道的最新正文', async ({ page, service }) => {
  const { data, mcp } = await goalTestSession(page, service)
  const original = '按范围安排练习。'
  const draft = '先安排编程练习。'
  const external = '先回顾课上笔记。'
  const { rule } = await data('POST', '/rules', {
    body: original, dateFrom: '2026-11-19', dateTo: '2026-11-24', goalIds: [],
  }, mcp)
  const path = '/rules/' + rule.ruleId
  const writes: number[] = []
  await page.route('**/api' + path, async route => {
    const upstream = await route.fetch()
    writes.push(upstream.status())
    await data('PATCH', path, { body: external }, mcp)
    await route.fulfill({ response: upstream, json: { code: 'SUCCESS', message: '成功', data: {} } })
  })
  await page.goto(service.url + '/rules')
  await page.getByRole('button', { name: original, exact: true }).click()
  await page.getByRole('button', { name: '编辑正文', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '编辑规则' })
  await dialog.getByLabel('新正文').fill(draft)
  await dialog.getByRole('button', { name: '保存新版本' }).click()
  const status = dialog.getByRole('status').filter({ hasText: '原请求结果仍待核实' })
  const read = dialog.getByRole('button', { name: /重试|重新读取/ })
  const recovered = await status.or(read).first().waitFor({ timeout: 3000 }).then(async () => {
    if (await read.isVisible()) await read.click()
    return status.innerText()
  }, () => null)
  expect(JSON.stringify({
    recovered, writes, draft: await dialog.getByLabel('新正文').isVisible() ? await dialog.getByLabel('新正文').inputValue() : null,
    current: (await data('GET', '/rules?includeDisabled=true')).items[0]?.body,
  }, null, 2) + '\n').toMatchSnapshot('rule-invalid-edit-receipt.json')
})

test('丢失启停响应后可在原筛选内核实规则当前状态', async ({ page, service }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { data, mcp } = await goalTestSession(page, service)
  const body = '用业务日安排练习。'
  const { rule } = await data('POST', '/rules', {
    body, dateFrom: '2026-11-19', dateTo: '2026-11-24', goalIds: [],
  }, mcp)
  const writes: number[] = []
  await page.route(new RegExp('/api/rules/' + rule.ruleId + '/(?:disable|enable)$'), async route => {
    const upstream = await route.fetch()
    writes.push(upstream.status())
    await route.abort('failed')
  })
  await page.goto(service.url + '/rules')
  const list = page.getByRole('region', { name: '规则列表' })
  const card = list.getByRole('button', { name: body, exact: true })
  const samples = []
  for (const [filter, label] of [[activeFilter, '停用'], [disabledFilter, '恢复']]) {
    const selected = page.getByRole('radio', { name: filter, exact: true })
    if (!await selected.isChecked()) await selected.press('Space')
    await card.click()
    await page.getByRole('button', { name: label, exact: true }).click()
    const dialog = page.getByRole('dialog', { name: label + '规则' })
    await dialog.getByRole('button', { name: label + '规则', exact: true }).click()
    const read = dialog.getByRole('button', { name: /重试|重新读取/ })
    await read.click()
    const status = dialog.getByRole('status').filter({ hasText: '原请求结果仍待核实' })
    const message = await status.innerText({ timeout: 2500 }).catch(() => null)
    if (message) await card.waitFor({ state: 'hidden' })
    samples.push({ message, filter: await selected.isChecked(), card: await card.isVisible(),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) })
    if (message) await page.keyboard.press('Escape')
  }
  expect(JSON.stringify({ samples, writes }, null, 2) + '\n').toMatchSnapshot('rule-action-filter-readback.json')
})

test('审批响应丢失后分别显示批准历史和另行修改的当前规则', async ({ page, service }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { data, mcp } = await goalTestSession(page, service)
  const proposedBody = '先练习数据库。'
  const currentBody = '先练习版本控制。'
  const { pendingChange } = await data('POST', '/rules', {
    body: proposedBody, dateFrom: null, dateTo: null, goalIds: [],
  }, mcp)
  const path = '/api/pending-changes/' + pendingChange.pendingChangeId + '/confirm'
  const writes: number[] = []
  await page.route('**' + path, async route => {
    const upstream = await route.fetch()
    writes.push(upstream.status())
    const { data: accepted } = await upstream.json()
    await data('PATCH', '/rules/' + accepted.target.id, { body: currentBody }, mcp)
    await route.abort('failed')
  })
  await page.goto(service.url + '/rules')
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  const read = page.getByRole('button', { name: '重新读取', exact: true })
  await read.waitFor()
  await page.getByRole('button', { name: '已连接，刷新状态' }).click()
  const currentCard = page.getByRole('button', { name: currentBody, exact: true })
  await currentCard.waitFor()
  const retained = await read.isVisible()
  if (retained) await read.click()
  const recovery = page.getByRole('status').filter({ hasText: '审批历史' })
  const text = await recovery.innerText({ timeout: 2500 }).catch(() => null)
  const current = await currentCard.isVisible()
  if (text) await page.getByRole('button', { name: '变更历史', exact: true }).click()
  const history = page.getByRole('dialog', { name: '变更历史' })
  const later = history.getByText(proposedBody + ' → ' + currentBody, { exact: true })
  if (text) await later.waitFor()
  expect(JSON.stringify({
    text, writes, current, retained, history: [await history.getByText(proposedBody, { exact: true }).first().isVisible(), await later.isVisible()],
    successToast: await page.getByText('新规则已生效', { exact: true }).isVisible(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }, null, 2) + '\n').toMatchSnapshot('rule-approval-current-and-history.json')
})
