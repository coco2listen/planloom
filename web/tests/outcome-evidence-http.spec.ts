import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { expect } from '@playwright/test';
import { test } from './isolated-server';

test('成果证明替换与撤回、里程碑达成和阶段退出校验遵循同一组有效性规则', async ({ page, service }) => {
  await page.goto(service.url + '/setup');
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByRole('button', { name: '确认创建' }).click();
  await page.waitForURL(/\/day\//);
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
  async function send(method: string, path: string, data?: object, headers: Record<string, string> = web, key = randomUUID()) {
    const response = await page.request.fetch(service.url + '/api/' + path, {
      method, headers: { ...headers, 'Idempotency-Key': key }, data,
    });
    return { status: response.status(), body: await response.json() };
  }
  function successful(response: Awaited<ReturnType<typeof send>>) {
    if (response.status >= 300) throw new Error(JSON.stringify(response));
    return response.body.data;
  }
  const summary = (response: Awaited<ReturnType<typeof send>>) => [response.status, response.body.code];
  const post = (path: string, data?: object, headers = web) => send('POST', path, data, headers);
  const task = successful(await send('POST', 'tasks', { name: '发布接口', needsReview: true }, mcp));
  const taskPath = 'tasks/' + task.taskId;
  const creation = successful(await send('POST', 'goals', {
    name: '交付服务', phases: [
      { clientRef: 'implementation', name: '实现', exitConditions: [
        { content: '已交付', referencedMilestoneRef: 'release' }, { content: '已部署' },
      ] },
      { clientRef: 'verification', name: '验证', predecessorRefs: ['implementation'] },
    ], milestones: [{ clientRef: 'release', phaseRef: 'implementation', name: '发布', conditions: [
      { content: '接口已可用' },
    ] }],
  }, mcp));
  const goalPath = 'goals/' + creation.goal.goal.goalId;
  const detail = () => send('GET', goalPath).then(successful);
  const [phase, next] = creation.goal.phases;
  const release = creation.goal.milestones[0];
  const milestonePath = 'milestones/' + release.milestoneId;
  const conditionPath = 'outcome-conditions/' + release.conditions[0].conditionId + '/evidence';
  const record = (baseVersion: number, content: string, taskId?: string) =>
    send('PUT', conditionPath, { baseVersion, content, taskId });
  const rejected = await record(0, '任务还在待办', task.taskId);
  expect(JSON.stringify(summary(rejected)) + "\n").toMatchSnapshot("outcome-evidence-incomplete-task.json");
  const complete = successful(await post(taskPath + '/complete/preview', { baseVersion: 0 }));
  successful(await post(taskPath + '/complete', { baseVersion: 0, previewBasis: complete.previewBasis }));
  const record1 = successful(await record(0, '初次记录', task.taskId));
  const record2 = successful(await record(1, '重新记录', task.taskId));
  const db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true });
  const retained = db.prepare(`SELECT content, withdrawn_at IS NOT NULL AS withdrawn
    FROM outcome_evidence WHERE outcome_condition_id = ? ORDER BY id`).all(release.conditions[0].conditionId);
  db.close();
  const evidenceSummary = () => detail().then(result => result.milestones[0].evidenceSummary);
  const replaced = await evidenceSummary();
  const withdrawn = successful(await post(conditionPath + '/withdraw', { baseVersion: 2 }));
  const removed = await evidenceSummary();
  const missing = await post(milestonePath + '/achieve', { baseVersion: 0 });
  const switches = goalPath + '/phase-switches';
  const start = successful(await send('POST', switches, {
    baseVersion: creation.goal.goal.version, startPhaseIds: [phase.phaseId], completePhaseIds: [],
  }, mcp));
  successful(await post('pending-changes/' + start.pendingChangeId + '/confirm'));
  const opened = await detail();
  const pending = successful(await send('POST', switches, {
    baseVersion: opened.goal.version, startPhaseIds: [next.phaseId], completePhaseIds: [phase.phaseId],
  }, mcp));
  const reviewPath = 'pending-changes/' + pending.pendingChangeId;
  const reviewKey = randomUUID();
  const blocked = await send('POST', reviewPath + '/confirm', undefined, web, reviewKey);
  const readPending = () => send('GET', reviewPath).then(successful);
  const stillPending = await readPending();
  const undoBefore = successful(await post(taskPath + '/undo-completion/preview', { baseVersion: 1 }));
  const finalEvidence = successful(await record(3, '最终记录', task.taskId));
  const staleUndo = await post(taskPath + '/undo-completion', { baseVersion: 1, previewBasis: undoBefore.previewBasis });
  const achieved = successful(await post(milestonePath + '/achieve', { baseVersion: 0 }));
  const exitPath = 'outcome-conditions/' + phase.exitConditions[1].conditionId + '/evidence';
  const exitEvidence = successful(await send('PUT', exitPath, {
    baseVersion: 0, content: '部署并核对通过', taskId: task.taskId,
  }));
  const ready = await readPending();
  const applied = successful(await send('POST', reviewPath + '/confirm', undefined, web, reviewKey));
  const plan = successful(await post(taskPath + '/undo-completion/preview', { baseVersion: 1 }));
  successful(await post(taskPath + '/undo-completion', { baseVersion: 1, previewBasis: plan.previewBasis }));
  const afterUndo = await detail();
  const afterMilestone = afterUndo.milestones[0];
  const corrected = successful(await post(milestonePath + '/undo-achievement', { baseVersion: 1 }));
  const afterCorrection = await detail();
  const taskDetail = successful(await send('GET', taskPath));
  const historyDb = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true });
  const acceptedHistory = historyDb.prepare(`SELECT entity_type AS subject, new_value AS accepted
    FROM field_revision WHERE field_name = 'acceptedEvidence' ORDER BY operation_id`).all().map(item => [
      item.subject,
      JSON.parse(String(item.accepted)).map((ref: { evidenceId: string | null; referencedMilestoneId: string | null }) =>
        ref.evidenceId === finalEvidence.evidence.evidenceId ? '里程碑当前证明'
          : ref.evidenceId === exitEvidence.evidence.evidenceId ? '阶段退出条件证明'
            : ref.referencedMilestoneId === release.milestoneId ? '里程碑达成引用' : ref),
    ]);
  const timestampHistory = historyDb.prepare(`SELECT o.operation_type AS operation, f.field_name AS field,
    f.old_value AS before, f.new_value AS after FROM field_revision f
    JOIN operation_record o ON o.id = f.operation_id
    WHERE f.field_name IN ('achievedAt', 'completedAt') AND f.entity_type IN ('MILESTONE', 'PHASE')
    ORDER BY f.operation_id`).all().map(row => [row.operation, row.field,
      JSON.parse(String(row.before)), JSON.parse(String(row.after))]);
  historyDb.close();
  expect(JSON.stringify({
    replacement: [record1.version, record2.version, retained, replaced, withdrawn.evidence, removed],
    missing: [summary(missing), missing.body.missingConditions.map((ref: { name: string }) => ref.name)],
    switch: [summary(blocked), blocked.body.missingConditions.map((ref: { name: string }) => ref.name),
      stillPending.status, stillPending.blockedActions, ready.allowedActions, applied.status,
      afterUndo.phases.map((item: { status: string }) => item.status)],
    undoTask: [summary(staleUndo), plan.evidenceBecomingInvalid,
      afterMilestone.status, afterMilestone.conditions[0].evidence.invalidReason,
      afterMilestone.evidenceProblem, afterUndo.phases[0].exitConditions[1].evidence.invalidReason,
      taskDetail.review.sequences[0].status],
    undoMilestone: [achieved.status, corrected.status, corrected.conditions[0].evidence.content,
      afterCorrection.phases[0].status, afterCorrection.recentHistory.map((entry: { operationType: string }) => entry.operationType)],
    acceptedHistory, timestampHistory,
  }, (_key, value) => typeof value === 'string' && /^\d{17,19}$/.test(value) ? '<id>' : value, 2) + '\n')
    .toMatchSnapshot('outcome-evidence-http.json');
});
