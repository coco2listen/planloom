import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { test } from './isolated-server';

test('永久删除目标解除归属后可删除任务，重放与版本冲突通过 HTTP 返回', async ({ page, service }) => {
  await page.goto(service.url + '/setup');
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByRole('button', { name: '确认创建' }).click();
  await page.waitForURL(/\/day\//);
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
  const goal = (await ok(send('POST', 'goals', { name: '删除目标观察', phases: [] }, mcp))).goal.goal;
  const task = (await ok(send('POST', 'tasks', {
    name: '删除任务观察', attributions: [{ goalId: goal.goalId }],
  }, mcp)));
  const goalPath = 'goals/' + goal.goalId;
  const taskPath = 'tasks/' + task.taskId;
  const preview = (path: string) => ok(send('POST', path + '/deletion-preview'));
  const basis = await preview(goalPath);
  const remove = (path: string, version: number, token: string, key = randomUUID()) =>
    send('DELETE', path + '?' + new URLSearchParams({ baseVersion: String(version), previewBasis: token }), undefined, web, key);
  const code = (r: {status: number; body: {code: string}}) => [r.status, r.body.code];
  const staleVersion = await remove(goalPath, 100, basis.previewBasis);
  const goalKey = randomUUID();
  const removedGoal = await remove(goalPath, 0, basis.previewBasis, goalKey);
  const repeatedGoal = await remove(goalPath, 0, basis.previewBasis, goalKey);
  const goalWrite = await send('PATCH', goalPath, { baseVersion: 0, name: '已删除' }, mcp);
  const taskBasis = await preview(taskPath);
  const taskKey = randomUUID();
  const removedTask = await remove(taskPath, 1, taskBasis.previewBasis, taskKey);
  const repeatedTask = await remove(taskPath, 1, taskBasis.previewBasis, taskKey);
  const taskWrite = await send('PATCH', taskPath, { baseVersion: 1, name: '已删除' }, mcp);
  expect(JSON.stringify({
    goal: [basis.deletable, basis.tasksBecomingIndependent.map((item: { name: string }) => item.name),
      code(staleVersion), code(removedGoal), code(repeatedGoal), code(goalWrite)],
    task: [taskBasis.deletable, taskBasis.attributionGoals, code(removedTask), code(repeatedTask), code(taskWrite)],
  }, null, 2) + '\n').toMatchSnapshot('permanent-goal-task.json');
});
