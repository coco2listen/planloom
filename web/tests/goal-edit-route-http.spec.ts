import { DatabaseSync } from 'node:sqlite'
import { expect, type APIResponse } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'

test('普通路线写入保持结构边界、共享版本并按渠道校验 DTO', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const invalid = { Authorization: 'Bearer invalid' }
  const response = (method: string, path: string, key: string, data: object, headers: Record<string, string> = mcp) =>
    page.request.fetch(service.url + '/api' + path, { method, headers: { ...headers, 'Idempotency-Key': key }, data })
  const read = async (result: APIResponse) => {
    const body = await result.json()
    if (!body.data) throw new Error(JSON.stringify(body))
    return body.data
  }
  const problem = async (result: APIResponse) => {
    const body = await result.json()
    return [result.status(), body.code, result.headers()['www-authenticate'] ?? null]
  }
  const created = await read(await response('POST', '/goals', 'goal', { name: '语言学习',
    phases: [{ clientRef: 'foundation', name: '基础' }],
  }))
  const goalPath = '/goals/' + created.goal.goal.goalId
  const initialId = created.idMappings[0].id
  const append = { baseVersion: 0, name: '实践', predecessorPhaseIds: [initialId],
    exitConditions: [{ content: '提交练习' }] }
  const phaseResponse = await response('POST', goalPath + '/phases', 'phase', append)
  const phase = await read(phaseResponse)
  const phasePath = '/phases/' + phase.phaseId
  const appendReplay = await read(await response('POST', goalPath + '/phases', 'phase', append))
  const milestoneResponse = await response('POST', goalPath + '/milestones', 'milestone', {
    phaseId: phase.phaseId, name: '演讲', expectedDate: '2026-12-01', conditions: [{ content: '当众演示' }],
  })
  const milestone = await read(milestoneResponse)
  const milestonePath = '/milestones/' + milestone.milestoneId
  const mcpPhase = await read(await response('PATCH', phasePath, 'phase-mcp', { baseVersion: 0, name: '课堂实践',
    exitConditions: [{ content: '完成演讲', referencedMilestoneId: milestone.milestoneId }] }))
  const webPhase = await read(await response('PATCH', phasePath + '/info', 'phase-web', { description: '每周两次' }, web))
  const phaseLater = await read(await response('PATCH', phasePath + '/info', 'phase-later', { name: '线下实践' }, web))
  const mcpMilestone = (await read(await response('PATCH', milestonePath, 'milestone-mcp', {
    baseVersion: 0, expectedDate: '2026-11-30', conditions: [{ content: '独立演示' }],
  }))).milestone
  const webMilestone = await read(await response('PATCH', milestonePath + '/info', 'milestone-web', {
    name: '首次演讲', description: '在课堂上',
  }, web))
  const postpone = await response('PATCH', milestonePath, 'postpone', { baseVersion: 2, name: '不应写入', expectedDate: null })
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    // 阶段切换属于后续工单。预置状态以验证正式普通写入的边界。
    db.prepare("UPDATE phase SET status = 'IN_PROGRESS' WHERE id = ?").run(phase.phaseId)
    const boundary = await response('PATCH', phasePath, 'boundary', { baseVersion: 2, name: '不应写入', exitConditions: [] })
    const milestoneBoundary = await response('PATCH', milestonePath, 'milestone-boundary', { baseVersion: 2,
      name: '不应写入', conditions: [] })
    const cases: [string, string, object, Record<string, string>][] = [
      ['POST', goalPath + '/phases', append, web],
      ['PATCH', phasePath, { baseVersion: 2, name: '拒绝' }, web],
      ['PATCH', phasePath + '/info', { baseVersion: 2, name: '拒绝' }, mcp],
      ['POST', goalPath + '/milestones', { name: '拒绝' }, web],
      ['PATCH', milestonePath, { baseVersion: 2, name: '拒绝' }, web],
      ['PATCH', milestonePath + '/info', { baseVersion: 2, name: '拒绝' }, mcp],
      ['PATCH', goalPath, { baseVersion: 1, name: '拒绝', aiNote: '越权' }, web],
      ['PATCH', goalPath, { baseVersion: 1, name: '拒绝', supersedesPendingChangeId: '1' }, web],
      ['PATCH', phasePath + '/info', { baseVersion: 2, exitConditions: [] }, web],
      ['PATCH', milestonePath + '/info', { baseVersion: 2, expectedDate: null }, web],
      ['PATCH', phasePath, { baseVersion: 2, predecessorPhaseIds: [] }, mcp],
      ['PATCH', phasePath, { baseVersion: 2, status: 'CANCELLED' }, mcp],
      ['PATCH', phasePath, { baseVersion: 2, exitConditions: null }, mcp],
      ['PATCH', milestonePath + '/info', { baseVersion: 2, name: null }, web],
      ['POST', goalPath + '/phases', { ...append, predecessorPhaseIds: null }, mcp],
      ['POST', goalPath + '/milestones', { name: '拒绝', expectedDate: null }, mcp],
      ['PATCH', goalPath, { baseVersion: 1, priority: null }, web],
    ]
    const errors = []
    for (const [index, [method, path, data, headers]] of cases.entries()) {
      errors.push(await problem(await response(method, path, 'matrix-' + index, data, headers)))
    }
    const authentication = []
    for (const [index, [method, path, data]] of [...cases.slice(0, 6), ['PATCH', goalPath, { baseVersion: 1, name: '拒绝' }]].entries()) {
      authentication.push(await problem(await response(String(method), String(path), 'invalid-' + index, data as object, invalid)))
    }
    const goal = await read(await request.get(service.url + '/api' + goalPath, { headers: mcp }))
    const revisions = db.prepare(`SELECT o.operation_type AS operation, o.channel, f.entity_type AS entity,
      f.entity_version AS version, group_concat(f.field_name, ',') AS fields
      FROM (SELECT * FROM field_revision ORDER BY field_name) f JOIN operation_record o ON o.id = f.operation_id
      WHERE o.operation_type IN ('CREATE_PHASE','UPDATE_PHASE','UPDATE_PHASE_INFO','CREATE_MILESTONE','UPDATE_MILESTONE','UPDATE_MILESTONE_INFO')
      GROUP BY o.id, f.entity_type, f.entity_version ORDER BY o.id, f.entity_type, f.entity_version`).all()
    const fields = (item: { name: string; description: string; version: number }) => [item.name, item.description, item.version]
    const observeBoundary = async (result: APIResponse) => {
      const body = await result.json()
      return [result.status(), body.code, body.routeChangeFields]
    }
    const observed = {
      created: [phaseResponse.status(), milestoneResponse.status(), appendReplay.phaseId === phase.phaseId],
      phase: [fields(mcpPhase), fields(webPhase), fields(phaseLater)],
      milestone: [fields(mcpMilestone), fields(webMilestone), webMilestone.expectedDate],
      boundary: [await observeBoundary(boundary), await observeBoundary(milestoneBoundary), await problem(postpone)],
      goal: { version: goal.goal.version, phases: goal.phases.map(fields), milestones: goal.milestones.map(fields),
        predecessor: goal.phases[1].predecessorPhaseIds[0] === initialId, evidenceLink:
          goal.phases[1].exitConditions[0].referencedMilestone.id === milestone.milestoneId },
      revisions, errors, authentication,
    }
    expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-edit-route-http.json')
  } finally {
    db.close()
  }
})

test('里程碑按最新日期生成延期审批，历史保留提前与批准的来源', async ({ page, service }) => {
  const { createGoal, request, data } = await goalTestSession(page, service)
  const created = await createGoal({
    name: '交付演练', milestones: [{ clientRef: 'demo', name: '完成演示', expectedDate: '2026-12-20' }],
  })
  const goalId = created.goal.goal.goalId
  const milestoneId = created.idMappings[0].id
  const observed = await withGoalMcp(service.home, async call => {
    const firstRead = await call('get_goal_detail', { goalId })
    const first = firstRead.milestones[0]
    const advance = await call('update_milestone', { milestoneId, baseVersion: first.version, expectedDate: '2026-12-10' })
    const args = {
      milestoneId, baseVersion: first.version, expectedDate: '2026-12-15',
      requestId: 'dfb19744-d07e-4d63-a540-fc84422b9625',
    }
    const proposed = await call('update_milestone', args)
    const pending = proposed.pendingChange
    const before = await data('GET', '/goals/' + goalId)
    const confirmed = await request('POST', '/pending-changes/' + pending.pendingChangeId + '/confirm')
    const replay = await call('update_milestone', args)
    const after = await data('GET', '/goals/' + goalId)
    const history = await data('GET', '/history/GOAL/' + goalId)
    return {
      initial: first.expectedDate, advanced: [advance.outcome, advance.milestone.expectedDate],
      proposed: [proposed.outcome, pending.changeType, pending.milestonePostpone.fromDate, pending.milestonePostpone.toDate],
      before: before.milestones[0].expectedDate,
      confirmed: [confirmed.status, confirmed.body.data?.status], after: after.milestones[0].expectedDate,
      replay: [Boolean(proposed.operationId) && proposed.operationId === replay.operationId,
        pending.pendingChangeId === replay.pendingChange.pendingChangeId],
      history: history.items.map((entry: { channel: string; changes: { field: string; oldValue: unknown; newValue: unknown }[] }) =>
        [entry.channel, ...entry.changes.filter(field => field.field === 'EXPECTED_DATE').map(field => [field.oldValue, field.newValue])]),
    }
  })
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('milestone-latest-date-approval.json')
})
