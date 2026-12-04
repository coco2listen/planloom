import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import type { HistoryPage } from '../src/features/audit/types/history';
import { expect, type Locator } from '@playwright/test';
import { prepareWorkspace, test, templateFromLegacy } from './isolated-server'
import { clearLegacyTaskAttribution, goalTestSession } from './goal-detail-fixture';
import { componentEvidence } from './visual-evidence';

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];
const formalTolerance = 7_000;

test('软删除目标留下可核实结果，直接删除既有独立任务仍按原规则处理', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const cookie = (await page.context().cookies()).find(item => item.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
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
  const goalCreateKey = randomUUID();
  const goalInput = { name: '旧目标名称', phases: [
    { clientRef: 'phase', name: '要清除的阶段', exitConditions: [{ content: '私有退出条件' }] },
  ], milestones: [{ clientRef: 'milestone', phaseRef: 'phase', name: '要清除的里程碑', expectedDate: '2026-11-21' }],
  tasks: [{ clientRef: 'bundled', name: '随目标保存的任务', attribution: {} }] };
  const receipt = await ok(send('POST', 'goals', goalInput, mcp, goalCreateKey));
  const creation = receipt.goal;
  const goal = creation.goal;
  const bundledId = receipt.idMappings.find((item: { clientRef: string }) => item.clientRef === 'bundled').id;
  const bundledPath = 'tasks/' + bundledId;
  const bundledBefore = await ok(send('GET', bundledPath));
  const secondGoal = (await ok(send('POST', 'goals', { name: '保留目标' }, mcp))).goal.goal;
  const taskCreateKey = randomUUID();
  const taskInput = { name: '删除任务观察', attributions: [{ goalId: secondGoal.goalId }] };
  const task = await ok(send('POST', 'tasks', taskInput, mcp, taskCreateKey));
  clearLegacyTaskAttribution((await service.readWorkspace()).database.path, task.taskId);
  const goalPath = 'goals/' + goal.goalId;
  const taskPath = 'tasks/' + task.taskId;
  const preview = (path: string) => ok(send('POST', path + '/deletion-preview'));
  const firstTaskBasis = await preview(taskPath);
  await ok(send('PATCH', taskPath, { baseVersion: 0, name: '独立任务新名称' }, mcp));
  const shared = await ok(send('POST', 'tasks', { name: '共享任务', attributions: [
    { goalId: goal.goalId }, { goalId: secondGoal.goalId },
  ] }, mcp));
  const rule = (await ok(send('POST', 'rules', {
    body: '清空范围的规则', goalIds: [goal.goalId], dateFrom: '2026-11-19', dateTo: '2026-11-24',
  }, mcp))).rule;
  await ok(send('PATCH', goalPath, { baseVersion: 0, name: '删除目标观察' }, mcp));
  const proposal = (await ok(send('PATCH', 'milestones/' + creation.milestones[0].milestoneId,
    { baseVersion: 0, expectedDate: '2026-11-24', aiNote: '拒绝后随目标清理' }, mcp))).pendingChange;
  await ok(send('POST', 'pending-changes/' + proposal.pendingChangeId + '/reject', { reason: '不调整' }));
  const staleBasis = await preview(goalPath);
  await ok(send('POST', 'decisions', {
    question: '保留旧目标名称的决策', conclusion: '仍保留决策正文', status: 'CONFIRMED',
    links: [
      { targetType: 'GOAL', targetId: goal.goalId },
      { targetType: 'PHASE', targetId: creation.phases[0].phaseId },
    ],
  }, mcp));
  const beforeRetentionChange = await preview(goalPath);
  const newGoal = (await ok(send('POST', 'goals', { name: '新增保留目标' }, mcp))).goal.goal;
  await ok(send('PUT', 'tasks/' + shared.taskId + '/attributions', { baseVersion: 0, attributions: [
    { goalId: goal.goalId }, { goalId: secondGoal.goalId }, { goalId: newGoal.goalId },
  ] }, mcp));
  const basis = await preview(goalPath);
  const remove = (path: string, version: number, token: string, key = randomUUID()) =>
    send('DELETE', path + '?' + new URLSearchParams({ baseVersion: String(version), previewBasis: token }), undefined, web, key);
  const code = (r: {status: number; body: {code: string}}) => [r.status, r.body.code];
  const staleVersion = await remove(goalPath, 100, basis.previewBasis);
  const stalePreview = await remove(goalPath, 1, staleBasis.previewBasis);
  const staleAttribution = await remove(goalPath, 1, beforeRetentionChange.previewBasis);
  const goalKey = randomUUID();
  await service.setClock('2026-11-19T04:00:01Z');
  const removedGoal = await remove(goalPath, 1, basis.previewBasis, goalKey);
  const repeatedGoal = await remove(goalPath, 1, basis.previewBasis, goalKey);
  const goalWrite = await send('PATCH', goalPath, { baseVersion: 0, name: '已删除' }, mcp);
  const goalWriteReplay = await send('POST', 'goals', goalInput, mcp, goalCreateKey);
  const bundledAfter = await send('GET', bundledPath);
  const bundledCandidates = await ok(send('GET', 'tasks?q=' + encodeURIComponent(goalInput.tasks[0].name)));
  const attributeNames = (detail: { attributions: { goal: { name: string } }[] }) =>
    detail.attributions.map(item => item.goal.name);
  const taskBasis = await preview(taskPath);
  const staleTaskVersion = await remove(taskPath, 0, taskBasis.previewBasis);
  const staleTaskPreview = await remove(taskPath, 1, firstTaskBasis.previewBasis);
  const child = await ok(send('POST', 'tasks', { name: '将保留的子任务', parentTaskId: shared.taskId }, mcp));
  const sharedPath = 'tasks/' + shared.taskId;
  const blocked = await preview(sharedPath);
  const sharedVersion = (await ok(send('GET', sharedPath))).task.version;
  const refused = await remove(sharedPath, sharedVersion, blocked.previewBasis);
  const childPath = 'tasks/' + child.taskId;
  const childBasis = await preview(childPath);
  await ok(remove(childPath, 0, childBasis.previewBasis));
  const taskKey = randomUUID();
  const removedTask = await remove(taskPath, 1, taskBasis.previewBasis, taskKey);
  const repeatedTask = await remove(taskPath, 1, taskBasis.previewBasis, taskKey);
  const taskWrite = await send('PATCH', taskPath, { baseVersion: 1, name: '已删除' }, mcp);
  const taskWriteReplay = await send('POST', 'tasks', taskInput, mcp, taskCreateKey);
  const goalHistory: HistoryPage = await ok(send('GET', 'history/RULE/' + rule.ruleId));
  const sharedHistory: HistoryPage = await ok(send('GET', 'history/TASK/' + shared.taskId));
  const ruleEntry = goalHistory.items[0];
  const childEntry = sharedHistory.items.find(entry => entry.operationType === 'DELETE_TASK');
  const db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true });
  const rows = (sql: string) => db.prepare(sql).all();
  const dbFacts = {
    deletion: rows("select entity_type, owner_entity_type from deletion_record order by entity_type, owner_entity_type"),
    versions: rows("select t.name, t.version, g.name as goal from task t join task_goal_link l on l.task_id = t.id join goal g on g.id = l.goal_id"),
    periods: rows(`select g.name as goal, t.name as task, p.valid_to_at is not null as closed
      from task_goal_period p join goal g on g.id = p.goal_id join task t on t.id = p.task_id order by p.id`),
    deletedRevisions: rows("select count(*) as count from field_revision f join deletion_record d on f.entity_type=d.entity_type and f.entity_id=d.entity_id"),
    decision: rows("select question, (select count(*) from decision_link) as links from decision"),
    decisionRevisions: rows("select count(*) as count from field_revision f join operation_record o on o.id=f.operation_id where o.operation_type='DELETE_GOAL' and f.entity_type='DECISION' and f.field_name='links'"),
    rule: rows("select status, disabled_reason, (select count(*) from rule_goal) as scopes from rule"),
    audit: rows("select operation_type, count(*) as count from operation_record where operation_type in ('DELETE_GOAL','DELETE_TASK') group by operation_type order by operation_type"),
  };
  db.close();
  expect(JSON.stringify({
    goal: [basis.deletable, basis.exclusiveTasksToDelete.map((item: { name: string }) => item.name),
      basis.tasksKeepingOtherGoals.map((item: { name: string }) => item.name),
      basis.rulesToDisable.length, basis.phases.length, basis.milestones.length, basis.conditionCount,
      basis.residue.matches.map((match: {snippet: string}) => match.snippet),
      code(staleVersion), code(stalePreview), code(removedGoal), code(repeatedGoal), code(goalWrite), code(goalWriteReplay)],
    bundledTask: {
      before: [bundledBefore.task.name, attributeNames(bundledBefore)],
      after: code(bundledAfter),
      candidates: bundledCandidates.total,
    },
    sharedTaskAttributions: basis.sharedTaskAttributions?.map((item: {
      task: { type: string; name: string }; remainingGoals: { type: string; name: string }[];
    }) => [[item.task.type, item.task.name], item.remainingGoals.map(ref => [ref.type, ref.name])]),
    staleAttribution: code(staleAttribution),
    task: [taskBasis.deletable, taskBasis.attributionGoals, code(staleTaskVersion), code(staleTaskPreview),
      code(removedTask), code(repeatedTask), code(taskWrite), code(taskWriteReplay)],
    blocked: [blocked.deletable, blocked.blockers.map((row: { kind: string }) => row.kind), code(refused)],
    ruleHistory: [ruleEntry.operationType, ruleEntry.channel, ruleEntry.deletion, ruleEntry.contentVersion],
    childHistory: [childEntry?.subject.deleted, childEntry?.subject.name, childEntry?.deletion,
      sharedHistory.items.filter(entry => entry.operationType === 'CREATE_TASK').length],
    dbFacts,
  }, null, 2) + '\n').toMatchSnapshot('permanent-goal-task.json');
});

test('删除矩阵保留作废投入、待确认变更、验收、复习与计划引用', async ({ page, service }) => {
  const { data, request, mcp, createGoal, createTask, preview, complete } = await goalTestSession(page, service);
  const created = await createGoal({
    name: '有业务历史的目标',
    phases: [{ clientRef: 'phase', name: '进入实践' }],
    milestones: [{ clientRef: 'milestone', name: '验收实践', conditions: [{ content: '提交结果' }] }],
  });
  const goalId = created.goal.goal.goalId;
  const goalPath = '/goals/' + goalId;
  const tags = (await data('GET', '/activity-tags')).items;
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  const taskId = await createTask({
    name: '有业务历史的任务', activityTagId, needsReview: true, attributions: [{ goalId }],
  });
  await createTask({ name: '后续任务', dependencies: [{ dependsOnTaskId: taskId, unmetReason: '后续任务需要待删除任务的成果' }] });
  const taskPath = '/tasks/' + taskId;
  const readPreview = (path: string) => data('POST', path + '/deletion-preview');
  const project = (value: { blockers: {
    kind: string; count: number; seconds?: number | null; dates: string[];
    refs: { name: string }[];
  }[] }) => value.blockers.map(item => [item.kind, item.count, item.seconds ?? null, item.dates,
    item.refs.map(ref => ref.name)]);
  const proposed = await data('POST', goalPath + '/phase-switches', {
    baseVersion: 0, startPhaseIds: [created.goal.phases[0].phaseId], completePhaseIds: [],
  }, mcp);
  const pendingBlock = project(await readPreview(goalPath));
  await data('POST', '/pending-changes/' + proposed.pendingChangeId + '/confirm');
  const today = '2026-11-19';
  const tomorrow = '2026-11-20';
  const template = {
    baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null, effectiveFromDate: tomorrow,
    slots: Array.from({ length: 7 }, (_, index) => ({
      weekday: index + 1, start: '04:00', end: '04:00', activityTagId, fixedOccupied: false,
    })),
  };
  await data('PUT', '/schedule/template', { ...templateFromLegacy(template.slots) })
  await data('PATCH', '/schedule/settings', { baseVersion: 0, focusMinutes: 60 })
  await data('POST', '/days/' + tomorrow + '/plan', { items: [{
    kind: 'TASK', taskId, activityTagId, aiReason: null,
    timeRange: { start: { local: tomorrow + 'T09:00' }, end: { local: tomorrow + 'T10:00' } },
  }] }, mcp);
  await service.setClock('2026-11-19T05:00:00Z');
  const activity = await data('POST', '/days/' + today + '/unplanned-activities', {
    name: '已有时段的活动', activityTagId, taskId,
  });
  const segment = await data('POST', '/unplanned-activities/' + activity.unplannedActivityId + '/execution-segments', {
    timeRange: { start: { local: today + 'T12:10' }, end: { local: today + 'T12:20' } },
  });
  await data('POST', '/execution-segments/' + segment.segmentId + '/void', { baseVersion: segment.version });
  const taskCompletion = await preview(taskPath, 0);
  await complete(taskPath, 0, taskCompletion.previewBasis);
  const conditionId = created.goal.milestones[0].conditions[0].conditionId;
  const evidence = await data('PUT', '/outcome-conditions/' + conditionId + '/evidence', {
    baseVersion: 0, content: '保留曾有的证明', taskId,
  });
  await data('POST', '/outcome-conditions/' + conditionId + '/evidence/withdraw', { baseVersion: evidence.version });
  const goalVersion = (await data('GET', goalPath)).goal.version;
  const goalCompletion = await preview(goalPath, goalVersion);
  await complete(goalPath, goalVersion, goalCompletion.previewBasis);
  async function blockedDeletion(path: string, version: number) {
    const basis = await readPreview(path);
    const params = new URLSearchParams({ baseVersion: String(version), previewBasis: basis.previewBasis });
    const response = await request('DELETE', path + '?' + params);
    return [project(basis), response.status, response.body.code, project({ blockers: response.body.deletionBlockers })];
  }
  const goal = await blockedDeletion(goalPath, goalVersion + 1);
  const task = await blockedDeletion(taskPath, 1);
  expect(JSON.stringify({ pendingBlock, goal, task }, null, 2) + '\n')
    .toMatchSnapshot('permanent-goal-task-blockers.json');
});

test('目标及专属任务与独立任务均可从详情页确认删除并报告结果', async ({ page, service }, info) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  async function create(resource: string, payload: object) {
    const response = await page.request.post(service.url + '/api/' + resource, {
      headers: { ...mcp, 'Idempotency-Key': randomUUID() }, data: payload,
    });
    if (!response.ok()) throw new Error(await response.text());
    return (await response.json()).data;
  }
  const layout: { name: string; width: number; overflow: number[] }[] = [];
  async function capture(dialog: Locator, name: string) {
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => document.fonts.ready);
      const path = info.outputPath(name + '-' + viewport.width + '.png');
      await page.screenshot({ path, animations: 'disabled' });
      await info.attach(name + '-' + viewport.width, {
        path, contentType: 'image/png',
      });
      const overflow = await dialog.evaluate(element => [
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
        element.scrollWidth - element.clientWidth,
      ]);
      layout.push({ name, width: viewport.width, overflow });
    }
    await page.setViewportSize(viewports[0]);
  }
  for (let index = 1; index <= 7; index++) await create('goals', { name: '数据库案例 ' + index });
  const goal = (await create('goals', { name: '数据库专项' })).goal.goal;
  const other = (await create('goals', { name: '数据库进阶' })).goal.goal;
  for (let index = 8; index <= 14; index++) await create('goals', { name: '数据库案例 ' + index });
  await create('tasks', { name: '数据库专项笔记', attributions: [{ goalId: goal.goalId }, { goalId: other.goalId }] });
  const root = await create('tasks', { name: '退出工作的专属任务', attributions: [{ goalId: goal.goalId }] });
  await create('tasks', { name: '继承归属的子任务', parentTaskId: root.taskId });
  const task = await create('tasks', { name: '待删除任务', attributions: [{ goalId: other.goalId }] });
  clearLegacyTaskAttribution((await service.readWorkspace()).database.path, task.taskId);
  await page.goto(service.url + '/goals?q=数据库&status=active');
  const deletedLink = page.getByRole('link', { name: /^数据库专项/ });
  await deletedLink.waitFor();
  await page.evaluate(() => window.scrollTo(0, 120));
  await deletedLink.scrollIntoViewIfNeeded();
  const savedScroll = await page.evaluate(() => window.scrollY);
  await deletedLink.click();
  await page.getByRole('button', { name: '目标更多操作' }).click();
  await page.getByRole('menuitem', { name: '删除目标' }).click();
  const goalDialog = page.getByRole('alertdialog', { name: '删除目标「数据库专项」？' });
  await goalDialog.getByText('数据库进阶', { exact: true }).waitFor({ timeout: 4_000 });
  const goalPreview = await goalDialog.ariaSnapshot();
  await capture(goalDialog, 'goal-preview');
  await goalDialog.getByRole('button', { name: /1 处可能残留的文字/ }).click();
  await capture(goalDialog, 'goal-preview-expanded');
  await goalDialog.getByRole('button', { name: '确认删除' }).click();
  const goalResult = page.getByRole('status').filter({ hasText: '已删除目标「数据库专项」' });
  await goalResult.waitFor();
  const goalResultText = await goalResult.textContent();
  const returned = new URL(page.url());
  const goalReturn = [returned.pathname, returned.searchParams.get('q'), returned.searchParams.get('status')];
  await deletedLink.waitFor({ state: 'hidden' });
  const remaining = await page.getByRole('region', { name: '目标列表' }).getByRole('link', { name: '数据库进阶' }).textContent();
  await page.evaluate(() => new Promise(requestAnimationFrame));
  const returnScroll = await page.evaluate(() => window.scrollY);
  await capture(page.getByRole('main'), 'goal-return');

  await page.goto(service.url + '/tasks/' + task.taskId);
  await page.getByRole('button', { name: '更多操作' }).click();
  await page.getByRole('button', { name: '永久删除' }).click();
  const taskDialog = page.getByRole('dialog', { name: '永久删除任务「待删除任务」？' });
  await taskDialog.getByRole('button', { name: '永久删除' }).waitFor();
  const taskPreview = await taskDialog.ariaSnapshot();
  await capture(taskDialog, 'task-preview');
  await taskDialog.getByRole('button', { name: '永久删除' }).click();
  const taskResult = page.getByRole('status').filter({ hasText: '已永久删除「待删除任务」' });
  await taskResult.waitFor();
  const taskResultText = await taskResult.textContent();
  await page.waitForURL('**/tasks');
  expect(JSON.stringify({ goalPreview, goalResultText, goalReturn, remaining, scroll: [savedScroll, returnScroll],
    taskPreview, taskResultText, taskReturn: new URL(page.url()).pathname, layout },
    null, 2) + '\n').toMatchSnapshot('permanent-goal-task-browser.json');
});

test('窄屏任务删除先核对内容，取消保留任务且可立即重开', async ({ page, service }, info) => {
  const { createTask, request } = await goalTestSession(page, service);
  const name = '整理电脑文件' + 'A'.repeat(70);
  const taskId = await createTask({ name, completionCriteria: '核对已备份的资料', executionScope: '迁出旧目录' });
  await createTask({ name: '另一项任务', description: name + ' 附带说明' });
  const path = '/tasks/' + taskId;
  const open = async () => {
    await page.getByRole('button', { name: '更多操作' }).press('Enter');
    await page.getByRole('button', { name: '永久删除', exact: true }).press('Enter');
    await page.getByRole('button', { name: '永久删除', exact: true }).waitFor();
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(service.url + path);
  await open();
  const dialog = page.getByRole('dialog');
  const preview = await dialog.getByRole('listitem').allTextContents();
  const limits = await dialog.getByText(/按名称匹配/).textContent();
  const overflow = await dialog.evaluate(element => [
    document.documentElement.scrollWidth - document.documentElement.clientWidth,
    element.scrollWidth - element.clientWidth,
  ]);
  const initialFocus = await page.locator(':focus').textContent();
  await page.screenshot({ path: info.outputPath('任务删除长文-390.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  const restoredFocus = await page.locator(':focus').getAttribute('aria-label');
  await open();
  const reopenedFocus = await page.locator(':focus').textContent();
  const retained = (await request('GET', path)).status;
  expect(JSON.stringify({ preview: preview.map(item => item.replace(name, '<长任务名称>')), limits, overflow,
    initialFocus, restoredFocus, reopenedFocus, retained }, null, 2) + '\n').toMatchSnapshot('task-deletion-narrow.json');
});

test('任务删除遇到新版先重核，回执丢失先读回并按原请求核实', async ({ page, service }) => {
  const { createTask, data, mcp, request } = await goalTestSession(page, service);
  const taskId = await createTask({ name: '重核删除范围' });
  const path = '/tasks/' + taskId;
  const writes: { query: string; key?: string; status: number }[] = [];
  await page.route(url => url.pathname === '/api' + path, async route => {
    if (route.request().method() !== 'DELETE') return route.continue();
    const response = await route.fetch();
    writes.push({ query: new URL(route.request().url()).search,
      key: route.request().headers()['idempotency-key'], status: response.status() });
    if (writes.length === 2) await route.abort('connectionreset');
    else await route.fulfill({ response });
  });

  await page.goto(service.url + path);
  await page.getByRole('button', { name: '更多操作' }).press('Enter');
  await page.getByRole('button', { name: '永久删除', exact: true }).press('Enter');
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: '永久删除', exact: true });
  await confirm.waitFor();
  await data('PATCH', path, { baseVersion: 0, description: '在另一个窗口修改后' }, mcp);
  await confirm.press('Enter');
  const stale = await dialog.getByRole('alert').textContent();
  const refresh = dialog.getByRole('button', { name: '重新预览' });
  await refresh.waitFor({ timeout: 3_000 });
  const beforeRefresh = { destructiveActions: await confirm.count(), businessStatus: (await request('GET', path)).status };
  await refresh.press('Enter');

  await confirm.press('Enter');
  const read = dialog.getByRole('button', { name: '重新读取' });
  await read.waitFor({ timeout: 3_000 });
  const previousPath = new URL(page.url()).pathname;
  const uncertainty = { message: await dialog.getByRole('alert').textContent(), canDelete: await confirm.count(),
    path: previousPath === path ? '原任务详情' : previousPath, writtenRequests: writes.length };
  await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '返回任务' }).click();
  await page.waitForURL('**/tasks');
  await page.goBack();
  await page.waitForURL('**' + path);
  await page.getByRole('button', { name: '更多操作' }).press('Enter');
  await page.getByRole('button', { name: '永久删除', exact: true }).press('Enter');
  await read.waitFor({ timeout: 3_000 });
  const resumedBeforeRead = await confirm.count() === 0 && writes.length === 2;
  await read.press('Enter');
  const readBack = await dialog.getByRole('status').textContent();
  await dialog.getByRole('button', { name: '按原请求重试' }).press('Enter');
  const notice = await page.getByRole('status').filter({ hasText: '已永久删除' }).textContent();
  await page.waitForURL('**/tasks');
  const replayed = writes[1]?.key === writes[2]?.key && writes[1]?.query === writes[2]?.query;
  expect(JSON.stringify({ stale, beforeRefresh, uncertainty, resumedBeforeRead, readBack, notice, statuses: writes.map(write => write.status),
    newKeyAfterRefresh: writes[0]?.key !== writes[1]?.key, replayed, finalStatus: (await request('GET', path)).status },
    null, 2) + '\n').toMatchSnapshot('task-deletion-read-back.json');
});

test('任务删除确认后立刻回原筛选，提示到期前后的键盘操作都生效', async ({ page, service }) => {
  const { createTask } = await goalTestSession(page, service);
  for (let index = 1; index <= 18; index++) {
    await createTask({ name: '删除定位 ' + String(index).padStart(2, '0') });
  }
  await createTask({ name: '不在原筛选里的任务' });
  await page.goto(service.url + '/tasks?q=删除定位&sort=NAME');
  const target = page.getByRole('link', { name: '删除定位 12', exact: true });
  await target.scrollIntoViewIfNeeded();
  await target.focus();
  const originalScroll = await page.evaluate(() => window.scrollY);
  await target.press('Enter');
  await page.getByRole('button', { name: '更多操作' }).press('Enter');
  await page.getByRole('button', { name: '永久删除', exact: true }).press('Enter');
  await page.clock.install();
  await page.getByRole('dialog').getByRole('button', { name: '永久删除', exact: true }).press('Enter');
  const feedback = page.getByRole('status').filter({ hasText: '已永久删除「删除定位 12」' });
  await feedback.waitFor();
  const resultLocation = new URL(page.url());
  const successAt = [resultLocation.pathname.startsWith('/tasks/') ? '任务详情' : resultLocation.pathname,
    resultLocation.searchParams.get('q'), resultLocation.searchParams.get('sort')];
  expect(JSON.stringify(successAt, null, 2) + '\n').toMatchSnapshot('task-deletion-result-route.json');

  const neighbor = page.getByRole('link', { name: '删除定位 13', exact: true });
  await page.waitForFunction(() => document.activeElement?.textContent?.includes('删除定位 13'));
  const anchor = await neighbor.evaluate((item, originalScroll) => {
    const bounds = item.getBoundingClientRect();
    return { scrolled: window.scrollY > 0, nearOriginalScroll: Math.abs(window.scrollY - originalScroll) <= bounds.height,
      focus: item === document.activeElement, fullyVisible: bounds.top >= 0 && bounds.bottom <= innerHeight };
  }, originalScroll);
  const firstAnnouncement = await feedback.count();
  await page.keyboard.press('Tab');
  const focusBeforeExpiry = page.locator(':focus');
  const beforeExpiry = await focusBeforeExpiry.getAttribute('aria-label') ?? await focusBeforeExpiry.textContent();
  await page.clock.fastForward(4_100);
  await feedback.waitFor({ state: 'hidden' });
  await page.keyboard.press('Shift+Tab');
  const afterExpiry = await page.locator(':focus').textContent();
  expect(JSON.stringify({ anchor, firstAnnouncement, beforeExpiry, afterExpiry,
    stayed: page.url() === resultLocation.href, deletedLink: await target.count(), announcementsAfterExpiry: await feedback.count() },
    null, 2) + '\n').toMatchSnapshot('task-deletion-list-focus.json');
});

test('从任务比较表永久删除后，保留比较条件并聚焦相邻任务', async ({ page, service }, info) => {
  const { createTask, request } = await goalTestSession(page, service);
  const targetId = await createTask({ name: '比较删除 02' });
  await createTask({ name: '比较删除 01' });
  await createTask({ name: '比较删除 03' });
  await createTask({ name: '其他任务' });
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto(service.url + '/tasks');
  const search = page.getByRole('searchbox', { name: '搜索名称' });
  await search.fill('比较删除');
  await page.getByRole('button', { name: '排序字段：截止日期' }).click();
  await page.getByRole('menuitemradio', { name: '名称' }).press('Enter');
  await page.getByRole('button', { name: '排序方向：正序' }).click();
  await page.getByRole('button', { name: '完整对比', exact: true }).click();
  const tableScroll = page.getByRole('region', { name: '任务比较表' });
  await tableScroll.evaluate(region => { region.scrollLeft = 70; });
  await page.getByRole('link', { name: '比较删除 02' }).press('Enter');
  await page.getByRole('button', { name: '更多操作' }).press('Enter');
  await page.getByRole('button', { name: '永久删除', exact: true }).press('Enter');
  await page.getByRole('dialog', { name: /^永久删除任务/ }).getByRole('button', { name: '永久删除' }).press('Enter');
  await page.getByText('共 2 项', { exact: true }).waitFor();
  const notice = page.getByRole('status').filter({ hasText: '已永久删除' });
  await notice.waitFor();
  await page.getByRole('link', { name: '比较删除 01' }).and(page.locator(':focus')).waitFor();
  const result = {
    path: new URL(page.url()).pathname,
    query: await search.inputValue(),
    sorting: await page.getByRole('button', { name: '排序字段：名称' }).textContent().then(text => text.trim()),
    direction: await page.getByRole('button', { name: '排序方向：逆序' }).getAttribute('aria-label'),
    remaining: await tableScroll.locator('.task-link').allTextContents(),
    comparisonMode: await page.getByRole('button', { name: '紧凑列表', exact: true }).textContent(),
    scrollLeft: await tableScroll.evaluate(region => region.scrollLeft),
    horizontalPageOverflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    focus: await page.locator(':focus').allTextContents(),
    notice: await notice.allTextContents(),
    deletedReadBack: (await request('GET', '/tasks/' + targetId)).status,
  };
  await page.screenshot({ path: info.outputPath('deletion-return-390.png'), animations: 'disabled' });
  await page.reload();
  await page.getByText('共 2 项', { exact: true }).waitFor();
  expect(JSON.stringify({ ...result, noticesAfterReload: await notice.count() }, null, 2) + '\n')
    .toMatchSnapshot('task-table-deletion-return.json');
});

test('比较表删除最后一项后，焦点落到清除条件或新建入口', async ({ page, service }) => {
  const { createGoal, createTask } = await goalTestSession(page, service);
  await page.goto(service.url + '/tasks');
  await page.getByText('还没有任务', { exact: true }).waitFor();
  const initialEmpty = await page.getByText('还没有任务', { exact: false }).isVisible();
  const { goalId } = (await createGoal({ name: '删除测试目标' })).goal.goal;
  await createTask({ name: '目标内唯一任务', attributions: [{ goalId }] });
  await createTask({ name: '比较表最后一项' });
  await page.reload();
  const removeFromTable = async (name: string) => {
    await page.getByRole('link', { name, exact: true }).press('Enter');
    await page.getByRole('button', { name: '更多操作' }).press('Enter');
    await page.getByRole('button', { name: '永久删除', exact: true }).press('Enter');
    await page.getByRole('dialog', { name: /^永久删除任务/ }).getByRole('button', { name: '永久删除' }).press('Enter');
  };
  await page.getByRole('button', { name: '筛选', exact: true }).click();
  const filter = page.getByRole('dialog', { name: '筛选任务' });
  await filter.getByRole('combobox', { name: '目标', exact: true }).selectOption({ label: '删除测试目标' });
  await filter.getByRole('button', { name: '应用', exact: true }).click();
  await removeFromTable('目标内唯一任务');
  await page.getByRole('button', { name: '清除搜索与筛选' }).waitFor();
  const filteredEmpty = { focus: await page.locator(':focus').allTextContents(),
    retainedFilter: await page.getByRole('button', { name: '移除目标 · 删除测试目标' }).isVisible() };
  await page.keyboard.press('Enter');
  await removeFromTable('比较表最后一项');
  const newTask = page.getByRole('button', { name: '新建任务', exact: true });
  await newTask.and(page.locator(':focus')).waitFor();
  const focused = await page.locator(':focus').allTextContents();
  await page.keyboard.press('Enter');
  const createDialog = page.getByRole('dialog', { name: '新建任务' });
  await createDialog.waitFor();
  const pathname = new URL(page.url()).pathname;
  expect(JSON.stringify({ initialEmpty, filteredEmpty, focused, path: pathname,
    createEntry: await createDialog.isVisible() }, null, 2) + '\n').toMatchSnapshot('task-table-deletion-empty.json');
});

test('删除回执晚到时只在新页面播报，保留用户已经选择的焦点', async ({ page, service }) => {
  const { createTask, request } = await goalTestSession(page, service);
  const taskId = await createTask({ name: '待收取删除回执' });
  const previousTask = await createTask({ name: '先前查看的任务' });
  const path = '/tasks/' + taskId;
  const responseReady = Promise.withResolvers<number>();
  const releaseReceipt = Promise.withResolvers<void>();
  await page.route(url => url.pathname === '/api' + path, async route => {
    if (route.request().method() !== 'DELETE') return route.continue();
    const response = await route.fetch();
    responseReady.resolve(response.status());
    await releaseReceipt.promise;
    await route.fulfill({ response });
  });
  await page.goto(service.url + '/tasks/' + previousTask);
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '返回任务' }).click();
  await page.getByRole('link', { name: /^待收取删除回执/ }).click();
  await page.getByRole('button', { name: '更多操作' }).press('Enter');
  await page.getByRole('button', { name: '永久删除', exact: true }).press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: '永久删除', exact: true }).press('Enter');
  let result: { status: number; confirmed: number; intact: boolean; notices: number; focus: boolean };
  try {
    const status = await responseReady.promise;
    await page.goBack();
    await page.waitForURL('**/tasks');
    await page.goBack();
    await page.waitForURL('**/tasks/' + previousTask);
    const trigger = page.getByRole('button', { name: '更多操作' });
    await trigger.focus();
    const before = page.url();
    releaseReceipt.resolve();
    const notice = page.getByRole('status').filter({ hasText: '已永久删除「待收取删除回执」' });
    await notice.waitFor({ timeout: 3_000 });
    result = { status, confirmed: (await request('GET', path)).status, intact: page.url() === before,
      notices: await notice.count(), focus: await trigger.evaluate(node => node === document.activeElement) };
  } finally {
    releaseReceipt.resolve();
  }
  expect(JSON.stringify(result, null, 2) + '\n').toMatchSnapshot('task-deletion-left-journey.json');
});

test.describe('正式画板', () => {
  test.skip(process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL !== '1', '只在严格视觉门禁核对正式画板');

  test('任务删除弹窗对照双视口正式画板', { tag: '@formal-task-deletion-visual' }, async ({ page, service }, info) => {
    const { createTask } = await goalTestSession(page, service);
    const taskId = await createTask({ name: '整理电脑文件' });
    // 既有参考画板对应升级前无归属的任务。
    clearLegacyTaskAttribution((await service.readWorkspace()).database.path, taskId);
    const visual = [];

    async function compare(dialog: Locator) {
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        await page.evaluate(() => document.fonts.ready);
        const screen = await page.screenshot({ animations: 'disabled' });
        const bounds = await dialog.boundingBox();
        if (!bounds) throw new Error('删除弹窗不可见');
        const left = Math.round(bounds.x);
        const top = Math.round(bounds.y);
        const label = 'task-deletion-preview-' + viewport.width;
        const reference = await readFile(info.snapshotPath(label + '.png'));
        const { differingPixels } = await componentEvidence(info, label, screen, reference,
          { left, top, right: left + 520, bottom: top + 268 }, {});
        const overflow = await dialog.evaluate(element => [
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
          element.scrollWidth - element.clientWidth,
        ]);
        visual.push({ viewport: viewport.width, size: [Math.round(bounds.width), Math.round(bounds.height)], overflow,
          withinTolerance: differingPixels <= formalTolerance });
      }
    }

    await page.goto(service.url + '/tasks/' + taskId);
    await page.getByRole('button', { name: '更多操作' }).click();
    await page.getByRole('button', { name: '永久删除' }).click();
    const taskDialog = page.getByRole('dialog', { name: '永久删除任务「整理电脑文件」？' });
    await taskDialog.getByRole('button', { name: '永久删除' }).waitFor();
    await compare(taskDialog);

    expect(JSON.stringify(visual, null, 2) + '\n').toMatchSnapshot('permanent-goal-task-formal.json');
  });
});

test('删除预览区分规则适用范围缩小和停用，并拒绝过时的规则影响', async ({ page, service }) => {
  const { createGoal, data, mcp, request } = await goalTestSession(page, service)
  const removed = (await createGoal({ name: '结束目标' })).goal.goal
  const remaining = (await createGoal({ name: '保留目标' })).goal.goal
  const path = '/goals/' + removed.goalId
  const preview = () => data('POST', path + '/deletion-preview')
  await data('POST', '/rules', { body: '单目标规则', goalIds: [removed.goalId], dateFrom: '2026-11-19', dateTo: '2026-11-23' }, mcp)
  const old = await preview()
  await data('POST', '/rules', { body: '跨目标规则', goalIds: [removed.goalId, remaining.goalId], dateFrom: '2026-11-19', dateTo: '2026-11-23' }, mcp)
  const remove = (previewBasis: string) => request('DELETE', path + '?' + new URLSearchParams({
    baseVersion: String(removed.version), previewBasis,
  }))
  const stale = await remove(old.previewBasis)
  const current = await preview()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/goals/' + removed.goalId)
  await page.getByRole('button', { name: '目标更多操作' }).click()
  await page.getByRole('menuitem', { name: '删除目标' }).click()
  const dialog = page.getByRole('alertdialog')
  await dialog.getByRole('button', { name: /将自动停用的规则/ }).click()
  await dialog.getByRole('button', { name: /适用范围将缩小的规则/ }).click()
  const shown = await dialog.getByRole('listitem').filter({ hasText: /单目标规则|跨目标规则/ }).allTextContents()
  const overflow = await dialog.evaluate(element => element.scrollWidth - element.clientWidth)
  const deleted = await remove(current.previewBasis)
  const rules = await data('GET', '/rules?includeDisabled=true') as import('../src/features/rule/types/rule').RuleList
  const names = (rows?: { name: string }[]) => rows?.map(({ name }) => name) ?? null
  expect(JSON.stringify({
    preview: [names(current.rulesToDisable), names(current.rulesWithReducedScope)],
    browser: { shown, overflow }, stale: [stale.status, stale.body.code], deleted: deleted.status,
    rules: rules.items.map(rule => [rule.body, rule.status, rule.scope.goals.map(({ goal }) => goal.name)])
      .sort(([left], [right]) => String(left).localeCompare(String(right), 'zh-CN')),
  }, null, 2) + '\n').toMatchSnapshot('goal-deletion-rule-scope.json')
})
