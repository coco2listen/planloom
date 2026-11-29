import { randomUUID } from 'node:crypto';
import { expect, type APIResponse } from '@playwright/test';
import { openDayExecution } from './day-plan-interactions';
import { prepareWorkspace, test } from './isolated-server'

async function data(response: APIResponse) {
  const body = await response.json();
  if (!response.ok()) throw new Error(`HTTP ${response.status()} ${JSON.stringify(body)}`);
  return body.data;
}

test('任务完成保留子任务、快照五轮复习间隔并可撤销和归档', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const cookie = (await page.context().cookies()).find(entry => entry.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  const url = service.url + '/api/';
  const post = (path: string, body: object, headers: Record<string, string> = web, key = randomUUID()) =>
    page.request.post(url + path, { data: body, headers: { ...headers, 'Idempotency-Key': key } });
  const create = async (body: object) => (await data(await post('tasks', body, mcp))).taskId as string;
  const detail = async (id: string) => data(await page.request.get(url + 'tasks/' + id, { headers: web }));
  const parent = await create({ name: '实现订单接口', completionCriteria: '主要分支有单元测试', needsReview: true });
  const child = await create({ name: '编写订单服务单元测试', parentTaskId: parent });
  const successor = await create({ name: '部署订单服务', dependencies: [{ dependsOnTaskId: parent }] });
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

test('任务详情可撤销活动入口的完成确认，并整理已取消任务的归档状态', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const cookie = (await page.context().cookies()).find(entry => entry.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  const tags = await data(await page.request.get(service.url + '/api/activity-tags', { headers: web }));
  const activityTagId = tags.items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  const created = await data(await page.request.post(service.url + '/api/tasks', {
    data: { name: '回看订单接口', needsReview: true, activityTagId },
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
