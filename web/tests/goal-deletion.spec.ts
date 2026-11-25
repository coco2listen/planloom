import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { expect } from '@playwright/test';
import type { DeletionBlocker } from '../src/features/goal/api/route-deletion';
import { goalTestSession } from './goal-detail-fixture';
import { prepareWorkspace, test } from './isolated-server'

test('预览与永久删除使用同一依据并清理关联结构、保留无内容历史', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
  async function send(method: string, path: string, data?: object, headers: Record<string, string> = web, key = randomUUID()) {
    const response = await page.request.fetch(service.url + '/api/' + path, {
      method, headers: { ...headers, 'Idempotency-Key': key }, data,
    });
    return { status: response.status(), body: await response.json() };
  }
  async function ok(request: ReturnType<typeof send>) {
    const response = await request;
    if (response.status >= 300) throw new Error(JSON.stringify(response));
    return response.body.data;
  }
  const creation = await ok(send('POST', 'goals', {
    name: '交付', phases: [
      { clientRef: 'removed', name: '旧阶段', exitConditions: [{ content: '应删退出条件' }] },
      { clientRef: 'next', name: '后继', predecessorRefs: ['removed'],
        exitConditions: [{ content: '验收所属里程碑', referencedMilestoneRef: 'owned' }] },
    ], milestones: [
      { clientRef: 'removedMilestone', name: '应删里程碑', expectedDate: '2026-12-01', conditions: [{ content: '应删成果条件' }] },
      { clientRef: 'owned', name: '仍归入后继', phaseRef: 'next', conditions: [{ content: '将退役的条件' }] },
    ],
  }, mcp));
  const [phase, next] = creation.goal.phases;
  const [milestone, owned] = creation.goal.milestones;
  const goalPath = 'goals/' + creation.goal.goal.goalId;
  const phasePath = 'phases/' + phase.phaseId;
  const nextPath = 'phases/' + next.phaseId;
  const milestonePath = 'milestones/' + milestone.milestoneId;
  const infoKey = randomUUID();
  const info = { baseVersion: 0, name: '新阶段' };
  await ok(send('PATCH', phasePath + '/info', info, web, infoKey));
  const preview = (path: string) => ok(send('POST', path + '/deletion-preview'));
  const before = await preview(phasePath);
  const decision = await ok(send('POST', 'decisions', {
    question: '应删里程碑的安排', conclusion: '先完成旧阶段。', status: 'CONFIRMED',
    links: [{ targetType: 'PHASE', targetId: phase.phaseId }, { targetType: 'MILESTONE', targetId: milestone.milestoneId }],
  }, mcp));
  const deletePath = (path: string, version: number, basis: string) =>
    path + '?' + new URLSearchParams({ baseVersion: String(version), previewBasis: basis });
  const responsePair = (response: { status: number; body: { code: string } }) => [response.status, response.body.code];
  const stale = await send('DELETE', deletePath(phasePath, 1, before.previewBasis));
  const route = await ok(send('POST', goalPath + '/route-changes', {
    baseVersion: 0, edits: [{ kind: 'REMOVE_PRECEDENCE', removePrecedence: {
      predecessorPhaseId: phase.phaseId, successorPhaseId: next.phaseId,
    } }],
  }, mcp));
  const routePath = 'pending-changes/' + route.pendingChangeId;
  const pendingPhase = await preview(phasePath);
  const pendingPhaseDelete = await send('DELETE', deletePath(phasePath, 1, pendingPhase.previewBasis));
  const pendingFirst = { baseVersion: 0, expectedDate: '2026-12-10', aiNote: '延期一次' };
  const proposalKey = randomUUID();
  const postpone = (payload: typeof pendingFirst & { supersedesPendingChangeId?: string }, key = randomUUID()) => send('PATCH', milestonePath, payload, mcp, key);
  const p1 = (await ok(postpone(pendingFirst, proposalKey))).pendingChange;
  const p2 = (await ok(postpone({ ...pendingFirst, expectedDate: '2026-12-20',
    supersedesPendingChangeId: p1.pendingChangeId }))).pendingChange;
  const pendingMilestone = await preview(milestonePath);
  const pendingMilestoneDelete = await send('DELETE', deletePath(milestonePath, 0, pendingMilestone.previewBasis));
  const terminalPath = 'pending-changes/' + p2.pendingChangeId;
  await ok(send('POST', terminalPath + '/reject', { reason: '不延期' }));
  await ok(send('POST', routePath + '/reject', { reason: '不调整先后' }));

  const retiredPath = 'outcome-conditions/' + owned.conditions[0].conditionId + '/evidence';
  await ok(send('PUT', retiredPath, { baseVersion: 0, content: '曾记录的证明' }));
  await ok(send('POST', retiredPath + '/withdraw', { baseVersion: 1 }));
  await ok(send('PATCH', 'milestones/' + owned.milestoneId, {
    baseVersion: 0, conditions: [{ content: '现在的条件' }],
  }, mcp));
  const protectedMilestone = await preview('milestones/' + owned.milestoneId);
  const detailBefore = await ok(send('GET', goalPath));
  const blocked = await preview(nextPath);
  const refused = await send('DELETE', deletePath(nextPath, 0, blocked.previewBasis));
  const after = await preview(phasePath);
  const ms = await preview(milestonePath);
  const operation = deletePath(phasePath, 1, after.previewBasis);
  const key = randomUUID();
  const first = await send('DELETE', operation, undefined, web, key);
  const repeat = await send('DELETE', operation, undefined, web, key);
  const writeReplay = await send('PATCH', phasePath + '/info', info, web, infoKey);
  const milestoneDeletion = deletePath(milestonePath, 0, ms.previewBasis);
  const milestoneDeleteKey = randomUUID();
  const removed = await send('DELETE', milestoneDeletion, undefined, web, milestoneDeleteKey);
  const removedReplay = await send('DELETE', milestoneDeletion, undefined, web, milestoneDeleteKey);
  const proposalReplay = await postpone(pendingFirst, proposalKey);
  const proposalGone = await send('GET', terminalPath);
  const routeHistory = await ok(send('GET', routePath));
  const goneRef = routeHistory.routeChange.edits[0].predecessor;
  const goal = await ok(send('GET', goalPath));
  const db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true });
  const rows = (sql: string) => db.prepare(sql).all();
  const storage = {
    deleted: rows("select entity_type, field_name, owner_entity_type from deletion_record order by entity_type, id"),
    revisions: rows(`select entity_type, field_name, count(*) as n from field_revision
      where entity_id in (${phase.phaseId},${milestone.milestoneId},${phase.exitConditions[0].conditionId},${milestone.conditions[0].conditionId})
      group by entity_type, field_name`),
    route: rows("select count(*) as n from phase_precedence"),
    privateRouteRevision: rows(`select count(*) as n from field_revision where entity_id = ${creation.goal.goal.goalId}
      and field_name = 'route' and (instr(old_value, '旧阶段') > 0 or instr(new_value, '旧阶段') > 0
        or instr(old_value, '新阶段') > 0 or instr(new_value, '新阶段') > 0)`),
    retainedPending: rows(`select target_type, status,
      (instr(preview, '旧阶段') > 0 or instr(preview, '新阶段') > 0) as has_name from pending_change order by id`),
    links: rows("select count(*) as n from decision_link"),
    decision: rows("select question, conclusion, version from decision"),
    audit: rows(`select o.operation_type, r.entity_type, r.field_name, count(*) as n
      from operation_record o join field_revision r on r.operation_id = o.id
      where o.operation_type in ('DELETE_PHASE', 'DELETE_MILESTONE')
      group by o.operation_type, r.entity_type, r.field_name order by o.operation_type, r.entity_type`),
  };
  db.close();
  function historyOf(detail: { recentHistory: {
    operationType: string; deletion: string; subject: { name: string; deleted: boolean };
  }[] }) {
    return detail.recentHistory.map(row => [row.operationType, row.deletion, row.subject.name, row.subject.deleted]);
  }
  expect(JSON.stringify({
    stale: responsePair(stale),
    blocked: [blocked.deletable, blocked.blockers.map((b: { kind: string }) => b.kind), responsePair(refused),
      refused.body.deletionBlockers.map((b: { kind: string }) => b.kind)],
    phase: [after.conditionCount, after.removedPrecedences.map((p: { successor: { name: string } }) => p.successor.name),
      after.residue.matches.map((m: { snippet: string }) => m.snippet), responsePair(first), responsePair(repeat), responsePair(writeReplay)],
    milestone: [ms.conditionCount, ms.residue.matches.map((m: { snippet: string }) => m.snippet), responsePair(removed), responsePair(removedReplay)],
    detail: [goal.phases.map((p: { name: string }) => p.name), goal.milestones.map((m: { name: string }) => m.name)],
    decisionIdReturned: typeof decision.decisionId,
    pendingRef: [[pendingPhase.blockers.map((item: { kind: string }) => item.kind), responsePair(pendingPhaseDelete)],
      [pendingMilestone.blockers.map((item: { kind: string }) => item.kind), responsePair(pendingMilestoneDelete)],
      responsePair(proposalReplay), responsePair(proposalGone), [goneRef.type, goneRef.name, goneRef.deleted]],
    consultedHistory: historyOf(goal),
    available: [
      detailBefore.phases[0].allowedActions, detailBefore.phases[1].blockedActions,
      detailBefore.milestones[0].allowedActions, detailBefore.milestones[1].blockedActions,
      protectedMilestone.blockers.map((item: { kind: string; count: number }) => [item.kind, item.count]),
    ],
    storage,
  }, null, 2) + '\n').toMatchSnapshot('goal-deletion.json');
});

test('专属子任务的外部强制依赖阻断删除，处理后重新预览，共享任务仍可被依赖', async ({ page, service }) => {
  const { createGoal, createTask, data, mcp, request } = await goalTestSession(page, service);
  const target = (await createGoal({ name: '待删目标' })).goal.goal;
  const other = (await createGoal({ name: '继续工作的目标' })).goal.goal;
  const path = '/goals/' + target.goalId;
  const preview = () => data('POST', path + '/deletion-preview');
  const operation = (basis: string) => path + '?' + new URLSearchParams({ baseVersion: String(target.version), previewBasis: basis });
  const root = await createTask({ name: '专属根任务', attributions: [{ goalId: target.goalId }] });
  const child = await createTask({ name: '专属子任务', parentTaskId: root });
  const shared = await createTask({ name: '共享根任务', attributions: [{ goalId: target.goalId }, { goalId: other.goalId }] });
  const sharedChild = await createTask({ name: '共享子任务', parentTaskId: shared });
  const dependent = await createTask({ name: '外部后续任务', attributions: [{ goalId: other.goalId }],
    dependencies: [{ dependsOnTaskId: sharedChild }] });
  const clean = await preview();
  await data('PATCH', '/tasks/' + dependent, { baseVersion: 0,
    dependencies: [{ dependsOnTaskId: child }, { dependsOnTaskId: sharedChild }] }, mcp);
  const readCurrent = () => Promise.all([request('GET', path), request('GET', '/tasks/' + root), request('GET', '/tasks/' + child),
    request('GET', '/tasks/' + dependent), request('GET', '/tasks/' + sharedChild)]);
  const before = await readCurrent();
  const stale = await request('DELETE', operation(clean.previewBasis));
  const blocked = await preview();
  const blockedDelete = await request('DELETE', operation(blocked.previewBasis));
  const status = (result: Awaited<ReturnType<typeof request>>) => [result.status, result.body.code];
  const after = await readCurrent();
  const mcpPreview = await request('POST', path + '/deletion-preview', undefined, mcp);
  const mcpDelete = await request('DELETE', operation(blocked.previewBasis), undefined, mcp);
  await data('PATCH', '/tasks/' + dependent, { baseVersion: 1,
    dependencies: [{ dependsOnTaskId: sharedChild }] }, mcp);
  const refreshed = await preview();
  const blockers = (rows: DeletionBlocker[] = []) => rows.map(row => [row.kind, row.count,
    row.taskDependencies?.map(({ task, dependentTask }) => [task.name, dependentTask.name])]);
  expect(JSON.stringify({ clean: clean.deletable, stale: status(stale),
    blocked: [blocked.deletable, blockers(blocked.blockers), status(blockedDelete), blockers(blockedDelete.body.deletionBlockers)],
    unchanged: after.map((result, index) => [result.status, (result.body.data?.goal ?? result.body.data?.task)?.name,
      JSON.stringify(result.body.data) === JSON.stringify(before[index].body.data)]),
    remainingDependencies: after[3].body.data?.predecessors.map((row: { task: { name: string } }) => row.task.name).sort(),
    mcp: [status(mcpPreview), status(mcpDelete)], refreshed: [refreshed.deletable, blockers(refreshed.blockers)],
  }, null, 2) + '\n').toMatchSnapshot('goal-deletion-external-reference.json');
});

test('只阻断仍可审核的草稿引用，区分被移除计划项、续留的共享计划项和历史正式计划', async ({ page, service }) => {
  const { createGoal, createTask, data, mcp, request } = await goalTestSession(page, service);
  const target = (await createGoal({ name: '草稿引用的目标' })).goal.goal;
  const other = (await createGoal({ name: '共享目标' })).goal.goal;
  const path = '/goals/' + target.goalId;
  const preview = () => data('POST', path + '/deletion-preview');
  const remove = (basis: string) => request('DELETE', path + '?' + new URLSearchParams({
    baseVersion: String(target.version), previewBasis: basis,
  }));
  const tags = (await data('GET', '/activity-tags')).items;
  const study = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId: study, fixedOccupied: false }], weekdayOverrides: [],
  });
  const planned = await createTask({ name: '草稿专属任务', attributions: [{ goalId: target.goalId }], activityTagId: study });
  const omitted = await createTask({ name: '草稿未安排专属任务', attributions: [{ goalId: target.goalId }], activityTagId: study });
  const shared = await createTask({ name: '草稿共享任务', attributions: [{ goalId: target.goalId }, { goalId: other.goalId }], activityTagId: study });
  const before = await preview();
  const date = '2026-11-20';
  const item = (taskId: string, start: string, end: string, businessDate = date) => ({ kind: 'TASK', taskId, activityTagId: study, aiReason: null,
    timeRange: { start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end } } });
  const draftPath = '/days/' + date + '/draft';
  const draft = await data('PUT', draftPath, { draftId: null, baseDraftVersion: null, aiSummary: null, items: [item(planned, '09:00', '10:00'), item(shared, '10:30', '11:00')],
    unscheduledTasks: [{ taskId: omitted, reason: '下次安排' }] }, mcp);
  const blocked = await preview();
  const stale = await remove(before.previewBasis);
  const refused = await remove(blocked.previewBasis);
  const readback = await data('GET', draftPath);
  const unchanged = [
    (await data('GET', path)).goal.name, (await data('GET', '/tasks/' + planned)).task.name,
    readback.items.map((row: { title: string }) => row.title), readback.aiRationale.unscheduledTasks.map((row: { name: string }) => row.name),
  ];
  const scheduledItem = draft.items.find((row: { task: { taskId: string } }) => row.task.taskId === planned);
  const updated = await data('DELETE', '/drafts/' + draft.draftId + '/items/' + scheduledItem.planItemId
    + '?baseDraftVersion=' + draft.draftVersion);
  const afterItemRemoved = await preview();
  const replaced = await data('PUT', draftPath, { draftId: draft.draftId, baseDraftVersion: updated.draftVersion,
    aiSummary: null, items: [item(planned, '09:00', '10:00')], unscheduledTasks: [] }, mcp);
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: replaced.draftVersion });
  await service.setClock('2026-11-22T04:00:00Z');
  const afterPublication = await preview();
  const formal = await data('GET', '/days/' + date);
  const later = '2026-11-23';
  const laterDraftPath = '/days/' + later + '/draft';
  await data('PUT', laterDraftPath, { draftId: null, baseDraftVersion: null, aiSummary: null,
    items: [item(planned, '09:00', '10:00', later)], unscheduledTasks: [] }, mcp);
  const activeLater = await preview();
  await service.setClock('2026-11-24T04:00:00Z');
  const expired = await data('GET', laterDraftPath);
  const afterExpiration = await preview();
  const deleted = await remove(afterExpiration.previewBasis);
  const retainedDraft = await data('GET', laterDraftPath);
  const blockerDetails = (rows: DeletionBlocker[] = []) => rows.map(row => [row.kind, row.count,
    row.draftTaskReferences?.map(reference => [reference.task.name, reference.businessDate,
      reference.draftId === draft.draftId, reference.planItemId === scheduledItem.planItemId])]);
  expect(JSON.stringify({ before: before.deletable, stale: [stale.status, stale.body.code],
    blocked: [blocked.deletable, blockerDetails(blocked.blockers), refused.status, refused.body.code,
      blockerDetails(refused.body.deletionBlockers)], unchanged,
    afterItemRemoved: [afterItemRemoved.deletable, blockerDetails(afterItemRemoved.blockers)],
    afterPublication: [afterPublication.deletable, blockerDetails(afterPublication.blockers), formal.items.map((row: { title: string }) => row.title)],
    afterExpiration: [activeLater.deletable, expired.expired, afterExpiration.deletable, blockerDetails(afterExpiration.blockers),
      deleted.status, deleted.body.code, retainedDraft.expired, retainedDraft.items.map((row: { title: string }) => row.title)],
  }, null, 2) + '\n').toMatchSnapshot('goal-deletion-active-draft-reference.json');
});

test('目标与专属任务树退出当前工作，共享树及既有独立任务继续排程', async ({ page, service }) => {
  const { createGoal, createTask, request, data, mcp, web } = await goalTestSession(page, service);
  const route = (await createGoal({ name: '退出目标', phases: [{ clientRef: 'phase', name: '旧路线' }],
    milestones: [{ clientRef: 'milestone', name: '旧里程碑', phaseRef: 'phase', conditions: [{ content: '核对旧结果' }] }],
  })).goal;
  const target = route.goal;
  const other = (await createGoal({ name: '保留目标' })).goal.goal;
  const tags = (await data('GET', '/activity-tags')).items;
  const study = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  const task = (name: string, extra: object = {}) => createTask({ name, activityTagId: study, ...extra });
  const exclusive = await task('A 专属根', { attributions: [{ goalId: target.goalId, phaseId: route.phases[0].phaseId }] });
  const exclusiveChild = await task('B 专属子', { parentTaskId: exclusive });
  const shared = await task('C 共享根', { attributions: [{ goalId: target.goalId }] });
  const sharedChild = await task('D 共享子', { parentTaskId: shared });
  const unrelated = await task('E 无关', { attributions: [{ goalId: other.goalId }] });
  const formerlyAttributed = await task('F 既有独立', { attributions: [{ goalId: target.goalId }] });
  await data('PUT', '/tasks/' + formerlyAttributed + '/attributions', { baseVersion: 0, attributions: [] }, mcp);
  const originalIndependent = await task('G 合法独立');
  const path = '/goals/' + target.goalId;
  const preview = () => data('POST', path + '/deletion-preview');
  const remove = (basis: string, headers = web, key?: string) =>
    request('DELETE', path + '?' + new URLSearchParams({ baseVersion: String(target.version), previewBasis: basis }),
      undefined, headers, key);
  const before = await preview();
  await data('PUT', '/tasks/' + shared + '/attributions', {
    baseVersion: 0, attributions: [{ goalId: target.goalId }, { goalId: other.goalId }],
  }, mcp);
  const stale = await remove(before.previewBasis);
  const fresh = await preview();
  const confirmed = await remove(fresh.previewBasis, web, 'soft-delete-confirm');
  const replay = await remove(fresh.previewBasis, web, 'soft-delete-confirm');
  const status = (result: Awaited<ReturnType<typeof request>>) => [result.status, result.body.code];
  const after = async (headers = web) => {
    const goals = (await data('GET', '/goals?includeArchived=true', undefined, headers)).items;
    const tasks = (await data('GET', '/tasks?includeArchived=true', undefined, headers)).items;
    const candidates = (await data('GET', '/tasks?schedulable=true', undefined, headers)).items;
    const filtered = (await data('GET', '/tasks?goalIds=' + other.goalId, undefined, headers)).items;
    const removed = await data('GET', '/tasks?goalIds=' + target.goalId, undefined, headers);
    const retainedGoal = (await data('GET', '/goals/' + other.goalId, undefined, headers)).goal.name;
    const detail = await data('GET', '/tasks/' + sharedChild, undefined, headers);
    return {
      goals: goals.map((item: { name: string }) => item.name),
      tasks: tasks.map((item: { name: string }) => item.name).sort(),
      candidates: candidates.map((item: { name: string }) => item.name).sort(),
      filtered: filtered.map((item: { name: string }) => item.name).sort(),
      removedGoalMatches: removed.total,
      retainedGoal,
      remaining: detail.attributions.map((row: { goal: { name: string } }) => row.goal.name),
    };
  };
  const gone = await Promise.all([request('GET', path), request('GET', '/tasks/' + exclusive),
    request('GET', '/tasks/' + exclusiveChild, undefined, mcp),
    request('PATCH', path, { baseVersion: 0, name: '改旧目标' }, mcp),
    request('PATCH', '/tasks/' + exclusive, { baseVersion: 0, name: '改旧任务' }, mcp),
    request('PATCH', '/milestones/' + route.milestones[0].milestoneId, { baseVersion: 0, name: '改旧节点' }, mcp)]);
  const rejected = await request('PUT', '/days/2026-11-20/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, items: [],
    unscheduledTasks: [{ taskId: exclusiveChild, reason: '不能再次使用' }],
  }, mcp);
  const currentIds = [shared, sharedChild, unrelated, formerlyAttributed, originalIndependent];
  const available = await Promise.all(currentIds.map(taskId => request('GET', '/tasks/' + taskId, undefined, mcp)));
  expect(JSON.stringify({
    stale: status(stale), confirmed: status(confirmed), replay: status(replay),
    scope: {
      exclusive: fresh.exclusiveTasksToDelete.map((item: { name: string }) => item.name),
      shared: fresh.sharedTaskAttributions.map((item: { task: { name: string }; remainingGoals: { name: string }[] }) =>
        [item.task.name, item.remainingGoals.map(goal => goal.name)]),
      route: [fresh.phases.length, fresh.milestones.length, fresh.conditionCount],
    },
    current: [await after(), await after(mcp)], gone: gone.map(status), rejected: status(rejected),
    available: available.map(status),
  }, null, 2) + '\n').toMatchSnapshot('goal-soft-deletion-current-work.json');
});

test('目标软删除后，到期复习候选只保留当前任务', async ({ page, service }) => {
  const { createGoal, createTask, request, data, mcp, preview, complete } = await goalTestSession(page, service);
  const goal = (await createGoal({ name: '复习目标' })).goal.goal;
  for (const [name, attributions] of [['退出复习', [{ goalId: goal.goalId }]], ['继续复习', []]] as const) {
    const taskId = await createTask({ name, attributions, needsReview: true });
    const taskPath = '/tasks/' + taskId;
    const basis = (await preview(taskPath, 0)).previewBasis;
    const completed = await complete(taskPath, 0, basis);
    if (completed.status !== 200) throw new Error(JSON.stringify(completed));
  }
  await service.setClock('2026-11-22T04:00:00Z');
  const duePath = '/review-rounds/due?date=2026-11-22';
  async function due(headers?: Record<string, string>) {
    const reply = await request('GET', duePath, undefined, headers);
    return [reply.status, reply.body.code,
      reply.body.data?.items.map((row: { task: { name: string } }) => row.task.name).sort() ?? null];
  }
  const before = await due();
  const goalPath = '/goals/' + goal.goalId;
  const basis = (await data('POST', goalPath + '/deletion-preview')).previewBasis;
  const deleted = await request('DELETE', goalPath + '?' + new URLSearchParams({
    baseVersion: String(goal.version), previewBasis: basis,
  }));
  expect(JSON.stringify([before, [deleted.status, deleted.body.code], await due(), await due(mcp)], null, 2) + '\n')
    .toMatchSnapshot('goal-soft-deletion-review-candidates.json');
});
