import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test('作息读取中显示状态，隔离服务断开后保留作息并停用编辑', async ({ page, service }) => {
  await goalTestSession(page, service);
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route('**/api/schedule', async route => {
    await promise;
    await route.continue();
  });
  await page.goto(service.url + '/schedule');
  await page.getByText('正在读取作息…', { exact: true }).waitFor({ state: 'attached' });
  const loading = await page.getByText('正在读取作息…', { exact: true }).textContent();
  resolve();
  await page.getByRole('button', { name: '编辑基础模板' }).waitFor();
  await service.stopProcess();
  const retention = page.getByText('保留上次读取的作息。编辑与保存暂停，连接恢复后会重新读取。', { exact: true });
  await retention.waitFor();
  const states = await Promise.all(['编辑基础模板', '新建作息例外', '管理标签', '编辑偏好'].map(async name =>
    [name, await page.getByRole('button', { name, exact: true }).isDisabled()]));
  expect(JSON.stringify({ loading, retention: await retention.textContent(), states,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }, null, 2) + '\n')
    .toMatchSnapshot('schedule-connection-trim.json');
});

test('恢复已停用的内置标签时拒绝同名冲突并保留两条记录', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  const tags = await data('GET', '/activity-tags');
  const free = tags.items.find(({ builtinCode }: { builtinCode: string }) => builtinCode === 'FREE');
  await data('POST', '/activity-tags/' + free.activityTagId + '/disable', { baseVersion: free.version });
  await data('POST', '/activity-tags', { name: '自由', category: 'LIFE', colorKey: 'free' });
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '管理标签' }).click();
  const manager = page.getByRole('dialog', { name: '管理标签' });
  await manager.getByRole('button', { name: '恢复启用自由' }).click();
  const confirmation = await manager.getByRole('region', { name: '确认标签操作' }).ariaSnapshot();
  const response = page.waitForResponse(candidate => candidate.request().method() === 'POST'
    && candidate.url().endsWith('/' + free.activityTagId + '/enable'));
  await manager.getByRole('button', { name: '确认恢复启用' }).click();
  const result = await response;
  const problem = await result.json();
  const feedback = manager.getByText(problem.detail, { exact: true });
  await feedback.waitFor();
  const latest = await data('GET', '/activity-tags?includeDisabled=true');
  expect(JSON.stringify({ confirmation, result: [result.status(), problem.code, await feedback.textContent()],
    tags: latest.items.filter(({ name }: { name: string }) => name === '自由')
      .map(({ builtinCode, disabledAt }: { builtinCode: string | null; disabledAt: string | null }) => [builtinCode, Boolean(disabledAt)]),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }, null, 2) + '\n')
    .toMatchSnapshot('schedule-tag-restore-trim.json');
});

test('作息保存响应丢失后读回并按原幂等键重试，只新增一个历史版本', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '编辑基础模板' }).click();
  await page.getByLabel('基础模板时段 1 开始', { exact: true }).fill('16:00');
  await page.getByLabel('基础模板时段 1 结束', { exact: true }).fill('17:00');
  await page.getByLabel('基础模板时段 1 活动标签', { exact: true }).selectOption({ label: '工作' });
  const keys: string[] = [];
  let firstSave: number | undefined;
  await page.route('**/api/schedule/template', async route => {
    keys.push((await route.request().allHeaders())['idempotency-key']);
    if (keys.length > 1) {
      await route.continue();
      return;
    }
    firstSave = (await route.fetch()).status();
    await route.abort('failed');
  });
  await page.getByRole('button', { name: '保存作息' }).click();
  await page.getByRole('button', { name: '确认保存' }).click();
  const readBack = page.getByRole('button', { name: '读回作息', exact: true });
  await readBack.waitFor();
  const retry = page.getByRole('button', { name: '按原请求重试' });
  const locked = await retry.isDisabled();
  await readBack.click();
  await retry.click();
  await page.getByText('基础模板已保存', { exact: true }).waitFor();
  const history = await data('GET', '/schedule/template/versions');
  expect(JSON.stringify({ firstSave, locked, attempts: keys.length, sameKey: keys[0] === keys[1], versions: history.total,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }, null, 2) + '\n')
    .toMatchSnapshot('schedule-uncertain-save-trim.json');
});
