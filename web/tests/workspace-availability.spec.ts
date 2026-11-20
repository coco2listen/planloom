import { expect } from '@playwright/test'
import { test } from './isolated-server'

test('已打开设置区分数据库异常、连接中断和规划空间未初始化', async ({ page, service }) => {
  await page.goto(service.url + '/day/2026-11-19');
  await page.waitForURL(/\/setup$/);
  const redirectedBeforeSetup = new URL(page.url()).pathname;
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByRole('button', { name: '确认创建', exact: true }).click();
  await page.waitForURL(/\/day\/2026-11-19$/);
  await page.getByRole('link', { name: '设置', exact: true }).click();

  const settings = page.getByRole('region', { name: '业务日期', exact: true });
  const heading = settings.getByRole('heading', { name: '业务日界与业务时区' });
  await heading.waitFor();
  const degraded = await service.withoutDatabase(async () => {
    const notification = page.waitForResponse(response => new URL(response.url()).pathname === '/api/settings/business-day', { timeout: 10_000 });
    await page.getByRole('button', { name: /刷新状态/ }).click();
    const failedRead = await notification;
    await page.getByRole('button', { name: '服务异常，刷新状态' }).waitFor();
    await settings.getByText('保留上次读取的业务日期配置。').waitFor();
    const workspaceRead = page.waitForResponse(response => new URL(response.url()).pathname === '/api/planning-space');
    await page.getByRole('link', { name: '数据与快照', exact: true }).click();
    const pathResponse = await workspaceRead;
    const path = (await pathResponse.json()).data.location.path;
    const dataSettings = page.getByRole('region', { name: '数据与快照', exact: true });
    const copy = dataSettings.getByRole('button', { name: '复制规划空间位置', exact: true });
    await copy.waitFor();
    return {
      settingsHttp: failedRead.status(),
      settingsCode: (await failedRead.json()).code,
      pathHttp: pathResponse.status(),
      pathMatches: path === service.workspace,
      copyAvailable: await copy.isEnabled(),
    };
  });

  await service.stopProcess();
  await page.getByRole('button', { name: '连接中断，刷新状态' }).waitFor();
  const disconnected = {
    cachedWorkspace: await page.getByRole('button', { name: '复制规划空间位置', exact: true }).count(),
    cachedHint: await page.getByText('连接中断，保留上次读取的内容。').count(),
  };

  // 延后健康检查的响应，让真实 409 先送达已打开的读取区。
  let releaseHealth = () => {};
  const waitForRelease = new Promise<void>(resolve => { releaseHealth = resolve; });
  await page.route('**/api/health', async route => {
    await waitForRelease;
    await route.continue();
  });
  let notInitialized;
  try {
    await service.restartUninitialized();
    const read = page.waitForResponse(response => new URL(response.url()).pathname === '/api/planning-space',
      { timeout: 10_000 });
    await page.getByRole('button', { name: /刷新状态/ }).click();
    notInitialized = await read;
    await page.getByRole('heading', { name: '规划空间尚未初始化' }).waitFor();
  } finally {
    releaseHealth();
  }
  const lost = {
    status: notInitialized.status(),
    code: (await notInitialized.json()).code,
    mainNavigation: await page.getByRole('navigation', { name: '主导航' }).count(),
    setupAction: await page.getByRole('link', { name: '前往初始化' }).count(),
  };

  expect(JSON.stringify({ redirectedBeforeSetup, degraded, disconnected, lost }, null, 2) + '\n').toMatchSnapshot('workspace-availability.json');
});
