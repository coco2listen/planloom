import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { withGoalMcpClient } from './goal-detail-fixture'
import { variantEvidence } from './visual-evidence'

async function decisionSession(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> }, initialDate = "2026-11-19") {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function send(method: string, path: string, key: string, data?: object, headers: Record<string, string> = mcp) {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { ...headers, 'Idempotency-Key': key }, data,
    })
    const contentType = response.headers()['content-type'] ?? ''
    const body = contentType.includes('json') ? await response.json() : { code: 'NON_JSON' }
    return { status: response.status(), code: body.code, data: body.data, problem: body,
      challenge: response.headers()['www-authenticate'] }
  }
  async function create(path: string, key: string, data: object) {
    const response = await send('POST', path, key, data)
    if (response.status !== 201) throw new Error(JSON.stringify(response))
    return response.data
  }
  async function fixtures() {
    const goal = await create('/goals', 'goal', {
      name: 'Java 后端', phases: [{ clientRef: 'phase', name: '项目实践' }],
      milestones: [{ clientRef: 'milestone', name: '第一版' }],
      tasks: [{ clientRef: 'task', name: '实现事务', attribution: {} }],
    })
    const targetTypes = { phase: 'PHASE', milestone: 'MILESTONE', task: 'TASK' }
    const rule = await create('/rules', 'rule', {
      body: '上午安排项目实践。', goalIds: [], dateFrom: '2026-11-19', dateTo: '2026-11-21',
    })
    return { rule: rule.rule, links: [
      { targetType: 'GOAL', targetId: goal.goal.goal.goalId },
      ...goal.idMappings.filter(({ clientRef }: { clientRef: string }) => clientRef in targetTypes)
        .map(({ clientRef, id }: { clientRef: keyof typeof targetTypes; id: string }) => ({ targetType: targetTypes[clientRef], targetId: id })),
      { targetType: 'RULE', targetId: rule.rule.ruleId },
    ] }
  }
  return { send, create, fixtures, web }
}

const outcome = (response: { status: number; code: string }) => [response.status, response.code]

test('决策依赖、对象关联和分组通过打包服务保存并读回', async ({ page, service }) => {
  const { send, create, fixtures, web } = await decisionSession(page, service)
  const { rule, links } = await fixtures()
  const original = { question: '如何安排项目实践？', status: 'PENDING', links }
  const a = await create('/decisions', 'a', original)
  const b = await create('/decisions', 'b', { question: '是否需要准备环境？', status: 'PENDING' })
  const c = await create('/decisions', 'c', { question: '是否更换框架？', status: 'SKIPPED', conclusion: '继续使用 Spring。' })
  const path = (decision: { decisionId: string }) => '/decisions/' + decision.decisionId
  const patch = (decision: { decisionId: string }, key: string, data: object) => send('PATCH', path(decision), key, data)
  await service.setClock('2026-11-19T04:10:00Z')
  const done = await patch(a, 'done', { baseVersion: 0, status: 'CONFIRMED', conclusion: '上午做。', dependsOnDecisionIds: [b.decisionId] })
  const bDepends = await patch(b, 'b-depends', { baseVersion: 0, dependsOnDecisionIds: [c.decisionId] })
  const self = await patch(a, 'self', { baseVersion: 1, question: '不应写入', dependsOnDecisionIds: [a.decisionId] })
  const cycle = await patch(c, 'cycle', { baseVersion: 0, question: '不应写入', dependsOnDecisionIds: [a.decisionId] })
  const unknown = await patch(c, 'unknown', { baseVersion: 0, links: [{ targetType: 'TASK', targetId: '42' }] })
  const replay = await send('POST', '/decisions', 'a', original)
  const mcp = await send('GET', '/decisions', 'list')
  const browser = await send('GET', '/decisions', 'list-web', undefined, web)
  const filtered = await send('GET', '/decisions?status=CONFIRMED&targetType=RULE&targetId=' + rule.ruleId, 'filtered')
  const forbidden = [
    await send('POST', '/decisions', 'web-create', original, web),
    await send('PATCH', path(a), 'web-update', { baseVersion: 1, status: 'SKIPPED' }, web),
  ]
  const unauthorized = { Authorization: 'Bearer invalid-test-token' }
  const invalidToken = [
    await send('GET', '/decisions', 'bad-token-list', undefined, unauthorized),
    await send('POST', '/decisions', 'bad-token-create', original, unauthorized),
    await send('PATCH', path(a), 'bad-token-update', { baseVersion: 1, status: 'SKIPPED' }, unauthorized),
  ]
  const pendingPath = '/rules/' + rule.ruleId + '/disable'
  const requirePreview = await send('POST', pendingPath, 'web-disable', { baseVersion: 0 }, web)
  const requireConfirmation = await send('POST', pendingPath, 'mcp-disable', { baseVersion: 0 })
  const current = await send('GET', '/rules', 'current')
  const rows = (mcp.data?.items ?? []).map((item: typeof a) => ({
    question: item.question, status: item.status, version: item.version, conclusion: item.conclusion,
    links: item.links.map(({ type, name }: { type: string; name: string }) => [type, name]).sort(),
    dependsOn: item.dependsOn.map(({ question, status }: { question: string; status: string }) => [question, status]),
    updatedAt: item.updatedAt,
  }))
  const graph = (response: typeof cycle) => ({
    outcome: outcome(response), violation: response.problem.graphViolation?.relation,
    kind: response.problem.graphViolation?.kind,
    path: response.problem.graphViolation?.path?.map((id: string) => id === a.decisionId ? 'A' : id === b.decisionId ? 'B' : 'C'),
  })
  expect(JSON.stringify({
    writes: [done, bDepends].map(outcome), self: graph(self), cycle: graph(cycle), invalidReference: outcome(unknown),
    replay: [...outcome(replay), replay.data?.version, replay.data?.decisionId === a.decisionId],
    list: [outcome(mcp), outcome(browser), JSON.stringify(mcp.data) === JSON.stringify(browser.data), mcp.data?.statusCounts, rows],
    filtered: [outcome(filtered), filtered.data?.total, filtered.data?.items.map((item: typeof a) => item.question)],
    forbidden: forbidden.map(outcome), invalidToken: invalidToken.map(response => [...outcome(response), response.challenge]),
    major: [outcome(requirePreview), outcome(requireConfirmation), requireConfirmation.data?.pendingChange?.status,
      current.data?.items[0]?.displayStatus],
  }, null, 2)).toMatchSnapshot('decisions-http.json')
})

test('决策更新按照字段修订合并，保留结论的清空语义', async ({ page, service }) => {
  const { send, create, fixtures } = await decisionSession(page, service)
  const { links } = await fixtures()
  const decision = await create('/decisions', 'field-edits', { question: '如何分配时间？', status: 'PENDING', conclusion: null })
  const patch = (key: string, data: object) => send('PATCH', '/decisions/' + decision.decisionId, key, data)
  const confirmedWithoutConclusion = await patch('must-have-conclusion', { baseVersion: 0, status: 'CONFIRMED' })
  const changed = await patch('link-and-confirm', {
    baseVersion: 0, status: 'CONFIRMED', conclusion: '每天两小时。', links,
  })
  const merged = await patch('stale-disjoint', { baseVersion: 0, question: '如何安排项目实践时间？' })
  const conflict = await patch('stale-links', { baseVersion: 0, links: [links[0]] })
  const stillConfirmed = await patch('invalid-clear', { baseVersion: 2, conclusion: null })
  const cleared = await patch('valid-clear', { baseVersion: 2, status: 'PENDING', conclusion: null, links: [] })
  const missingDependency = await patch('missing-dependency', { baseVersion: 3, dependsOnDecisionIds: ['42'] })
  const idempotencyConflict = await patch('valid-clear', { baseVersion: 3, status: 'SKIPPED' })
  const results = await send('GET', '/decisions?status=PENDING&status=SKIPPED', 'read-states')
  const malformed = await send('GET', '/decisions?targetType=TASK', 'missing-target')
  const duplicate = await send('GET', '/decisions?status=PENDING&status=PENDING', 'duplicate-status')
  const conflictInfo = conflict.problem.versionConflict
  expect(JSON.stringify({
    requiredConclusion: outcome(confirmedWithoutConclusion),
    changed: [...outcome(changed), changed.data?.links.length],
    merged: [...outcome(merged), merged.data?.status, merged.data?.conclusion, merged.data?.version],
    conflict: [...outcome(conflict), conflictInfo?.currentVersion, conflictInfo?.fields.map(
      ({ field, currentValue, proposedValue, lastChange }: { field: string; currentValue: { type: string }; proposedValue: { references: { name: string }[] }; lastChange: { channel: string } }) =>
        [field, currentValue.type, proposedValue.references.map(({ name }) => name), lastChange.channel])],
    stillConfirmed: outcome(stillConfirmed),
    cleared: [...outcome(cleared), cleared.data?.status, cleared.data?.conclusion, cleared.data?.links],
    missingDependency: outcome(missingDependency), idempotencyConflict: outcome(idempotencyConflict),
    filters: [outcome(results), results.data?.statusCounts, results.data?.items[0]?.question, outcome(malformed), outcome(duplicate)],
  }, null, 2)).toMatchSnapshot('decisions-fields.json')
})

const viewports = [390, 639, 640, 641, 1280].map(width => ({ width, height: 800 }))
// 基准来自 Frontend Lab 定稿 rules-7895fdfac018，使用本测试相同的流程数据和视口。
const contentPixelLimit = 7_000

test.describe('决策定稿', () => {
  test.use({ initialClock: '2026-10-18T04:00:00Z' })
  test('决策列表只显示问题，详情展示状态并可定位依赖', async ({ page, service }, info) => {
    const { create } = await decisionSession(page, service, '2026-10-18')
    const goal = async (key: string, name: string) => {
      const result = await create('/goals', key, { name })
      return { targetType: 'GOAL', targetId: result.goal.goal.goalId }
    }
    const java = await goal('java', 'Java 后端')
    const database = await goal('database', '数据库专项')
    const english = await goal('english', '英语阅读（已归档）')
    const devops = await goal('devops', 'DevOps')
    const rule = (await create('/rules', 'rule-for-decisions', {
      body: '每天至少安排 2 小时学习', goalIds: [], dateFrom: '2026-11-16', dateTo: '2026-11-16',
    })).rule
    const ruleLink = { targetType: 'RULE', targetId: rule.ruleId }
    const decision = async (key: string, date: string, question: string, status: string, link: typeof java,
      conclusion?: string, dependsOnDecisionIds?: string[]) => {
      await service.setClock(date + 'T04:00:00Z')
      return create('/decisions', key, { question, status, links: [link], conclusion, dependsOnDecisionIds })
    }
    await decision('d5', '2026-10-18', '是否为 DevOps 目标单独设置周末作息例外？', 'SKIPPED', devops,
      '不单独设置，周末沿用周模板。')
    await decision('d4', '2026-10-22', '是否为英语技术阅读单独建目标？', 'CONFIRMED', english,
      '保持归档，不单独建目标；需要时在已有目标下安排阅读任务。')
    await decision('d3', '2026-10-28', '每天学习时长下限是否提高？', 'CONFIRMED', ruleLink,
      '保持至少 2 小时；周末不降低，并写入长期规则。')
    const theory = await decision('d2', '2026-11-01', '数据库专项先补原理还是先刷题？', 'CONFIRMED', database,
      '先补 MySQL 与索引原理，再集中刷题。')
    const practice = await decision('d1', '2026-11-02', 'Java 后端采用项目实践先行路线。', 'CONFIRMED', java,
      '阶段路线：基础 → 项目实践 + 面试准备（并行）→ 求职冲刺。')
    await decision('d6', '2026-11-14', '数据库专项是否延长到 2027 年 1 月？', 'PENDING', database, undefined,
      [theory.decisionId])
    await decision('d7', '2026-11-15', '项目实践与理论学习的先后顺序是否固定？', 'PENDING', java, undefined,
      [practice.decisionId])
    await service.setClock('2026-11-16T14:00:00Z')

    await page.goto(service.url + '/rules#decisions')
    const area = page.getByRole('region', { name: '决策', exact: true })
    const firstQuestion = '项目实践与理论学习的先后顺序是否固定？'
    const first = area.getByRole('button', { name: firstQuestion, exact: true })
    await first.waitFor()
    const nav = page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '规则与决策' })
    const rendered = {
      questions: await area.getByRole('list', { name: '决策列表' }).getByRole('listitem').allInnerTexts(),
      buttons: await area.getByRole('button').count(),
      editableInputs: await area.getByRole('textbox').count(),
      navigation: await nav.innerText(),
    }

    const measurements = []
    const formal = []
    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      measurements.push({ width: viewport.width, overflow })
      if (viewport.width === 390 || viewport.width === 1280) {
        const reference = await readFile(new URL('./expected/decisions-release-' + viewport.width + '.png', import.meta.url))
        const screenshot = await page.screenshot({ animations: 'disabled' })
        const report = await variantEvidence(info, 'decisions-' + viewport.width, screenshot, reference, { top: 56 })
        formal.push({ width: viewport.width, withinTolerance: report.differingPixels <= contentPixelLimit })
      }
    }

    await first.press('Enter')
    const dialog = page.getByRole('dialog')
    const pending = await dialog.innerText()
    const confirmedQuestion = 'Java 后端采用项目实践先行路线。'
    const confirmed = area.getByRole('button', { name: confirmedQuestion, exact: true })
    await dialog.getByRole('link', { name: '依赖 ' + confirmedQuestion }).press('Enter')
    await page.waitForURL('**/rules#decision-' + practice.decisionId)
    const focus = () => page.locator(':focus').innerText()
    const dependencyFocus = await focus()
    await page.reload()
    await confirmed.waitFor()
    const reloadFocus = await focus()
    await confirmed.press('Enter')
    const confirmedDetail = await dialog.innerText()
    const targetHref = await dialog.getByRole('link', { name: '目标 Java 后端' }).getAttribute('href')
    await page.keyboard.press('Escape')
    const closeFocus = await focus()
    await page.goBack()
    await first.waitFor()
    const backHash = new URL(page.url()).hash
    await page.goForward()
    await confirmed.waitFor()
    const forwardFocus = await focus()
    await area.getByRole('button', { name: '是否为 DevOps 目标单独设置周末作息例外？' }).press('Enter')
    const skipped = await dialog.innerText()
    expect(JSON.stringify({ ...rendered, pending, confirmedDetail,
      targetHref: targetHref?.split('/').slice(0, 2).join('/'), closeFocus, dependencyFocus, reloadFocus, backHash, forwardFocus, skipped,
    }, null, 2)).toMatchSnapshot('decisions-browser.json')

    expect.soft(JSON.stringify(measurements, null, 2)).toMatchSnapshot('decisions-overflow.json')
    if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
      expect(JSON.stringify(formal, null, 2)).toMatchSnapshot('decisions-formal.json')
    }
  })
})

test('决策读取失败后可原地重读，引用目标退出后仍可回看原规划结论', async ({ page, service }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { create, send, fixtures, web } = await decisionSession(page, service)
  await page.goto(service.url + '/rules#decisions')
  const section = page.getByRole('region', { name: '决策', exact: true })
  const empty = await section.getByRole('status').getByText('还没有决策', { exact: true }).textContent()
  const { links } = await fixtures()
  const task = links.find((link: { targetType: string }) => link.targetType === 'TASK')
  const taskPath = '/tasks/' + task.targetId
  const target = (await create('/goals', 'decision-target', { name: '将移除的目标' })).goal.goal
  const targetPath = '/goals/' + target.goalId
  const dependency = await create('/decisions', 'decision-dependency', { question: '下次查阅原始记录？', status: 'PENDING' })
  await create('/decisions', 'decision-kept', { question: '如何续接规划？', status: 'CONFIRMED',
    conclusion: '保留已经商定的范围。', dependsOnDecisionIds: [dependency.decisionId],
    links: [{ targetType: 'GOAL', targetId: target.goalId }, task],
  })
  await page.route('**/api/decisions', route => route.fulfill({ status: 503, contentType: 'application/problem+json',
    body: JSON.stringify({ type: 'about:blank', title: '暂不可用', detail: '暂时无法读取决策。', status: 503, code: 'SERVICE_UNAVAILABLE' }),
  }), { times: 1 })
  await page.reload()
  const alert = section.getByRole('alert')
  const message = await alert.getByText('暂时无法读取决策。', { exact: true }).textContent()
  await alert.getByRole('button', { name: '重新读取', exact: true }).press('Enter')
  const record = section.getByRole('button', { name: '如何续接规划？', exact: true })
  await record.waitFor()
  const focusAfterRetry = await section.getByRole('heading', { name: '决策', exact: true }).and(page.locator(':focus')).count()
  await record.press('Enter')
  const dialog = page.getByRole('dialog', { name: '如何续接规划？' })
  const conclusion = dialog.getByText('保留已经商定的范围。', { exact: true })
  const shownConclusion = await conclusion.textContent()
  const taskRead = page.waitForResponse(response => response.request().method() === 'GET' && response.url().endsWith('/api' + taskPath))
  await dialog.getByRole('link', { name: '任务 实现事务' }).press('Enter')
  const taskResponse = await taskRead
  await page.waitForURL('**' + taskPath)
  const taskVisit = { path: new URL(page.url()).pathname.split('/')[1], status: taskResponse.status() }
  await page.goBack()
  await record.press('Enter')
  const targetLink = dialog.getByRole('link', { name: '目标 将移除的目标' })
  await targetLink.waitFor()
  const preview = await send('POST', targetPath + '/deletion-preview', 'preview-missing-decision-target', undefined, web)
  const deleteQuery = new URLSearchParams({ baseVersion: '0', previewBasis: preview.data.previewBasis })
  const deleted = await send('DELETE', targetPath + '?' + deleteQuery, 'remove-decision-target', undefined, web)
  const missing = page.waitForResponse(response => response.request().method() === 'GET' && response.url().endsWith('/api' + targetPath))
  await targetLink.press('Enter')
  const response = await missing
  const missingHeading = page.getByRole('heading', { name: '未找到目标' })
  await missingHeading.waitFor()
  const recovery = { status: response.status(), reason: await missingHeading.textContent(),
    retry: await page.getByRole('button', { name: '重新读取', exact: true }).count() }
  await page.goBack()
  await record.press('Enter')
  const returnedConclusion = await conclusion.textContent()
  const after = await send('GET', '/decisions', 'decision-read-after-removal')
  const confirmed = after.data.items.find((item: { status: string }) => item.status === 'CONFIRMED')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(JSON.stringify({ empty, message, focusAfterRetry, shownConclusion, taskVisit, returnedConclusion, deleted: deleted.status, recovery,
    returned: new URL(page.url()).hash, confirmed: [confirmed.status, confirmed.conclusion, confirmed.links.length,
      confirmed.dependsOn.map((item: { question: string }) => item.question)], overflow,
  }, null, 2) + '\n').toMatchSnapshot('decisions-narrow-read-recovery.json')
})

test('读取决策期间显示使用主题背景的三个骨架', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const release = Promise.withResolvers<void>()
  await page.route('**/api/decisions', async route => {
    await release.promise
    await route.continue()
  })
  await page.goto(service.url + '/rules#decisions')
  const loading = page.getByRole('status', { name: '正在读取决策' })
  await loading.waitFor()
  const samples = []
  try {
    for (const width of [390, 1366, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const backgrounds = await loading.locator('span').evaluateAll(nodes =>
        nodes.map(node => getComputedStyle(node).backgroundColor))
      expect(JSON.stringify(backgrounds) + '\n').toMatchSnapshot('decision-loading-background.json')
      samples.push({ width, visibleGeometry: await loading.locator('span').evaluateAll(nodes => nodes.map(node => {
        const style = getComputedStyle(node)
        const bounds = node.getBoundingClientRect()
        const tokenProbe = document.createElement('span')
        tokenProbe.style.color = 'var(--color-muted)'
        node.append(tokenProbe)
        const visible = bounds.width > 0 && bounds.height > 0 && style.backgroundColor === getComputedStyle(tokenProbe).color
          && style.backgroundColor !== 'rgba(0, 0, 0, 0)'
        tokenProbe.remove()
        return visible
      })) })
    }
  } finally {
    release.resolve()
  }
  await loading.waitFor({ state: 'hidden' })
  const empty = page.getByText('还没有决策', { exact: true })
  await empty.waitFor()
  const loaded = { skeletons: await loading.count(), empty: await empty.isVisible() }
  expect(JSON.stringify({ samples, loaded }) + '\n').toMatchSnapshot('decision-loading-viewport-state.json')
})

test('stdio MCP 决策更新与规则提议丢失响应后仅返回同空间的业务事实', async ({ page, service }) => {
  const { create, send } = await decisionSession(page, service)
  const original = await create('/decisions', 'pending-decision', { question: '何时测试？', status: 'PENDING' })
  const requests: Array<{ method?: string; path?: string; legacyKey: boolean; status: number }> = []
  const proxy = createServer(async (request, response) => {
    try {
      const headers = new Headers()
      for (const key of ['authorization', 'idempotency-key', 'content-type']) {
        const value = request.headers[key]
        if (typeof value === 'string') headers.set(key, value)
      }
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(chunk)
      const writing = request.method === 'POST' || request.method === 'PATCH'
      const upstream = await fetch(service.url + request.url, { method: request.method, headers,
        body: writing ? Buffer.concat(chunks) : undefined })
      const body = await upstream.text()
      requests.push({ method: request.method, path: request.url?.replace(original.decisionId, ':decisionId'),
        legacyKey: headers.has('idempotency-key'), status: upstream.status })
      if (request.method === 'PATCH' && upstream.ok) {
        const later = await send('PATCH', '/decisions/' + original.decisionId, 'later', {
          baseVersion: 1, conclusion: '改用集成检查。',
        })
        requests.push({ method: 'PATCH', path: 'fixture:later', legacyKey: true, status: later.status })
      }
      if (writing && upstream.ok) return request.socket.destroy()
      response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type')! })
      response.end(body)
    } catch {
      response.destroy()
    }
  }).listen(0, '127.0.0.1')
  try {
    await once(proxy, 'listening')
    const home = join(service.userHome, 'decision-response-fault')
    await mkdir(home)
    await writeFile(join(home, 'config.json'), JSON.stringify({ port: (proxy.address() as AddressInfo).port }))
    await writeFile(join(home, 'mcp-token'), await service.mcpToken(), { mode: 0o600 })
    const observed = await withGoalMcpClient(home, async client => {
      const update = await client.callTool({ name: 'update_decision', arguments: {
        decisionId: original.decisionId, baseVersion: 0, status: 'CONFIRMED', conclusion: '先跑回归检查。',
      } })
      const createRule = await client.callTool({ name: 'create_rule', arguments: {
        body: '每次改动后运行回归检查。', dateFrom: null, dateTo: null, goalIds: [],
      } })
      const updateResult = update.structuredContent as {
        code: string; readBack?: { goalReached: boolean; fields: { conclusion: string; history?: { items: Array<{ channel: string; changes: Array<{ field: string; newValue: unknown }> }> } }; version: number },
      }
      const ruleResult = createRule.structuredContent as {
        code: string; readBack?: { goalReached: boolean; fields: { candidates: unknown[]; proposals: Array<{ status: string; pendingChangeId: string }> } },
      }
      const pendingId = ruleResult?.readBack?.fields.proposals[0]?.pendingChangeId
      const detail = pendingId ? (await send('GET', '/pending-changes/' + pendingId, 'read')).data : null
      return {
        decision: [updateResult?.code, updateResult?.readBack?.goalReached, updateResult?.readBack?.version,
          updateResult?.readBack?.fields.conclusion],
        decisionHistory: updateResult?.readBack?.fields.history?.items.flatMap(item =>
          item.changes.filter(change => change.field === 'CONCLUSION').map(change => [item.channel, change.newValue])),
        rule: [ruleResult?.code, ruleResult?.readBack?.goalReached, ruleResult?.readBack?.fields.candidates.length,
          detail?.status, detail?.proposedBy.channel],
      }
    })
    expect(JSON.stringify({ requests, observed }, null, 2) + '\n').toMatchSnapshot('settings-rule-decision-mcp-recovery.json')
  } finally {
    proxy.closeAllConnections()
    await new Promise<void>((resolve, reject) => proxy.close(error => error ? reject(error) : resolve()))
  }
})
