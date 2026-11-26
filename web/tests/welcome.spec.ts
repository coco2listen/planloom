import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { IntegrationInstallResultVO } from '../src/features/integration/types/integration';
import { codexInstall, stageCodex } from './integration-fixture';
import { test } from './isolated-server';

const path = (page: Page) => {
  const { pathname, search } = new URL(page.url());
  return pathname + search;
};
const mainNav = (page: Page) => page.getByRole('navigation', { name: '主导航' });
const categoryNav = (page: Page) => page.getByRole('navigation', { name: '设置分类' });
const completion = (page: Page) => page.getByRole('button', { name: '设置完成，返回引导', exact: true });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

function visitRead(page: Page, endpoint: string) {
  return page.waitForResponse(response => response.request().method() === 'GET'
    && new URL(response.url()).pathname === endpoint);
}

async function browserApi(page: Page, url: string) {
  const readHeaders = { Origin: url, 'Sec-Fetch-Site': 'same-origin' };
  await page.request.get(url + '/api/welcome', { headers: readHeaders });
  const cookie = (await page.context().cookies()).find(item => item.name === 'XSRF-TOKEN');
  if (!cookie) throw new Error('缺少 Web CSRF Cookie');
  const headers = { ...readHeaders, 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  return {
    read: async () => {
      const response = await page.request.get(url + '/api/welcome', { headers: readHeaders });
      return [response.status(), (await response.json()).data];
    },
    write: (endpoint: string, data: object) => page.request.post(url + endpoint, { data, headers }),
    saveTemplate: () => page.request.put(url + '/api/schedule/template', {
      headers: { ...headers, 'Idempotency-Key': 'welcome-template' },
      data: { baseSlots: [], weekdayOverrides: [] },
    }),
  };
}

test('设置进度随真实安装更新，点击后从设置返回作息引导', async ({ page, service }) => {
  const codex = await stageCodex(service);
  const api = await browserApi(page, service.url);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(service.url + '/tasks');
  await page.waitForURL('**/welcome');
  const focus = page.getByRole('region', { name: '设置 3/4', exact: true });
  const entry = focus.getByRole('link', { name: '去设置' });
  await entry.waitFor();
  const welcome = { path: path(page), focus: await focus.ariaSnapshot(), nav: await mainNav(page).count(), overflow: await overflow(page) };
  await entry.click();
  const breadcrumb = page.getByRole('navigation', { name: '首次引导 › 设置 3/4' });
  await breadcrumb.waitFor();
  await categoryNav(page).getByText('未安装', { exact: true }).waitFor();
  const settings = { path: path(page), breadcrumb: await breadcrumb.ariaSnapshot(), categories: await categoryNav(page).ariaSnapshot(),
    nav: await mainNav(page).count(), relocation: await page.getByRole('button', { name: '更换位置' }).count(),
    launchMode: await page.getByText('启动方式', { exact: true }).count(), overflow: await overflow(page) };

  const partial = await api.write('/api/integrations/install', { directory: codex.project, items: [{ client: 'CODEX', kind: 'SKILL' }] });
  const rejected = await api.write('/api/welcome/complete', { aiSkipped: true });
  await page.reload();
  await categoryNav(page).getByText('部分安装', { exact: true }).waitFor();
  const incomplete = { install: partial.status(), settings: await categoryNav(page).ariaSnapshot(),
    completion: [(await rejected.json()).code, await completion(page).count()] };

  const both = await api.write('/api/integrations/install', codexInstall(codex.project));
  const untrusted = (await both.json()).data as IntegrationInstallResultVO;
  await page.reload();
  await categoryNav(page).getByText('待信任', { exact: true }).waitFor();
  const needsTrust = { states: untrusted.status.clients.map(({ client, mcp, skills }) => [client, mcp.state, skills.state]),
    completion: await completion(page).count() };

  await codex.trust();
  await page.getByRole('textbox', { name: '项目目录' }).press('Enter');
  await completion(page).waitFor();
  const ready = { path: path(page), progress: await api.read(), categories: await categoryNav(page).ariaSnapshot(), overflow: await overflow(page) };
  await completion(page).click();
  await page.waitForURL('**/welcome');
  const schedule = page.getByRole('region', { name: '作息', exact: true });
  const scheduleLink = schedule.getByRole('link', { name: '去设置' });
  await scheduleLink.waitFor();
  const next = { path: path(page), focus: await schedule.ariaSnapshot() };
  await scheduleLink.click();
  const scheduleBreadcrumb = page.getByRole('navigation', { name: '首次引导 › 作息' });
  await scheduleBreadcrumb.waitFor();
  const schedulePage = { path: path(page), nav: await mainNav(page).count(), overflow: await overflow(page) };
  await page.getByRole('button', { name: '保存作息', exact: true }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  await scheduleBreadcrumb.getByRole('link', { name: '首次引导' }).click();
  const start = page.getByRole('button', { name: '开始规划', exact: true });
  await start.waitFor();
  const returned = { path: path(page), focus: await activeControl(page), overflow: await overflow(page) };
  await start.click();
  await page.waitForURL('**/goals');
  await mainNav(page).waitFor();
  const completed = { path: path(page), progress: await api.read(), nav: await mainNav(page).count() };
  const retry = await api.write('/api/welcome/complete', { aiSkipped: true });
  expect(JSON.stringify({ welcome, settings, incomplete, needsTrust, ready, next, schedulePage, returned, completed,
    retry: [retry.status(), (await retry.json()).data] }, null, 2) + '\n').toMatchSnapshot('welcome-progression.json');
});

function activeControl(page: Page) {
  return page.evaluate(() => {
    const control = document.activeElement;
    return [control?.tagName, control?.matches('a,button') ? control.textContent?.trim() : null,
      control?.getAttribute('href')];
  });
}

test('欢迎页接受同一客户端的安装，逐项读回时保留键盘操作', async ({ page, service }) => {
  const codex = await stageCodex(service);
  await writeFile(join(service.home, 'integration-programs.json'),
    JSON.stringify({ node: process.execPath, codex: '/usr/bin/true', claude: '/usr/bin/true' }));
  await page.setViewportSize({ width: 375, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(service.url + '/welcome');
  await page.getByRole('heading', { name: '欢迎使用 Planloom', exact: true }).waitFor();
  const api = await browserApi(page, service.url);
  const settings = page.getByRole('region', { name: '设置 3/4', exact: true });
  const schedule = page.getByRole('region', { name: '作息', exact: true });
  const start = page.getByRole('button', { name: '开始规划', exact: true });
  await settings.getByRole('link', { name: '去设置' }).waitFor();
  await page.clock.install();
  await page.keyboard.press('Tab');
  const initial = { path: path(page), focus: await activeControl(page), overflow: await overflow(page) };

  async function readBack(endpoint: string) {
    await page.clock.fastForward(5_100);
    const response = visitRead(page, endpoint);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    return response;
  }

  const split = await api.write('/api/integrations/install', { directory: codex.project,
    items: [{ client: 'CODEX', kind: 'MCP' }, { client: 'CLAUDE_CODE', kind: 'SKILL' }] });
  await codex.trust();
  const { data: splitStatus } = await (await readBack('/api/integrations')).json();
  await settings.getByText('AI 集成部分安装', { exact: true }).waitFor();
  const separated = { install: split.status(), clients: splitStatus.clients.map(({ client, mcp, skills }:
    IntegrationInstallResultVO['status']['clients'][number]) => [client, mcp.state, skills.state]),
    focus: await activeControl(page), settings: await settings.ariaSnapshot() };

  const both = await api.write('/api/integrations/install', { directory: codex.project,
    items: [{ client: 'CODEX', kind: 'SKILL' }] });
  await readBack('/api/integrations');
  await schedule.getByRole('link', { name: '去设置' }).waitFor();
  const ready = { install: both.status(), focus: await activeControl(page), overflow: await overflow(page) };

  const saved = await api.saveTemplate();
  await readBack('/api/schedule');
  await start.waitFor();
  const configured = { save: saved.status(), focus: await activeControl(page), overflow: await overflow(page),
    progress: await api.read() };
  await page.keyboard.press('Enter');
  await page.waitForURL('**/goals');
  await mainNav(page).waitFor();
  expect(JSON.stringify({ initial, separated, ready, configured,
    completed: { path: path(page), progress: await api.read() } }, null, 2) + '\n')
    .toMatchSnapshot('welcome-live-readback.json');
});

test('作息已保存时，点击设置完成后直接进入主界面', async ({ page, service }) => {
  const codex = await stageCodex(service);
  const api = await browserApi(page, service.url);
  const missingTemplate = await api.write('/api/welcome/complete', { aiSkipped: false });
  const saved = await api.saveTemplate();
  const partial = await api.write('/api/integrations/install', { directory: codex.project, items: [{ client: 'CODEX', kind: 'SKILL' }] });
  const partialRejected = await api.write('/api/welcome/complete', { aiSkipped: true });
  const installed = await api.write('/api/integrations/install', codexInstall(codex.project));
  const untrustedRejected = await api.write('/api/welcome/complete', { aiSkipped: true });
  await codex.trust();
  await page.goto(service.url + '/settings?category=local-service');
  await page.getByText('运行中（非受管进程）', { exact: true }).waitFor();
  const runtime = { path: path(page), nav: await mainNav(page).count() };
  await page.goto(service.url + '/settings?category=data-snapshot');
  await completion(page).waitFor();
  const before = { path: path(page), progress: await api.read(), nav: await mainNav(page).count() };

  // 读回作息失败时保留当前页，下一次点击可重试。
  await page.route('**/api/schedule', route => route.fulfill({
    status: 503, contentType: 'application/problem+json',
    json: { code: 'SERVICE_UNAVAILABLE', detail: '暂时无法读取作息。' },
  }), { times: 1 });
  await completion(page).click();
  const alert = page.getByRole('alert').filter({ hasText: '暂时无法读取作息。' });
  await alert.waitFor();
  const failed = { path: path(page), progress: await api.read(), canRetry: await completion(page).isEnabled() };

  await completion(page).click();
  await page.waitForURL('**/goals');
  await mainNav(page).waitFor();
  const after = { path: path(page), progress: await api.read(), nav: await mainNav(page).count() };
  const rejected = async (result: Awaited<ReturnType<typeof api.write>>) => [result.status(), (await result.json()).code];
  expect(JSON.stringify({
    prepared: { missingTemplate: await rejected(missingTemplate), saved: saved.status(),
      partial: partial.status(), partialRejected: await rejected(partialRejected),
      installed: installed.status(), untrustedRejected: await rejected(untrustedRejected) },
    runtime, before, failed, after,
  }, null, 2) + '\n')
    .toMatchSnapshot('welcome-settings-completion.json');
});

test('引导降级时仍可在新位置恢复，替换进程期间设置页保持挂载', async ({ page, service }) => {
  const api = await browserApi(page, service.url);
  const old = await service.health();
  const target = join(service.userHome, 'replacement');
  const retained = join(service.workspace, 'notes.txt');
  await writeFile(retained, '用户文件');
  const degraded = await service.withoutDatabase(async () => {
    await page.goto(service.url + '/settings?category=ai');
    await page.waitForURL('**/settings?category=data');
    const categories = categoryNav(page);
    await categories.getByText('数据库不可用', { exact: true }).waitFor();
    await categories.getByRole('link', { name: 'AI 集成 无法确认', exact: true }).waitFor();
    const completeDenied = await api.write('/api/welcome/complete', { aiSkipped: false });
    const recovery = { path: path(page), categories: await categories.ariaSnapshot(), nav: await mainNav(page).count(),
      launchMode: await page.getByText('启动方式', { exact: true }).count(),
      completeDenied: [completeDenied.status(), (await completeDenied.json()).code] };
    const change = page.getByRole('button', { name: '更换位置', exact: true });
    await change.click();
    const form = page.getByRole('dialog', { name: '更换规划空间位置' });
    const options = {
      moveDisabled: await form.getByRole('radio', { name: '搬迁当前数据' }).isDisabled(),
      newSelected: await form.getByRole('radio', { name: '在新位置新建' }).isChecked(),
      deleteOld: await form.getByRole('checkbox').count(),
    };
    await form.getByRole('textbox', { name: '新位置' }).fill(target);
    const scheduled = page.waitForResponse(response => response.url().endsWith('/relocation') && response.request().method() === 'POST');
    await form.getByRole('button', { name: '确认更换' }).click();
    const write = await scheduled;
    await page.getByRole('dialog', { name: '现在重启 Planloom？' }).waitFor();
    return { ...recovery, options, write: [write.status(), write.request().postDataJSON().mode, write.request().postDataJSON().deleteOldDirectory] };
  });

  const lifecycle = await page.evaluateHandle(() => document.querySelector('main.settings-frame'));
  // 隔离启动器负责实际替换进程，恢复与文件变动继续走真实服务。
  await page.route('**/api/settings/runtime/restart', route => route.abort(), { times: 1 });
  await page.getByRole('button', { name: '现在重启' }).click();
  const retry = page.getByRole('button', { name: '立即重试', exact: true });
  await retry.waitFor();
  let replacing = true;
  await page.route('**/api/health', route => replacing ? route.abort() : route.continue());
  await service.restartInitialized();
  const replacement = await service.health();
  const welcome = visitRead(page, '/api/welcome');
  replacing = false;
  await welcome;
  await retry.waitFor({ state: 'hidden' });
  await page.getByText('~/replacement', { exact: true }).waitFor();
  const recovered = {
    path: path(page), updatedPid: replacement.pid !== old.pid, nav: await mainNav(page).count(),
    sameSettingsPage: await lifecycle.evaluate(node => node === document.querySelector('main.settings-frame')),
    relocation: await page.getByRole('button', { name: '更换位置', exact: true }).count(),
    retained: await readFile(retained, 'utf8'),
  };
  expect(JSON.stringify({ degraded, recovered }, null, 2) + '\n').toMatchSnapshot('welcome-settings-recovery.json');
});
