import { randomUUID } from 'node:crypto';
import { expect, type APIResponse } from '@playwright/test';
import { openDayExecution } from './day-plan-interactions';
import { prepareWorkspace, test } from './isolated-server'
import { goalTestSession, withFixtureGoal } from './goal-detail-fixture';

async function data(response: APIResponse) {
  const body = await response.json();
  if (!response.ok()) throw new Error(`HTTP ${response.status()} ${JSON.stringify(body)}`);
  return body.data;
}

test('任务完成与撤销共用对话框外壳，并在回执后只重试读回', async ({ page, service }) => {
  const { createTask } = await goalTestSession(page, service);
  const id = await createTask({ name: '核对交互完成流程', completionCriteria: '确认写入与读回' });
  const path = '/tasks/' + id;
  await page.goto(service.url + path);
  const trigger = page.getByRole('button', { name: '确认任务完成', exact: true });
  const dialog = page.getByRole('dialog');
  const next = dialog.getByRole('button', { name: '查看影响', exact: true });
  const previous = dialog.getByRole('button', { name: '上一步', exact: true });
  const impact = dialog.getByRole('heading', { name: '本次操作的影响' });
  const focused = page.locator(':focus');
  const interaction = [];
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: width === 390 ? 'reduce' : 'no-preference' });
    await trigger.click();
    await dialog.getByText('确认写入与读回').waitFor();
    await dialog.evaluate(node => node.setAttribute('data-tested-shell', 'true'));
    await page.locator('[data-slot="dialog-overlay"]').evaluate(node => node.setAttribute('data-tested-overlay', 'true'));
    await next.focus();
    await page.keyboard.press('Enter');
    const forwardFocus = await impact.and(focused).textContent();
    const sameShell = await dialog.getAttribute('data-tested-shell');
    const sameOverlay = await page.locator('[data-slot="dialog-overlay"]').getAttribute('data-tested-overlay');
    await previous.focus();
    await page.keyboard.press('Enter');
    const backwardFocus = await next.and(focused).textContent();
    await page.keyboard.press('Escape');
    const returnedFocus = await trigger.and(focused).textContent();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    interaction.push({ width, forwardFocus, sameShell, sameOverlay, backwardFocus, returnedFocus, overflow });
  }

  let writes = 0;
  let allowReadBack = false;
  await page.route('**/api' + path + '/complete', async route => {
    const response = await route.fetch({ maxRetries: 0 });
    writes++;
    await route.fulfill({ response });
  });
  await page.route('**/api' + path, async route => {
    if (writes && !allowReadBack) {
      await route.fulfill({ status: 503, contentType: 'application/problem+json',
        json: { type: 'urn:planloom:problem:internal-error', code: 'INTERNAL_ERROR', title: '暂时无法读取', status: 503 } });
    } else {
      await route.continue();
    }
  });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await next.click();
  const confirm = dialog.getByRole('button', { name: '确认完成', exact: true });
  await confirm.click();
  const failure = await dialog.getByRole('alert').textContent();
  const disabled = await confirm.isDisabled();
  allowReadBack = true;
  await dialog.getByRole('button', { name: '重新读取' }).click();
  await dialog.waitFor({ state: 'hidden' });
  const undoTrigger = page.getByRole('button', { name: '撤销完成', exact: true });
  await undoTrigger.and(focused).waitFor();
  const completed = await page.locator('.task-detail-meta').getByText('已完成').textContent();
  await undoTrigger.click();
  await dialog.evaluate(node => node.setAttribute('data-tested-shell', 'true'));
  await next.click();
  const undoSameShell = await dialog.getAttribute('data-tested-shell');
  await dialog.getByRole('button', { name: '撤销完成', exact: true }).click();
  await trigger.and(focused).waitFor();
  const restored = await page.locator('.task-detail-meta').getByText('待办').textContent();
  expect(JSON.stringify({ interaction, failure, disabled, completed, undoSameShell, restored, writes }, null, 2) + '\n')
    .toMatchSnapshot('task-completion-shell-readback.json');
});

test('任务完成保留子任务、快照五轮复习间隔并可撤销和归档', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const cookie = (await page.context().cookies()).find(entry => entry.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  const url = service.url + '/api/';
  const post = (path: string, body: object, headers: Record<string, string> = web, key = randomUUID()) =>
    page.request.post(url + path, { data: body, headers: { ...headers, 'Idempotency-Key': key } });
  const ownedTask = withFixtureGoal(page, service);
  const create = async (body: object) => (await data(await post('tasks', await ownedTask(body), mcp))).taskId as string;
  const detail = async (id: string) => data(await page.request.get(url + 'tasks/' + id, { headers: web }));
  const parent = await create({ name: '实现订单接口', completionCriteria: '主要分支有单元测试', needsReview: true });
  const child = await create({ name: '编写订单服务单元测试', parentTaskId: parent });
  const successor = await create({ name: '部署订单服务', dependencies: [{ dependsOnTaskId: parent, unmetReason: '部署需要已经实现的订单接口' }] });
  const another = await create({ name: '整理面试笔记', needsReview: true });
  const path = 'tasks/' + parent;
  const error = async (response: APIResponse) => [response.status(), (await response.json()).code];
  const beforeArchive = await error(await post(path + '/archive', { baseVersion: 0 }));
  const oldDefaultsPreview = await data(await post('tasks/' + another + '/complete/preview', { baseVersion: 0 }));
  await data(await post(path + '/pause', { baseVersion: 0 }));
  const preview = await data(await post(path + '/complete/preview', { baseVersion: 1 }));
  const key = randomUUID();
  const payload = { baseVersion: 1, previewBasis: preview.previewBasis };
  const completion = await data(await post(path + '/complete', payload, web, key));
  const archived = await data(await post(path + '/archive', { baseVersion: 2 }));
  const unarchived = await data(await post(path + '/unarchive', { baseVersion: 3 }));
  await data(await page.request.patch(url + 'repetition/settings', {
    data: { baseVersion: 0, round1Days: 2, round2Days: 4, round3Days: 8, round4Days: 15, round5Days: 31 },
    headers: { ...web, 'Idempotency-Key': randomUUID() },
  }));
  const changedDefaults = await error(await post('tasks/' + another + '/complete', {
    baseVersion: 0, previewBasis: oldDefaultsPreview.previewBasis,
  }));
  const next = await data(await post('tasks/' + another + '/complete/preview', { baseVersion: 0 }));
  await data(await post('tasks/' + another + '/complete', { baseVersion: 0, previewBasis: next.previewBasis }));
  const successorAfter = (await detail(successor)).predecessors[0].satisfied;
  const undo = await data(await post(path + '/undo-completion/preview', { baseVersion: 4 }));
  const reverted = await data(await post(path + '/undo-completion', { baseVersion: 4, previewBasis: undo.previewBasis }));
  const replay = await data(await post(path + '/complete', payload, web, key));
  const sequence = ((await detail(parent)).review.sequences)[0];
  const second = ((await detail(another)).review.sequences)[0];
  await data(await post(path + '/cancel', { baseVersion: 5 }));
  const cancelledArchive = await data(await post(path + '/archive', { baseVersion: 6 }));
  const channels = [];
  for (const action of ['complete/preview', 'complete', 'undo-completion/preview', 'undo-completion', 'archive', 'unarchive']) {
    channels.push([action, ...await error(await post(path + '/' + action, payload, mcp))]);
  }
  const snapshot = {
    preview: {
      criteria: preview.completionCriteria,
      children: preview.incompleteDescendants.map((ref: { name: string }) => ref.name),
      locked: preview.lockedFields,
      due: preview.firstReviewDueDate,
    },
    completed: [completion.task.status, completion.taskVersion, completion.reviewSequenceStarted,
      completion.reviewSequenceId === sequence.reviewSequenceId, (await detail(child)).task.status],
    archive: [beforeArchive, archived.status, Boolean(archived.archivedAt), unarchived.archivedAt,
      cancelledArchive.status, Boolean(cancelledArchive.archivedAt)],
    successors: [successorAfter, (await detail(successor)).predecessors[0].satisfied],
    undo: [undo.reviewSequenceToVoid.id === sequence.reviewSequenceId, undo.passedRoundCount,
      undo.successorsBecomingUnmet.map((ref: { name: string }) => ref.name), reverted.status,
      reverted.completedAt, sequence.status, Boolean(sequence.voidedAt)],
    replay: [replay.task.status, replay.taskVersion, replay.reviewSequenceId === sequence.reviewSequenceId],
    changedDefaults,
    intervals: [sequence, second].map(row => [row.status, row.rounds.map((round: { intervalDays: number }) => round.intervalDays)]),
    channels,
  };
  expect(JSON.stringify(snapshot, null, 2) + '\n').toMatchSnapshot('task-completion-http.json');
});

test('任务完成预览只接受非负整数版本', async ({ page, service }) => {
  const { createTask, web } = await goalTestSession(page, service);
  const taskId = await createTask({ name: '核对完成预览的基准版本' });
  const url = service.url + '/api/tasks/' + taskId + '/complete/preview';
  const outcomes = [];
  for (const baseVersion of ['0', '0.0', '0.5', '-0.5', '-1']) {
    const response = await page.request.post(url, {
      headers: { ...web, 'Content-Type': 'application/json' },
      data: '{"baseVersion":' + baseVersion + '}',
    });
    outcomes.push(`${baseVersion} ${response.status()} ${(await response.json()).code}`);
  }
  expect(outcomes.join('\n') + '\n').toMatchSnapshot('task-completion-preview-version.txt');
});

test('任务详情可撤销活动入口的完成确认，并整理已取消任务的归档状态', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const cookie = (await page.context().cookies()).find(entry => entry.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  const tags = await data(await page.request.get(service.url + '/api/activity-tags', { headers: web }));
  const activityTagId = tags.items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  const created = await data(await page.request.post(service.url + '/api/tasks', {
    data: await withFixtureGoal(page, service)({ name: '回看订单接口', needsReview: true, activityTagId }),
    headers: { ...mcp, 'Idempotency-Key': randomUUID() },
  }));
  await data(await page.request.post(service.url + '/api/days/2026-11-19/unplanned-activities', {
    data: { name: '排查订单超时', taskId: created.taskId, activityTagId },
    headers: { ...web, 'Idempotency-Key': randomUUID() },
  }));
  await page.getByRole('button', { name: '排查订单超时' }).click();
  await openDayExecution(page);
  await page.getByRole('button', { name: '确认任务完成' }).click();
  const completion = page.getByRole('dialog', { name: '确认完成「回看订单接口」？' });
  const due = await completion.getByText('第 1 轮于', { exact: false }).textContent();
  await completion.getByRole('button', { name: '确认完成' }).click();
  await completion.waitFor({ state: 'hidden' });
  await page.getByRole('link', { name: '回看订单接口' }).click();

  const undoTrigger = page.getByRole('button', { name: '撤销完成' });
  await undoTrigger.click();
  const undo = page.getByRole('dialog', { name: '撤销「回看订单接口」的完成确认？' });
  await undo.getByRole('button', { name: '查看影响' }).click();
  const warns = await undo.getByText('当前序列将作废', { exact: false }).textContent();
  await undo.getByRole('button', { name: '撤销完成' }).click();
  await undo.waitFor({ state: 'hidden' });
  await page.locator('.task-review-panel > summary').click();
  const sequence = await page.locator('.task-review-sequence-head').locator('h3, p').allTextContents();
  const more = page.getByRole('button', { name: '更多操作' });
  await more.click();
  const cancel = page.getByRole('button', { name: '取消任务', exact: true });
  await cancel.click();
  await page.getByRole('button', { name: '恢复任务' }).waitFor();
  await more.click();
  await page.getByRole('button', { name: '归档任务' }).click();
  await page.getByRole('button', { name: '取消归档' }).click();
  await page.getByRole('button', { name: '恢复任务' }).waitFor();
  const taskTitle = await page.getByRole('heading', { level: 1 }).innerText();
  const taskStatus = await page.locator('.task-detail-meta').getByText('已取消', { exact: true }).innerText();
  expect(JSON.stringify({ due, warns, sequence, taskTitle, taskStatus }, null, 2) + '\n')
    .toMatchSnapshot('task-completion-detail-browser.json');
});

test('前置任务未完成时仍可手动完成，后续任务随之满足依赖', async ({ page, service }, info) => {
  const { createTask, data } = await goalTestSession(page, service);
  const prerequisite = await createTask({ name: '复核原始资料' });
  const taskId = await createTask({ name: '提交汇总', dependencies: [{ dependsOnTaskId: prerequisite, unmetReason: '汇总需要前置材料齐备' }] });
  const successor = await createTask({ name: '分发汇总', dependencies: [{ dependsOnTaskId: taskId, unmetReason: '分发需要已经提交的汇总' }] });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(service.url + '/tasks/' + taskId);
  const scope = page.getByText('前置未完成 · 暂不可排程或开始执行', { exact: true });
  await scope.waitFor();
  await page.screenshot({ path: info.outputPath('dependency-390.png'), animations: 'disabled' });
  await page.getByRole('button', { name: '确认任务完成', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '查看影响', exact: true }).click();
  const impact = await dialog.getByText('任务依赖', { exact: true }).locator('..').innerText();
  await page.screenshot({ path: info.outputPath('completion-impact-390.png'), animations: 'disabled' });
  await dialog.getByRole('button', { name: '确认完成', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '撤销完成', exact: true }).waitFor();
  const [before, completed, after] = await Promise.all([prerequisite, taskId, successor].map(id => data('GET', '/tasks/' + id)));
  expect(JSON.stringify({
    impact,
    predecessorStatus: before.task.status,
    completedStatus: completed.task.status,
    successorStatus: after.task.status,
    successorDependencySatisfied: after.predecessors[0].satisfied,
  }, null, 2) + '\n').toMatchSnapshot('task-completion-with-dependencies.json');
});

test('从任务列表确认整项完成，取消保留待办且确认不计时', async ({ page, service }, info) => {
  const { createTask } = await goalTestSession(page, service);
  const name = '整理阅读笔记';
  const criteria = '每章写下一个问题';
  await createTask({ name, completionCriteria: criteria });
  await createTask({ name: '复核阅读材料' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(service.url + '/tasks');
  const row = page.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) });
  const trigger = row.getByRole('button', { name: '确认完成「整理阅读笔记」' });
  const dialog = page.getByRole('dialog', { name: '确认完成「整理阅读笔记」？' });

  await trigger.click();
  const shownCriteria = await dialog.getByText(criteria, { exact: true }).innerText();
  const scopeChoices = await dialog.getByRole('radio').count();
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await trigger.and(page.locator(':focus')).waitFor();
  const afterCancel = await trigger.getAttribute('aria-label');

  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: '关闭确认' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await trigger.and(page.locator(':focus')).waitFor();
  const afterClose = await trigger.getAttribute('aria-label');
  await page.keyboard.press('Space');
  await dialog.getByRole('button', { name: '确认完成', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  const completion = row.getByRole('img', { name: '已完成', exact: true });
  const afterConfirm = await completion.getAttribute('aria-label');
  await page.reload();
  const afterReload = await completion.getAttribute('aria-label');
  const otherTask = await page.getByRole('button', { name: '确认完成「复核阅读材料」' }).getAttribute('aria-label');
  const recordedTime = await row.getByRole('img', { name: '已用未记录', includeHidden: true }).getAttribute('aria-label');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.mouse.move(0, 0);
  const table = page.getByRole('table');
  await expect(table).toHaveScreenshot('task-list-completion-390.png', { animations: 'disabled' });
  await table.screenshot({ path: info.outputPath('task-list-completion-390.png'), animations: 'disabled' });
  await row.getByRole('link', { name }).click();
  await page.getByRole('heading', { name, exact: true }).waitFor();
  const executionHistory = await page.getByText('执行历史', { exact: true }).count();
  expect(JSON.stringify({ shownCriteria, scopeChoices, afterCancel, afterClose, afterConfirm, afterReload, otherTask, recordedTime, executionHistory, overflow }, null, 2) + '\n')
    .toMatchSnapshot('task-list-completion-browser.json');
});
