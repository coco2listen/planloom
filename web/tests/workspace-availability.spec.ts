import { expect } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';
import { compareBaselineScreenshots } from './visual-evidence';

test('数据库不可用时设置仍能显示原因，连接恢复后读回业务设置，服务停止后显示断连', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/settings?category=business-day');
  await page.getByRole('button', { name: '复制规划空间位置' }).waitFor();
  const businessDay = page.getByRole('region', { name: '业务日期', exact: true });
  const boundary = businessDay.getByRole('combobox', { name: '日界（整点）', exact: true });
  const timeZone = businessDay.getByRole('combobox', { name: '业务时区', exact: true });
  await boundary.waitFor();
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
    await page.waitForURL('**/settings?category=data');
    const badge = page.getByRole('button', { name: '数据库不可用', exact: true });
    await badge.click();
    const problem = page.getByRole('alertdialog', { name: '数据库无法打开' });
    const reason = (await problem.ariaSnapshot()).replaceAll(service.userHome, '<隔离目录>');
    await problem.getByRole('button', { name: '关闭' }).click();
    const change = page.getByRole('button', { name: '更换位置' });
    await change.click();
    const form = page.getByRole('dialog', { name: '更换规划空间位置' });
    const move = form.getByRole('radio', { name: '搬迁当前数据' });
    const create = form.getByRole('radio', { name: '在新位置新建空规划空间' });
    const recovery = { moveDisabled: await move.isDisabled(), newSelected: await create.isChecked(),
      removeControls: await form.getByRole('checkbox').count() };
    await form.getByRole('textbox', { name: '新位置' }).fill(service.userHome + '/new-space');
    await form.getByRole('button', { name: '确认更换' }).click();
    const prompt = page.getByRole('dialog', { name: '现在重启 Planloom？' });
    const restartAvailable = await prompt.getByRole('button', { name: '现在重启' }).isEnabled();
    await prompt.getByRole('button', { name: '稍后' }).click();
    await change.click();
    const pending = page.getByRole('dialog', { name: '已安排更换' });
    await pending.getByRole('button', { name: '取消更换' }).click();
    await form.getByRole('button', { name: '取消', exact: true }).click();
    const currentQuery = new URL(page.url()).search;
    const disabledBusinessWrite = { boundary: await boundary.isDisabled(), timeZone: await timeZone.isDisabled() };
    if (compareBaselineScreenshots) {
      await expect.soft(actions).toHaveScreenshot('topbar-connection-degraded.png', { maxDiffPixels: 8 });
    }
    return { status: health.status, keys: Object.keys(health).sort(), http: read.status(), workspace: data.status,
      pathMatches: data.directory === service.workspace, reason,
      currentQuery, disabledBusinessWrite, recovery, restartAvailable, pendingAfterCancel: (await service.readWorkspace()).pendingRelocation ?? null,
      connection: await degraded.ariaSnapshot(), overflow: await measureOverflow() };
  });
  await page.getByRole('button', { name: '已连接，刷新状态' }).waitFor();
  await page.getByRole('link', { name: '业务日期', exact: true }).click();
  await boundary.and(page.locator(':enabled')).waitFor();
  await timeZone.and(page.locator('input:enabled:not([readonly])')).waitFor();
  const resumed = { boundary: await boundary.isEnabled(), timeZone: await timeZone.isEnabled() };
  await service.stopProcess();
  const disconnected = actions.getByRole('button', { name: '服务不可用，刷新状态', exact: true });
  await disconnected.waitFor();
  if (compareBaselineScreenshots) {
    await expect.soft(actions).toHaveScreenshot('topbar-connection-unavailable.png', { maxDiffPixels: 8 });
  }
  const unavailable = { connection: await disconnected.ariaSnapshot(), overflow: await measureOverflow() };
  expect(JSON.stringify({ settings, resumed, unavailable }, null, 2) + '\n')
    .toMatchSnapshot('workspace-availability-trim.json');
});
