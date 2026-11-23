import { expect } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';

test('数据库不可用时设置仍能显示原因，连接恢复后读回业务设置，服务停止后显示断连', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/settings?category=data-snapshot');
  await page.getByRole('button', { name: '复制规划空间位置' }).waitFor();
  const actions = page.locator('.topbar-actions');
  async function measureOverflow() {
    const viewport = page.viewportSize()!;
    const overflow: Record<number, number> = {};
    for (const width of [viewport.width, 760, 735]) {
      await page.setViewportSize({ ...viewport, width });
      overflow[width] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    }
    await page.setViewportSize(viewport);
    return overflow;
  }
  const settings = await service.withoutDatabase(async () => {
    const refresh = page.waitForResponse(response => new URL(response.url()).pathname === '/api/settings/planning-space', { timeout: 15_000 });
    await actions.getByRole('button', { name: /刷新状态/ }).click();
    const read = await refresh;
    const degraded = actions.getByRole('button', { name: '服务异常，刷新状态', exact: true });
    await degraded.waitFor();
    const { data } = await read.json();
    const health = await service.health();
    const problem = page.getByRole('alert').filter({ hasText: '规划空间数据库不可用' });
    await problem.waitFor();
    await expect.soft(actions).toHaveScreenshot('topbar-connection-degraded.png', { maxDiffPixels: 8 });
    return { status: health.status, keys: Object.keys(health).sort(), http: read.status(), workspace: data.status,
      pathMatches: data.directory === service.workspace, reason: await problem.ariaSnapshot(),
      connection: await degraded.ariaSnapshot(), overflow: await measureOverflow() };
  });
  await page.getByRole('button', { name: '已连接，刷新状态' }).waitFor();
  await page.getByRole('link', { name: '业务日期', exact: true }).click();
  const readAgain = page.getByRole('button', { name: '修改日界与时区' });
  await readAgain.waitFor();
  const resumed = await readAgain.isEnabled();
  await service.stopProcess();
  const disconnected = actions.getByRole('button', { name: '服务不可用，刷新状态', exact: true });
  await disconnected.waitFor();
  await expect.soft(actions).toHaveScreenshot('topbar-connection-unavailable.png', { maxDiffPixels: 8 });
  const unavailable = { connection: await disconnected.ariaSnapshot(), overflow: await measureOverflow() };
  expect(JSON.stringify({ settings, resumed, unavailable }, null, 2) + '\n')
    .toMatchSnapshot('workspace-availability-trim.json');
});
