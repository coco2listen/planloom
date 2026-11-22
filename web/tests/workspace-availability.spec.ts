import { expect } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';

test('数据库不可用时设置仍能显示规划空间原因，连接恢复后读回业务设置', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/settings?category=data-snapshot');
  await page.getByRole('button', { name: '复制规划空间位置' }).waitFor();
  const settings = await service.withoutDatabase(async () => {
    const refresh = page.waitForResponse(response => new URL(response.url()).pathname === '/api/settings/planning-space', { timeout: 15_000 });
    await page.getByRole('button', { name: /刷新状态/ }).click();
    const read = await refresh;
    await page.getByRole('button', { name: '服务异常，刷新状态' }).waitFor();
    const { data } = await read.json();
    const health = await service.health();
    const problem = page.getByRole('alert').filter({ hasText: '规划空间数据库不可用' });
    await problem.waitFor();
    return { status: health.status, keys: Object.keys(health).sort(), http: read.status(), workspace: data.status,
      pathMatches: data.directory === service.workspace, reason: await problem.ariaSnapshot(),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) };
  });
  await page.getByRole('button', { name: '已连接，刷新状态' }).waitFor();
  await page.getByRole('link', { name: '业务日期', exact: true }).click();
  const readAgain = page.getByRole('button', { name: '修改日界与时区' });
  await readAgain.waitFor();
  expect(JSON.stringify({ settings, resumed: await readAgain.isEnabled() }, null, 2) + '\n').toMatchSnapshot('workspace-availability-trim.json');
});
