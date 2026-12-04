import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

async function connect(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> }) {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const send = async (method: string, path: string, key: string | null, data?: object, headers: Record<string, string> = mcp) => {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: key === null ? headers : { ...headers, 'Idempotency-Key': key }, data,
    })
    const contentType = response.headers()['content-type'] ?? ''
    return { status: response.status(), data: contentType.includes('json') ? await response.json() : {} }
  }
  const read = async (path: string, headers: Record<string, string> = mcp) => {
    const response = await send('GET', path, 'read', undefined, headers)
    if (response.status !== 200) throw new Error(JSON.stringify(response))
    return response.data.data
  }
  const goal = async (name: string) => {
    const response = await send('POST', '/goals', 'goal-' + encodeURIComponent(name), { name })
    if (response.status !== 201) throw new Error(JSON.stringify(response))
    return response.data.data.goal.goal.goalId as string
  }
  const confirm = (id: string, key: string) => send('POST', '/pending-changes/' + id + '/confirm', key, undefined, web)
  return { send, read, goal, confirm, web }
}

test('长期规则在 Web 确认后才进入规划匹配', async ({ page, service }) => {
  const { send, web } = await connect(page, service)
  const input = { body: '在上午完成最重要的任务。', goalIds: [], dateFrom: null, dateTo: null, aiNote: '验证长期规划习惯' }
  const create = await send('POST', '/rules', 'long', input)
  const early = await send('GET', '/rules?date=2026-11-19', 'list')
  const pending = create.data.data?.pendingChange
  const countBefore = await send('GET', '/app-shell', 'count', undefined, web)
  const confirm = pending && await send('POST', '/pending-changes/' + pending.pendingChangeId + '/confirm', 'confirm', undefined, web)
  const latest = await send('GET', '/rules?date=2026-11-19', 'list')
  const countAfter = await send('GET', '/app-shell', 'count', undefined, web)
  const rule = latest.data.data?.items[0]
  const rejected = await send('POST', '/rules', 'web-create', input, web)
  const observed = {
    create: [create.status, create.data.code, pending?.target.id, pending?.target.name],
    early: [early.status, early.data.data?.items.length, early.data.data?.newRuleProposals.length, countBefore.data.data?.pendingRuleChangeCount],
    confirm: [confirm?.status, confirm?.data.data?.status, confirm?.data.data?.target.id === rule?.ruleId && Boolean(rule)],
    latest: [latest.status, rule?.body, rule?.version, rule?.lastChangeViaProposal, countAfter.data.data?.pendingRuleChangeCount],
    webCreate: [rejected.status, rejected.data.code],
  }
  expect(JSON.stringify(observed, null, 2)).toMatchSnapshot('rule-create.json')
})

test('规则的日期、目标交集、启停状态和字段修订均来自正式入口', async ({ page, service }) => {
  const { send, read, goal, confirm, web } = await connect(page, service)
  const java = await goal('Java 后端')
  const database = await goal('数据库专项')
  const devops = await goal('DevOps')
  async function create(key: string, body: string, goalIds: string[], from: string, to: string) {
    const result = await send('POST', '/rules', key, { body, goalIds, dateFrom: from, dateTo: to })
    if (result.status !== 201) throw new Error(JSON.stringify(result))
    return result.data.data.rule
  }

  const current = await create('temporary', '分配专项实践', [java, database], '2026-11-19', '2026-11-21')
  await create('expired', '复习已过期', [], '2026-11-15', '2026-11-18')
  await create('disabled', '已停用候选', [], '2026-11-19', '2026-11-19')
  const disabledRule = (await read('/rules')).items.find((item: { body: string }) => item.body === '已停用候选')
  const disabledPath = '/rules/' + disabledRule.ruleId
  const makeDisable = await send('POST', disabledPath + '/disable/preview', 'preview', { baseVersion: 0 }, web)
  const disabled = await send('POST', disabledPath + '/disable', 'disable', {
    baseVersion: 0, previewBasis: makeDisable.data.data?.previewBasis,
  }, web)
  const matches = async (date: string, ids: string[] = []) => {
    const query = new URLSearchParams({ date })
    ids.forEach(id => query.append('goalIds', id))
    const data = await read('/rules?' + query)
    return { names: data.items.map((item: { body: string }) => item.body), counts: data.statusCounts }
  }
  const range = {
    first: await matches('2026-11-19', [java, database]),
    last: (await matches('2026-11-21', [database])).names,
    outside: (await matches('2026-11-22')).names,
    notShared: (await matches('2026-11-19', [devops])).names,
    history: (await matches('2026-11-18')).names,
  }
  const path = '/rules/' + current.ruleId
  const scope = { baseVersion: 0, goalIds: [java], dateFrom: null, dateTo: null }
  const scopePreview = await send('POST', path + '/scope/preview', 'preview', scope, web)
  const oldPreview = await send('PUT', path + '/scope', 'stale', { ...scope, previewBasis: 'pv1:' + '0'.repeat(64) }, web)
  const changedScope = await send('PUT', path + '/scope', 'scope', {
    ...scope, previewBasis: scopePreview.data.data?.previewBasis,
  }, web)
  const edit = await send('PATCH', path, 'edit', { baseVersion: 0, body: '安排项目实践' }, web)
  const later = await send('PATCH', path, 'later', { body: '安排复习实践' })
  if (later.status !== 200) throw new Error(JSON.stringify(later))
  const newScope = await send('PUT', path + '/scope', 'scope-mcp', { ...scope, baseVersion: 3, goalIds: [database] })
  const pending = newScope.data.data?.pendingChange
  const appliedScope = pending && await confirm(pending.pendingChangeId, 'scope-review')
  const disable = await send('POST', path + '/disable', 'disable-mcp', { baseVersion: 4 })
  const disabledOnReview = disable.data.data?.pendingChange && await confirm(disable.data.data.pendingChange.pendingChangeId, 'disable-review')
  const enable = await send('POST', path + '/enable', 'enable-mcp', { baseVersion: 5 })
  const enabledOnReview = enable.data.data?.pendingChange && await confirm(enable.data.data.pendingChange.pendingChangeId, 'enable-review')
  const after = (await read('/rules?date=2026-11-21&goalIds=' + database)).items[0]
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  const history = db.prepare(`SELECT entity_version AS version, field_name AS field, old_value AS previous, new_value AS current
    FROM field_revision WHERE entity_type='RULE' AND entity_id=? AND field_name='body' ORDER BY entity_version`).all(current.ruleId)
  db.close()

  const brief = (response?: Awaited<ReturnType<typeof send>>) => response && [response.status, response.data.code,
    response.data.data?.pendingChange?.changeType ?? response.data.data?.status ?? response.data.data?.rule?.status ?? null]
  const observed = {
    range,
    disabled: brief(disabled),
    scopePreview: [scopePreview.status, scopePreview.data.data?.before.kind, scopePreview.data.data?.after.kind,
      scopePreview.data.data?.removedGoals[0]?.name],
    outdated: brief(oldPreview),
    scope: brief(changedScope),
    edit: [edit.status, edit.data.data?.version, edit.data.data?.body, edit.data.data?.lastChange.channel],
    later: [later.status, later.data.data?.version, later.data.data?.body, later.data.data?.lastChange.channel],
    proposals: [brief(newScope), brief(appliedScope), brief(disable), brief(disabledOnReview), brief(enable), brief(enabledOnReview)],
    after: [after?.version, after?.body, after?.scope.goals.map(({ goal }: { goal: { name: string } }) => goal.name),
      after?.lastChangeViaProposal],
    history,
  }
  expect(JSON.stringify(observed, null, 2)).toMatchSnapshot('rule-lifecycle.json')
})

test('范围清空的规则仅可带新目标恢复，提议不会成为生效版本', async ({ page, service }) => {
  const { send, read, goal, web } = await connect(page, service)
  const target = await goal('新的实践目标')
  const temporary = await send('POST', '/rules', 'existing', {
    body: '每周安排两次实践', goalIds: [target], dateFrom: '2026-11-19', dateTo: '2026-11-30',
  })
  const ruleId = temporary.data.data.rule.ruleId
  const path = '/rules/' + ruleId
  // S5 实现永久删除目标。此处预置删除后的合法规则状态，再从正式入口恢复。
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  db.exec('BEGIN IMMEDIATE')
  db.prepare("DELETE FROM rule_goal WHERE rule_id=?").run(ruleId)
  db.prepare("UPDATE rule SET status='DISABLED', disabled_reason='GOAL_SCOPE_EMPTIED', version=version+1 WHERE id=?").run(ruleId)
  db.exec('COMMIT')
  const pageBefore = (await read('/rules?includeDisabled=true', web)).items[0]
  const planBefore = await read('/rules?date=2026-11-19')
  const missing = await send('POST', path + '/enable/preview', 'missing', { baseVersion: 1 }, web)
  const input = { baseVersion: 1, goalIds: [target] }
  const preview = await send('POST', path + '/enable/preview', 'preview', input, web)
  const restored = await send('POST', path + '/enable', 'restore', {
    ...input, previewBasis: preview.data.data?.previewBasis,
  }, web)
  const proposal = await send('PUT', path + '/scope', 'next', {
    baseVersion: 2, goalIds: [], dateFrom: null, dateTo: null,
  })
  const planning = (await read('/rules?date=2026-11-19')).items[0]
  const current = db.prepare(`SELECT entity_version AS version, o.operation_type AS operation
    FROM field_revision f JOIN operation_record o ON o.id = f.operation_id
    WHERE f.entity_type='RULE' AND f.entity_id=? AND f.field_name IN ('scope','body')
    ORDER BY f.entity_version DESC LIMIT 1`).get(ruleId)
  db.close()
  expect(JSON.stringify({
    before: [pageBefore.status, pageBefore.scope.kind, pageBefore.disabledReason, planBefore.items.length],
    refused: [missing.status, missing.data.code],
    restored: [restored.status, restored.data.data?.rule.scope.kind, restored.data.data?.rule.scope.goals[0]?.goal.name],
    nextProposal: [proposal.status, proposal.data.data?.pendingChange?.status],
    matched: [planning?.version, planning?.status, planning?.scope.kind],
    current,
  }, null, 2)).toMatchSnapshot('rule-empty-scope.json')
})

test('规则 operation 区分认证、渠道与重大操作必填字段', async ({ page, service }) => {
  const { send, web } = await connect(page, service)
  const temporary = { body: '只在当日应用', goalIds: [], dateFrom: '2026-11-19', dateTo: '2026-11-19' }
  const created = await send('POST', '/rules', 'create', temporary)
  const path = '/rules/' + created.data.data.rule.ruleId
  const versioned = { baseVersion: 0 }
  const scope = { ...versioned, goalIds: [], dateFrom: null, dateTo: null }
  const calls = [
    ['GET', '/rules', undefined], ['POST', '/rules', temporary], ['PATCH', path, { ...versioned, body: '编辑' }],
    ['POST', path + '/scope/preview', scope], ['PUT', path + '/scope', scope],
    ['POST', path + '/disable/preview', versioned], ['POST', path + '/disable', versioned],
    ['POST', path + '/enable/preview', versioned], ['POST', path + '/enable', versioned],
  ] as const
  const auth = await Promise.all(calls.map(async ([method, requestPath, data], index) => {
    const result = await send(method, requestPath, 'bad-' + index, data, { Authorization: 'Bearer invalid' })
    return [result.status, result.data.code]
  }))
  const previewMcp = await Promise.all(calls.filter(([, uri]) => uri.endsWith('/preview')).map(async ([method, uri, data], index) => {
    const result = await send(method, uri, 'mcp-preview-' + index, data)
    return [result.status, result.data.code]
  }))
  const mixed = await Promise.all([
    send('PUT', path + '/scope', 'null-preview', { ...scope, previewBasis: null }),
    send('PUT', path + '/scope', 'no-preview', scope, web),
    send('POST', path + '/disable', 'null-note', { ...versioned, aiNote: null, previewBasis: 'pv1:' + '0'.repeat(64) }, web),
    send('GET', '/rules?date=2026-11-19&includeDisabled=false', 'mixed-read'),
    send('GET', '/rules?goalIds=1', 'missing-date'),
  ])
  expect(JSON.stringify({ auth, previewMcp, mixed: mixed.map(result => [result.status, result.data.code]) }, null, 2))
    .toMatchSnapshot('rule-channels.json')
})

test('新规则提议独立取代，读取当前引用并对相关目标状态重新校验', async ({ page, service }) => {
  const { send, read, goal, confirm, web } = await connect(page, service)
  const target = await goal('目标原名')
  const targetPath = '/goals/' + target
  const create = async (key: string, body: string, goalIds: string[], supersedesPendingChangeId?: string) => {
    const result = await send('POST', '/rules', key, { body, goalIds, dateFrom: null, dateTo: null, supersedesPendingChangeId })
    if (result.status !== 202) throw new Error(JSON.stringify(result))
    return result.data.data.pendingChange
  }
  const first = await create('first', '旧提议', [target])
  const independent = await create('independent', '独立提议', [])
  const replacement = await create('replacement', '更新后的提议', [target], first.pendingChangeId)
  const readProposal = (id: string) => read('/pending-changes/' + id, web)
  const replaced = await readProposal(first.pendingChangeId)
  const before = await read('/app-shell', web)
  const renamed = await send('PATCH', targetPath, 'rename', { baseVersion: 0, name: '目标新名' }, web)
  if (renamed.status !== 200) throw new Error(JSON.stringify(renamed))
  const reference = await readProposal(replacement.pendingChangeId)
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  const persisted = db.prepare("SELECT json_extract(preview, '$.ruleCreate.scope.goals[0].goal.name') AS name FROM pending_change WHERE id=?")
    .get(replacement.pendingChangeId)
  db.close()
  const preview = await send('POST', targetPath + '/cancel/preview', 'cancel-preview', { baseVersion: 1 }, web)
  const cancelled = await send('POST', targetPath + '/cancel', 'cancel', {
    baseVersion: 1, previewBasis: preview.data.data?.previewBasis,
  }, web)
  if (cancelled.status !== 200) throw new Error(JSON.stringify(cancelled))
  const stale = await readProposal(replacement.pendingChangeId)
  const invalid = await confirm(replacement.pendingChangeId, 'confirm')
  const ignored = await readProposal(independent.pendingChangeId)
  const after = await read('/app-shell', web)
  const plan = await read('/rules?date=2026-11-19')
  expect(JSON.stringify({
    replaced: [replaced.status, replaced.supersededById === replacement.pendingChangeId, before.pendingRuleChangeCount],
    renamed: [reference.possiblyStale, reference.ruleCreate.scope.goals[0].goal.name, persisted?.name],
    stale: stale.possiblyStale,
    confirm: [invalid.status, invalid.data.data?.status, invalid.data.data?.target.id],
    independent: [ignored.status, after.pendingRuleChangeCount, plan.total],
  }, null, 2)).toMatchSnapshot('rule-proposal-revalidation.json')
})

test('无键规则提议和审核保留业务历史，旧写入可继续重放', async ({ page, service }) => {
  const { send, read, web } = await connect(page, service)
  const input = { body: '先复习原有内容', goalIds: [], dateFrom: null, dateTo: null }
  const proposed = await send('POST', '/rules', null, input)
  if (proposed.status !== 202) throw new Error(JSON.stringify(proposed))
  const pending = proposed.data.data.pendingChange
  const pendingPath = '/pending-changes/' + pending.pendingChangeId
  const before = await read(pendingPath)
  const denied = await send('POST', pendingPath + '/confirm', null)
  const applied = await send('POST', pendingPath + '/confirm', null, undefined, web)
  if (applied.status !== 200) throw new Error(JSON.stringify(applied))
  const rule = (await read('/rules')).items[0]
  const path = '/rules/' + rule.ruleId
  const body = { body: '优先完成当天复习' }
  const changed = await send('PATCH', path, 'edit-rule', body)
  const replay = await send('PATCH', path, 'edit-rule', body)
  const reused = await send('PATCH', path, 'edit-rule', { body: '另一项改动' })
  const after = await read(pendingPath)
  const current = (await read('/rules')).items[0]
  const history = await read('/history/RULE/' + rule.ruleId)
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  const metadata = db.prepare(`SELECT o.channel, count(i.operation_id) AS legacy_rows
    FROM operation_record o LEFT JOIN idempotency_record i ON o.id = i.operation_id
    WHERE o.id IN (?, ?) GROUP BY o.channel ORDER BY o.channel`)
    .all(after.proposedOperationId, after.resolvedOperationId)
  db.close()
  expect(JSON.stringify({
    pending: before.status, denied: denied.status, applied: after.status,
    fromProposal: history.items.some((item: { operationId: string; viaPendingChange?: { pendingChangeId: string } }) =>
      item.operationId === after.resolvedOperationId && item.viaPendingChange?.pendingChangeId === after.pendingChangeId),
    approvalTarget: after.target.id === rule.ruleId,
    observed: [rule.body, rule.version, current.body, current.version],
    old: [changed.status, replay.status, reused.status],
    metadata,
  }, null, 2)).toMatchSnapshot('rule-approval-keyless.json')
})
