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
  const confirmation = pending + '/' + start.body.data.pendingChangeId + '/confirm'
  // 06 交付生命周期入口。这里预置暂停 / 恢复，验证审核自身的 409 与重放契约。
  const lifecycle = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    lifecycle.prepare("UPDATE goal SET status = 'PAUSED', version = version + 1 WHERE id = ?").run(goal.goalId)
  } finally {
    lifecycle.close()
  }
  const temporarilyBlocked = await send('POST', confirmation, 'start-apply', undefined, web)
  const blockedProposal = await read(pending + '/' + start.body.data.pendingChangeId, web)
  const restoredDb = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    restoredDb.prepare("UPDATE goal SET status = 'ACTIVE', version = version + 1 WHERE id = ?").run(goal.goalId)
  } finally {
    restoredDb.close()
  }
  const startApplied = await send('POST', confirmation, 'start-apply', undefined, web)
  const finish = routeApplied.phases[2].phaseId
  const compound = await send('POST', switches, 'compound', { baseVersion: 3, completePhaseIds: [next], startPhaseIds: [finish] })
  if (compound.status !== 202) throw new Error(JSON.stringify(compound))
  const compoundApplied = await send('POST', pending + '/' + compound.body.data.pendingChangeId + '/confirm', 'compound-apply', undefined, web)

  const rejectedProposed = await send('POST', switches, 'reject-propose', {
    baseVersion: 3, completePhaseIds: [finish], startPhaseIds: [],
  })
  const rejected = await send('POST', pending + '/' + rejectedProposed.body.data.pendingChangeId + '/reject',
    'reject', { reason: '还需要再练习' }, web)
  const finalGoal = await read(goalPath)
  pendingCount.push(await shell())
  const linked = await send('POST', '/tasks', 'linked', {
    name: '提交演讲', attributions: [{ goalId: goal.goalId, phaseId: next, milestoneId: milestone.milestoneId }],
  })
  if (linked.status !== 201) throw new Error(JSON.stringify(linked))
  const move = await send('POST', routes, 'move', { baseVersion: 3, edits: [
    { kind: 'REMOVE_PRECEDENCE', removePrecedence: { predecessorPhaseId: base, successorPhaseId: next } },
    { kind: 'MOVE_MILESTONE', moveMilestone: { milestoneId: milestone.milestoneId, phase: { phaseId: finish } } },
    { kind: 'REPLACE_MILESTONE_CONDITIONS', replaceMilestoneConditions: {
      milestoneId: milestone.milestoneId, conditions: [{ content: '演示成果' }],
    } },
  ] })
  if (move.status !== 202) throw new Error(JSON.stringify(move))
  const moveData = move.body.data
  const moveApplied = await send('POST', pending + '/' + moveData.pendingChangeId + '/confirm', 'move-apply', undefined, web)
  const moved = await read(goalPath)
  const tasks = await read('/tasks?goalId=' + goal.goalId)
  const linkedAfter = tasks.items.find((item: { name: string }) => item.name === '提交演讲')
  const countDb = new DatabaseSync((await service.readWorkspace()).database.path)
  // 15、16 将通过正式业务入口覆盖创建和处理。这里仅用真实表行验证聚合归类。
  let counted: number[][]
  try {
    const seed = countDb.prepare(`INSERT INTO pending_change
      (id, target_type, target_id, change_type, payload, preview, bound_versions, status, proposed_operation_id, created_at)
      SELECT ?, ?, ?, ?, '{}', '{}', '{}', 'PENDING', proposed_operation_id, created_at
      FROM pending_change WHERE id = ?`)
    seed.run(1, 'TASK', linked.body.data.taskId, 'TASK_ATTRIBUTION_CORRECTION', moveData.pendingChangeId)
    seed.run(2, 'RULE', null, 'RULE_CREATE', moveData.pendingChangeId)
    const activeCounts = await shell()
    countDb.prepare(`UPDATE pending_change SET status = 'REJECTED', resolved_at = created_at,
      resolved_operation_id = proposed_operation_id WHERE id IN (1, 2)`).run()
    counted = [activeCounts, await shell()]
  } finally {
    countDb.close()
  }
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
      routeApplied.recentHistory[0].operationType,
      routeApplied.recentHistory[0].viaPendingChange.pendingChangeId === routeChange.pendingChangeId,
      routeApplied.recentHistory[1].proposal.status],
    move: [summary(move), moveData.routeChange.affectedTaskCount, summary(moveApplied),
      moved.phases[1].predecessorPhaseIds.length, moved.milestones[0].phaseId === finish,
      moved.milestones[0].conditions[0].content, linkedAfter.attributions[0].phase.name],
    switches: [summary(start), summary(temporarilyBlocked), blockedProposal.status, blockedProposal.blockedActions,
      summary(startApplied), summary(compound), summary(compoundApplied),
      summary(rejected), rejected.body.data.rejectReason, finalGoal.phases.map((item: { name: string; status: string }) => [item.name, item.status])],
    pendingCount, counted,
  }, null, 2) + '\n').toMatchSnapshot('pending-change-http.json')
})

test('生产 SQLite 约束通过公开 HTTP 返回具体 Problem 并回滚写入', async ({ page, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const headers = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function send(method: string, path: string, key: string, data?: object) {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { ...headers, 'Idempotency-Key': key }, data,
    })
    return { status: response.status(), body: await response.json() }
  }
  const seeded = await send('POST', '/goals', 'constraint-fixture', {
    name: '原始目标',
    phases: [{ clientRef: 'phase', name: '同一阶段' }],
    milestones: [{ clientRef: 'milestone', name: '待延期', expectedDate: '2026-12-01' }],
    tasks: [{ clientRef: 'task', name: '关联任务', attribution: {} }],
  })
  if (seeded.status !== 201) throw new Error(JSON.stringify(seeded))
  const goal = seeded.body.data.goal.goal.goalId
  const milestone = seeded.body.data.goal.milestones[0].milestoneId
  const phase = seeded.body.data.goal.phases[0].phaseId
  const proposed = await send('PATCH', '/milestones/' + milestone, 'constraint-pending', {
    baseVersion: 0, expectedDate: '2026-12-07',
  })
  if (proposed.status !== 202) throw new Error(JSON.stringify(proposed))
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    // 公开写入先做领域校验。在同一条 UPDATE 上触发真实生产 DDL 的兜底约束。
    db.exec(`
      CREATE TRIGGER verify_attribution BEFORE UPDATE OF name ON goal WHEN NEW.name = '归属约束'
      BEGIN
        INSERT INTO task_goal_period (id, task_id, goal_id, valid_from_at)
        SELECT -1, task_id, goal_id, valid_from_at FROM task_goal_period WHERE goal_id = NEW.id LIMIT 1;
      END;
      CREATE TRIGGER verify_pending BEFORE UPDATE OF name ON goal WHEN NEW.name = '提议约束'
      BEGIN
        INSERT INTO pending_change (id, target_type, target_id, change_type, payload, preview, bound_versions,
          status, proposed_operation_id, created_at)
        SELECT -2, target_type, target_id, change_type, payload, preview, bound_versions, status,
          proposed_operation_id, created_at FROM pending_change WHERE target_id = ${milestone} AND status = 'PENDING';
      END;
      CREATE TRIGGER verify_graph BEFORE UPDATE OF name ON goal WHEN NEW.name = '图约束'
      BEGIN
        INSERT INTO phase_precedence (goal_id, predecessor_phase_id, successor_phase_id)
        VALUES (NEW.id, ${phase}, ${phase});
      END;
      CREATE TRIGGER verify_fk BEFORE UPDATE OF name ON goal WHEN NEW.name = '未知外键'
      BEGIN
        INSERT INTO phase_precedence (goal_id, predecessor_phase_id, successor_phase_id)
        VALUES (NEW.id, ${phase}, -9999);
      END;
    `)
  } finally {
    db.close()
  }
  const path = '/goals/' + goal
  const errors = []
  for (const [index, name] of ['归属约束', '提议约束', '图约束', '未知外键'].entries()) {
    const failure = await send('PATCH', path, 'force-constraint-' + index, { baseVersion: 0, name })
    errors.push([failure.status, failure.body.code, failure.body.graphViolation?.relation ?? null])
  }
  const stored = (await send('GET', path, 'read-after-constraints')).body.data.goal
  expect(JSON.stringify({ errors, stored: [stored.name, stored.version] }, null, 2) + '\n')
    .toMatchSnapshot('s2-constraint-problems.json')
})
