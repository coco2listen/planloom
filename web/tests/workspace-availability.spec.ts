import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { variantEvidence } from './visual-evidence'

test('已打开设置区分数据库异常、连接中断和规划空间未初始化', async ({ page, service }, info) => {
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
  const change = settings.getByRole('button', { name: '修改日界与时区' });
  await change.waitFor();
  const degraded = await service.withoutDatabase(async () => {
    const notification = page.waitForResponse(response => new URL(response.url()).pathname === '/api/settings/business-day', { timeout: 10_000 });
    await page.getByRole('button', { name: /刷新状态/ }).click();
    const failedRead = await notification;
    await page.getByRole('button', { name: '服务异常，刷新状态' }).waitFor();
    await settings.getByText('保留上次读取的业务日期配置。').waitFor();
    const health = await service.health();
    const config = JSON.parse(await readFile(resolve(service.home, 'config.json'), 'utf8'));
    const businessChangeEnabled = await change.isEnabled();
    const degradedVisual = [];
    const fresh = await page.context().newPage();
    try {
      await fresh.goto(service.url + '/settings');
      await fresh.getByText('数据库暂时不可用，无法读取业务日期设置。', { exact: true }).waitFor();
      for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
        await fresh.setViewportSize(viewport);
        await fresh.evaluate(() => document.fonts.ready.then(() => undefined));
        const suffix = viewport.width === 1440 ? '' : '_1366×768';
        const reference = await readFile(new URL(
          '../../.scratch/planloom-figma-ia/assets/review/candidate/settings_变体_服务异常' + suffix + '.png', import.meta.url));
        const comparison = await variantEvidence(info, '设置服务异常-' + viewport.width,
          await fresh.screenshot({ animations: 'disabled' }), reference, { top: 56 });
        degradedVisual.push({
          viewport,
          overflow: await fresh.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
          withinBoardTolerance: comparison.differingPixels <= 3_000,
        });
      }
    } finally {
      await fresh.close();
    }
    await page.getByRole('link', { name: 'AI 集成', exact: true }).click();
    const ai = page.getByRole('region', { name: 'AI 集成', exact: true });
    const install = ai.getByRole('button', { name: '安装全部', exact: true });
    await install.waitFor();
    const integrationInstallEnabled = await install.isEnabled();
    const workspaceRead = page.waitForResponse(response => new URL(response.url()).pathname === '/api/planning-space');
    await page.getByRole('link', { name: '数据与快照', exact: true }).click();
    const pathResponse = await workspaceRead;
    const path = (await pathResponse.json()).data.location.path;
    const dataSettings = page.getByRole('region', { name: '数据与快照', exact: true });
    const copy = dataSettings.getByRole('button', { name: '复制规划空间位置', exact: true });
    await copy.waitFor();
    return {
      health: { status: health.status, initialized: health.initialized, keys: Object.keys(health).sort() },
      settingsHttp: failedRead.status(),
      settingsCode: (await failedRead.json()).code,
      pathHttp: pathResponse.status(),
      pathMatches: path === config.workspace && path === service.workspace,
      businessChangeEnabled,
      degradedVisual,
      integrationInstallEnabled,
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
