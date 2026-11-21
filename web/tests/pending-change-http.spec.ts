import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import { test } from './isolated-server'

test('打包服务按原子审核、幂等和渠道规则处理延期、路线编辑及阶段切换', async ({ page, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const send = async (method: string, path: string, key: string, data?: object, headers = mcp as Record<string, string>) => {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { ...headers, 'Idempotency-Key': key }, data,
    })
    return { status: response.status(), body: await response.json() }
  }
  const summary = (response: Awaited<ReturnType<typeof send>>) => [
    response.status, response.body.code, response.body.data?.status ?? response.body.data?.pendingChange?.status ?? null,
  ]
  const read = async (path: string, headers = mcp as Record<string, string>) => {
    const response = await send('GET', path, 'read', undefined, headers)
    if (response.status !== 200) throw new Error(JSON.stringify(response))
    return response.body.data
  }
  const shell = async () => {
    const data = await read('/app-shell', web)
    return [data.pendingGoalChangeCount, data.pendingTaskChangeCount, data.pendingRuleChangeCount]
  }
  const created = await send('POST', '/goals', 'goal', { name: '语言学习', phases: [
    { clientRef: 'base', name: '基础' }, { clientRef: 'next', name: '练习', predecessorRefs: ['base'] },
  ] })
  const goal = created.body.data.goal.goal
  const goalPath = '/goals/' + goal.goalId
  const [base, next] = created.body.data.idMappings.map((item: { id: string }) => item.id)
  const newMilestone = await send('POST', goalPath + '/milestones', 'milestone',
    { name: '演讲', phaseId: next, expectedDate: '2026-12-01' })
  if (newMilestone.status !== 201) throw new Error(JSON.stringify(newMilestone))
  const milestone = newMilestone.body.data
  const milestonePath = '/milestones/' + milestone.milestoneId
  const pending = '/pending-changes'
  const switches = goalPath + '/phase-switches'
  const routes = goalPath + '/route-changes'
  const pendingCount = [await shell()]

  const mixed = await send('PATCH', milestonePath, 'mixed', { baseVersion: 0, name: '不会写入', expectedDate: null })
  const illegalBasis = await send('PATCH', milestonePath, 'basis',
    { baseVersion: 0, expectedDate: '2026-12-08', previewBasis: null })
  const readMixed = await read(goalPath)
  const proposalStart = await send('PATCH', milestonePath, 'propose',
    { baseVersion: 0, expectedDate: '2026-12-08', aiNote: '需要多一周练习' })
  if (proposalStart.status !== 202) throw new Error(JSON.stringify(proposalStart))
  const first = proposalStart.body.data.pendingChange
  pendingCount.push(await shell())
  const duplicate = await send('PATCH', milestonePath, 'duplicate', { baseVersion: 0, expectedDate: null })
  const replacement = await send('PATCH', milestonePath, 'replace',
    { baseVersion: 0, expectedDate: null, supersedesPendingChangeId: first.pendingChangeId })
  if (replacement.status !== 202) throw new Error(JSON.stringify(replacement))
  const proposed = replacement.body.data.pendingChange
  const proposalPath = pending + '/' + proposed.pendingChangeId
  pendingCount.push(await shell())
  const webDetail = await read(proposalPath, web)
  const mcpDetail = await read(proposalPath)
  const webList = await read(pending + '?goalId=' + goal.goalId, web)
  const mcpList = await read(pending + '?goalId=' + goal.goalId)
  const old = await read(pending + '/' + first.pendingChangeId)
  const channel = await Promise.all([
    send('POST', proposalPath + '/confirm', 'mcp-confirm'),
    send('POST', proposalPath + '/reject', 'mcp-reject', { reason: null }),
    send('POST', proposalPath + '/revalidate', 'mcp-revalidate'),
    send('POST', switches, 'web-switch', { baseVersion: 0, startPhaseIds: [base], completePhaseIds: [] }, web),
    send('POST', routes, 'web-route', { baseVersion: 0, edits: [] }, web),
  ])
  await send('PATCH', milestonePath + '/info', 'edit', { baseVersion: 0, name: '首次演讲' }, web)
  const stale = await read(proposalPath, web)
  const invalid = await send('POST', proposalPath + '/confirm', 'confirm-stale', undefined, web)
  const replay = await send('POST', proposalPath + '/confirm', 'confirm-stale', undefined, web)
  const resolved = await send('POST', proposalPath + '/confirm', 'already-resolved', undefined, web)
  pendingCount.push(await shell())
  const milestoneAfter = (await read(goalPath)).milestones[0]
  const recheckProposed = await send('PATCH', milestonePath, 'propose-recheck', { baseVersion: 1, expectedDate: '2026-12-03' })
  const recheckPath = pending + '/' + recheckProposed.body.data.pendingChange.pendingChangeId + '/revalidate'
  const recheckPending = await send('POST', recheckPath, 'recheck-pending', undefined, web)
  await send('PATCH', milestonePath + '/info', 'edit-again', { baseVersion: 1, description: '新的练习安排' }, web)
  const recheckInvalid = await send('POST', recheckPath, 'recheck-invalid', undefined, web)

  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  const audit = db.prepare(`SELECT p.status, p.invalid_reason, o.operation_type, o.channel,
    count(i.idempotency_key) AS idempotentWrites
    FROM pending_change p JOIN operation_record o ON o.id = p.resolved_operation_id
    JOIN idempotency_record i ON i.operation_id = o.id WHERE p.id = ?`).get(proposed.pendingChangeId)
  db.prepare("UPDATE phase SET status = 'CANCELLED' WHERE id = ?").run(base)
  db.close()

  const block = await send('POST', switches, 'blocked', { baseVersion: 0, completePhaseIds: [], startPhaseIds: [next] })
  const cycle = await send('POST', routes, 'cycle', { baseVersion: 0, edits: [
    { kind: 'ADD_PRECEDENCE', addPrecedence: { predecessor: { phaseId: next }, successor: { phaseId: base } } },
  ] })
  const cancel = { kind: 'CANCEL_PHASE', cancelPhase: { phaseId: base } }
  const route = await send('POST', routes, 'change', { baseVersion: 0, edits: [cancel,
    { kind: 'ADD_PHASE', addPhase: { clientRef: 'finish', name: '复习' } },
    { kind: 'ADD_PRECEDENCE', addPrecedence: { predecessor: { phaseId: next }, successor: { clientRef: 'finish' } } },
  ] })
  if (route.status !== 202) throw new Error(JSON.stringify(route))
  const routeChange = route.body.data
  pendingCount.push(await shell())
  const applied = await send('POST', pending + '/' + routeChange.pendingChangeId + '/confirm', 'apply', undefined, web)
  const routeApplied = await read(goalPath)
  const start = await send('POST', switches, 'start', { baseVersion: 1, completePhaseIds: [], startPhaseIds: [next] })
  if (start.status !== 202) throw new Error(JSON.stringify(start))
  const startApplied = await send('POST', pending + '/' + start.body.data.pendingChangeId + '/confirm', 'start-apply', undefined, web)
  const finish = routeApplied.phases[2].phaseId
  const compound = await send('POST', switches, 'compound', { baseVersion: 1, completePhaseIds: [next], startPhaseIds: [finish] })
  if (compound.status !== 202) throw new Error(JSON.stringify(compound))
  const compoundApplied = await send('POST', pending + '/' + compound.body.data.pendingChangeId + '/confirm', 'compound-apply', undefined, web)

  const rejectedProposed = await send('POST', switches, 'reject-propose', {
    baseVersion: 1, completePhaseIds: [finish], startPhaseIds: [],
  })
  const rejected = await send('POST', pending + '/' + rejectedProposed.body.data.pendingChangeId + '/reject',
    'reject', { reason: '还需要再练习' }, web)
  const finalGoal = await read(goalPath)
  pendingCount.push(await shell())
  expect(JSON.stringify({
    postpone: [summary(mixed), summary(illegalBasis), readMixed.milestones[0].name, readMixed.pendingChanges.length,
      summary(proposalStart), summary(duplicate), duplicate.body.existingPendingChangeId === first.pendingChangeId,
      summary(replacement), old.status, old.supersededById === proposed.pendingChangeId, proposed.supersedesId === first.pendingChangeId],
    projections: [webDetail.allowedActions, mcpDetail.allowedActions, webList.total, mcpList.total,
      webDetail.milestonePostpone.fromDate, webDetail.milestonePostpone.toDate, webDetail.aiNote],
    channel: channel.map(summary),
    stale: [stale.possiblyStale, summary(invalid), invalid.body.data?.invalidReason, summary(replay),
      JSON.stringify(replay) === JSON.stringify(invalid), summary(resolved), milestoneAfter.expectedDate, milestoneAfter.version, audit],
    revalidate: [summary(recheckPending), summary(recheckInvalid)],
    route: [summary(block), summary(cycle), summary(route),
      routeChange.routeChange.successorImpacts.map((item: { phase: { name: string }; unblockedBy: { name: string }[] }) =>
        [item.phase.name, item.unblockedBy.map(phase => phase.name)]),
      summary(applied), routeApplied.goal.version, routeApplied.phases[0].skipped,
      routeApplied.recentHistory[0].operationType],
    switches: [summary(start), summary(startApplied), summary(compound), summary(compoundApplied),
      summary(rejected), rejected.body.data.rejectReason, finalGoal.phases.map((item: { name: string; status: string }) => [item.name, item.status])],
    pendingCount,
  }, null, 2) + '\n').toMatchSnapshot('pending-change-http.json')
})
