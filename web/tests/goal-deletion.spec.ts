import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { expect } from '@playwright/test';
import { test } from './isolated-server';

test('预览与永久删除使用同一依据并清理关联结构、保留无内容历史', async ({ page, service }) => {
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
  async function ok(request: ReturnType<typeof send>) {
    const response = await request;
    if (response.status >= 300) throw new Error(JSON.stringify(response));
    return response.body.data;
  }
  const creation = await ok(send('POST', 'goals', {
    name: '交付', phases: [
      { clientRef: 'removed', name: '旧阶段', exitConditions: [{ content: '应删退出条件' }] },
      { clientRef: 'next', name: '后继', predecessorRefs: ['removed'] },
    ], milestones: [
      { clientRef: 'removedMilestone', name: '应删里程碑', conditions: [{ content: '应删成果条件' }] },
      { clientRef: 'owned', name: '仍归入后继', phaseRef: 'next' },
    ],
  }, mcp));
  const [phase, next] = creation.goal.phases;
  const [milestone] = creation.goal.milestones;
  const phasePath = 'phases/' + phase.phaseId;
  const nextPath = 'phases/' + next.phaseId;
  const milestonePath = 'milestones/' + milestone.milestoneId;
  const infoKey = randomUUID();
  const info = { baseVersion: 0, name: '新阶段' };
  await ok(send('PATCH', phasePath + '/info', info, web, infoKey));
  const preview = (path: string) => ok(send('POST', path + '/deletion-preview'));
  const before = await preview(phasePath);
  const pending = await ok(send('POST', 'decisions', {
    question: '应删里程碑的安排', conclusion: '先完成旧阶段。', status: 'CONFIRMED',
    links: [{ targetType: 'PHASE', targetId: phase.phaseId }, { targetType: 'MILESTONE', targetId: milestone.milestoneId }],
  }, mcp));
  const deletePath = (path: string, version: number, basis: string) =>
    path + '?' + new URLSearchParams({ baseVersion: String(version), previewBasis: basis });
  const responsePair = (response: { status: number; body: { code: string } }) => [response.status, response.body.code];
  const stale = await send('DELETE', deletePath(phasePath, 1, before.previewBasis));
  const blocked = await preview(nextPath);
  const refused = await send('DELETE', deletePath(nextPath, 0, blocked.previewBasis));
  const after = await preview(phasePath);
  const ms = await preview(milestonePath);
  const operation = deletePath(phasePath, 1, after.previewBasis);
  const key = randomUUID();
  const first = await send('DELETE', operation, undefined, web, key);
  const repeat = await send('DELETE', operation, undefined, web, key);
  const writeReplay = await send('PATCH', phasePath + '/info', info, web, infoKey);
  const removed = await send('DELETE', deletePath(milestonePath, 0, ms.previewBasis));
  const goal = await ok(send('GET', 'goals/' + creation.goal.goal.goalId));
  const db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true });
  const rows = (sql: string) => db.prepare(sql).all();
  const storage = {
    deleted: rows("select entity_type, field_name, owner_entity_type from deletion_record order by entity_type, id"),
    revisions: rows(`select entity_type, field_name, count(*) as n from field_revision
      where entity_id in (${phase.phaseId},${milestone.milestoneId},${phase.exitConditions[0].conditionId},${milestone.conditions[0].conditionId})
      group by entity_type, field_name`),
    route: rows("select count(*) as n from phase_precedence"),
    links: rows("select count(*) as n from decision_link"),
    decision: rows("select question, conclusion, version from decision"),
    audit: rows(`select o.operation_type, r.entity_type, r.field_name, count(*) as n
      from operation_record o join field_revision r on r.operation_id = o.id
      where o.operation_type in ('DELETE_PHASE', 'DELETE_MILESTONE')
      group by o.operation_type, r.entity_type, r.field_name order by o.operation_type, r.entity_type`),
  };
  db.close();
  expect(JSON.stringify({
    stale: responsePair(stale),
    blocked: [blocked.deletable, blocked.blockers.map((b: { kind: string }) => b.kind), responsePair(refused)],
    phase: [after.conditionCount, after.removedPrecedences.map((p: { successor: { name: string } }) => p.successor.name),
      after.residue.matches.map((m: { snippet: string }) => m.snippet), responsePair(first), responsePair(repeat), responsePair(writeReplay)],
    milestone: [ms.conditionCount, ms.residue.matches.map((m: { snippet: string }) => m.snippet), responsePair(removed)],
    detail: [goal.phases.map((p: { name: string }) => p.name), goal.milestones.map((m: { name: string }) => m.name)],
    decisionIdReturned: typeof pending.decisionId,
    storage,
  }, null, 2) + '\n').toMatchSnapshot('goal-deletion.json');
});
