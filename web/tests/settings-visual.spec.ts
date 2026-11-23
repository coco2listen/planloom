import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';
import type { PlanningSpaceVO } from '../src/features/setup/types/setup';
import type { RelocationVO } from '../src/features/setup/types/setup';

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];

async function overflow(page: Page, state: string) {
  const results = [];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    results.push({ state, width: viewport.width,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) });
  }
  return results;
}

async function readDialog(dialog: Locator, base: string) {
  return (await dialog.ariaSnapshot()).replaceAll(base, '<隔离目录>');
}

function locationForm(page: Page) {
  return page.getByRole('dialog', { name: '更换规划空间位置' });
}

test('更换位置校验目标与完整删除路径，稍后可从同一入口重开并取消', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/setup');
  const target = join(service.userHome, 'replacement');
  const form = locationForm(page);
  const change = page.getByRole('button', { name: '更换位置', exact: true });
  const submit = form.getByRole('button', { name: '确认更换' });
  await change.click();
  await form.getByRole('textbox', { name: '新位置' }).fill(service.workspace);
  await submit.click();
  const invalidTarget = page.getByRole('alertdialog');
  await invalidTarget.waitFor();
  const invalid = await readDialog(invalidTarget, service.userHome);
  await invalidTarget.getByRole('button', { name: '关闭' }).click();
  await form.getByRole('textbox', { name: '新位置' }).fill(target);
  await form.getByRole('radio', { name: '在新位置新建空规划空间' }).check();
  await form.getByRole('checkbox', { name: '同时删除旧目录' }).check();
  const danger = await readDialog(form, service.userHome);
  const blockedBeforeConfirmation = await submit.isDisabled();
  const layout = await overflow(page, '完整路径确认');
  await form.getByLabel('输入旧目录完整路径确认').fill(service.workspace);
  const response = page.waitForResponse(response => response.url().endsWith('/relocation') && response.request().method() === 'POST');
  await submit.click();
  const restartPrompt = page.getByRole('dialog', { name: '现在重启 Planloom？' });
  await restartPrompt.waitFor();
  const prompt = await readDialog(restartPrompt, service.userHome);
  const submitted = (await response).request().postDataJSON() as RelocationVO & { confirmation: string };
  await restartPrompt.getByRole('button', { name: '稍后' }).click();
  const card = page.getByRole('region', { name: '数据', exact: true });
  const afterLater = {
    pendingStillOnServer: (await service.readWorkspace()).pendingRelocation?.directory === target,
    visible: (await card.ariaSnapshot()).replaceAll(service.userHome, '<隔离目录>'),
  };
  await change.click();
  const scheduled = page.getByRole('dialog', { name: '已安排更换' });
  await scheduled.waitFor();
  const reopened = await readDialog(scheduled, service.userHome);
  await scheduled.getByRole('button', { name: '取消更换' }).click();
  await form.waitFor();
  const afterCancel = { form: await readDialog(form, service.userHome),
    pending: (await service.readWorkspace()).pendingRelocation ?? null };
  await form.getByRole('button', { name: '取消', exact: true }).click();
  await card.getByText('查看本地路径', { exact: true }).click();
  const details = await card.getByRole('group').ariaSnapshot();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: service.url });
  await card.getByRole('button', { name: '复制数据库文件', exact: true }).click();
  await card.getByRole('status').filter({ hasText: '已复制' }).waitFor();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(JSON.stringify({
    settingsPath: new URL(page.url()).pathname + new URL(page.url()).search,
    invalid, blockedBeforeConfirmation, danger, layout, prompt, afterLater, reopened,
    submitted: { mode: submitted.mode, deleteOldDirectory: submitted.deleteOldDirectory,
      targetMatches: submitted.directory === target, fullPathMatches: submitted.confirmation === service.workspace },
    afterCancel, details: details.replaceAll(service.userHome, '<隔离目录>'),
    copiedDatabasePath: clipboard === (await service.readWorkspace()).database.path,
  }, null, 2) + '\n').toMatchSnapshot('settings-relocation.json');
});

test('重启明确失败后可重新提交，断开连接后只读回健康状态并等待新的进程', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const original = (await service.health()).pid;
  const target = join(service.userHome, 'replacement');
  const retained = join(service.workspace, 'notes.txt');
  await writeFile(retained, '用户文件');
  let posts = 0;
  let healthReads = 0;
  let disconnected = false;
  await page.route('**/api/health', route => {
    healthReads++;
    return disconnected ? route.abort() : route.continue();
  });
  await page.route('**/api/settings/runtime/restart', async route => {
    posts++;
    if (posts === 1) {
      return route.fulfill({ status: 500, contentType: 'application/problem+json',
        json: { code: 'SERVICE_RESTART_FAILED', detail: '无法准备本地服务重启。' } });
    }
    disconnected = true;
    return route.abort();
  });
  await page.goto(service.url + '/settings?category=data');
  const change = page.getByRole('button', { name: '更换位置', exact: true });
  await change.click();
  const form = locationForm(page);
  await form.getByRole('textbox', { name: '新位置' }).fill(target);
  const scheduledResponse = page.waitForResponse(response => response.url().endsWith('/relocation') && response.request().method() === 'POST');
  await form.getByRole('button', { name: '确认更换' }).click();
  const request = (await scheduledResponse).request().postDataJSON() as RelocationVO;
  const restartPrompt = page.getByRole('dialog', { name: '现在重启 Planloom？' });
  await restartPrompt.getByRole('button', { name: '现在重启' }).click();
  const failed = page.getByRole('alertdialog', { name: '重启失败' });
  await failed.waitFor();
  const failure = await readDialog(failed, service.userHome);
  await failed.getByRole('button', { name: '重试' }).click();
  const retry = page.getByRole('button', { name: '立即重试', exact: true });
  await retry.waitFor();
  const waiting = {
    offline: await page.getByText('连接已断开，页面暂为只读。', { exact: true }).count(),
    writesDisabled: await change.isDisabled(),
  };
  disconnected = false;
  const beforeRetry = healthReads;
  const checked = page.waitForResponse(response => response.url().endsWith('/api/health') && response.ok());
  await retry.click();
  await checked;
  const sameProcess = { restartPosts: posts, retriedHealth: healthReads > beforeRetry,
    samePid: (await service.health()).pid === original, stillWaiting: await retry.isVisible() };
  disconnected = true;
  await service.restartInitialized();
  const replacementHealth = await service.health();
  disconnected = false;
  await retry.click();
  await page.getByText('~/replacement', { exact: true }).waitFor();
  await retry.waitFor({ state: 'hidden' });
  expect(JSON.stringify({
    move: { mode: request.mode, deleteOldDirectory: request.deleteOldDirectory },
    failure, waiting, sameProcess,
    recovered: { newPid: replacementHealth.pid !== original, status: replacementHealth.status,
      target: (await service.readWorkspace()).directory === target, userFile: await readFile(retained, 'utf8'),
      restartPosts: posts, route: new URL(page.url()).pathname, writingDisabled: await change.isDisabled() },
  }, null, 2) + '\n').toMatchSnapshot('settings-restart.json');
});

test('四个规划空间状态徽章打开对象列表，云同步警告可直接更换位置', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const backup = join(service.workspace, 'backup.db');
  const failedTarget = join(service.userHome, 'replacement');
  await mkdir(failedTarget);
  await page.route('**/api/settings/planning-space', async route => {
    const response = await route.fetch({ headers: { ...route.request().headers(), 'Sec-Fetch-Site': 'same-origin' } });
    const envelope = await response.json() as { data: PlanningSpaceVO };
    Object.assign(envelope.data, {
      cloudSync: { state: 'SYNCED', provider: 'ICLOUD_DRIVE' },
      backupPath: backup, relocationFailure: '复制数据库失败，仍在原位置使用',
      relocationFailureTargetPath: failedTarget, status: 'UNAVAILABLE',
    });
    await route.fulfill({ response, json: envelope });
  });
  await page.goto(service.url + '/settings?category=data');
  const results = [];
  for (const badge of ['备份残留', '上次更换失败', '数据库不可用', '云同步目录']) {
    const pill = page.getByRole('button', { name: badge, exact: true });
    await pill.click();
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor();
    results.push({ badge, dialog: await readDialog(dialog, service.userHome) });
    if (badge === '云同步目录') {
      await dialog.getByRole('button', { name: '更换位置' }).click();
      await locationForm(page).waitFor();
    } else {
      await dialog.getByRole('button', { name: '关闭' }).click();
    }
  }
  expect(JSON.stringify({ results, formOpened: await locationForm(page).isVisible() }, null, 2) + '\n')
    .toMatchSnapshot('settings-space-status.json');
});

test('等待重启超时后接受新进程的降级状态并读回失败的搬迁目标', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const oldHealth = await service.health();
  const target = join(service.userHome, 'occupied-after-schedule');
  let posts = 0;
  let holdOldHealth = true;
  await page.route('**/api/health', route => holdOldHealth
    ? route.fulfill({ json: { code: 'SUCCESS', message: '成功', data: oldHealth } })
    : route.continue());
  await page.route('**/api/settings/runtime/restart', route => {
    posts++;
    return route.fulfill({ json: { code: 'SUCCESS', message: '成功', data: null } });
  });
  await page.goto(service.url + '/settings?category=data');
  const change = page.getByRole('button', { name: '更换位置', exact: true });
  await change.click();
  const form = locationForm(page);
  await form.getByRole('textbox', { name: '新位置' }).fill(target);
  await form.getByRole('button', { name: '确认更换' }).click();
  const prompt = page.getByRole('dialog', { name: '现在重启 Planloom？' });
  await prompt.waitFor();
  await mkdir(target);
  await writeFile(join(target, 'other.txt'), '用户文件');
  await prompt.getByRole('button', { name: '现在重启' }).dblclick();
  const retry = page.getByRole('button', { name: '立即重试', exact: true });
  await retry.waitFor({ timeout: 15_000 });
  const afterTimeout = { restartPosts: posts, available: await retry.isVisible(),
    overflow: await overflow(page, '等待超时') };
  await service.restartInitialized();
  const afterReplacement = await service.withoutDatabase(async () => {
    const replacement = await service.health();
    holdOldHealth = false;
    await retry.click();
    await retry.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: '数据库不可用' }).waitFor();
    await page.getByRole('button', { name: '上次更换失败' }).click();
    const alert = page.getByRole('alertdialog');
    await alert.waitFor();
    const data = await service.readWorkspace();
    return { pidChanged: replacement.pid !== oldHealth.pid, status: replacement.status,
      originalDirectory: data.directory === service.workspace, pending: data.pendingRelocation ?? null,
      restartPosts: posts, alert: await readDialog(alert, service.userHome) };
  });
  expect(JSON.stringify({ afterTimeout, afterReplacement }, null, 2) + '\n').toMatchSnapshot('settings-restart-timeout.json');
});
