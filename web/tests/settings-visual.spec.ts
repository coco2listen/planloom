import { join } from 'node:path';
import { expect } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';

test('设置更换位置显示完整删除路径，要求确认并支持撤回', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/setup');
  await page.getByRole('button', { name: '更换位置' }).click();
  const dialog = page.getByRole('dialog', { name: '更换规划空间位置' });
  const target = join(service.userHome, 'replacement');
  await dialog.getByRole('textbox', { name: '新位置', exact: true }).fill(target);
  const movePath = await dialog.locator('code').textContent() === service.workspace;
  await dialog.getByRole('radio', { name: '在新位置新建空规划空间' }).check();
  await dialog.getByRole('checkbox', { name: '同时删除旧目录' }).check();
  const submit = dialog.getByRole('button', { name: '安排更换，重启后生效' });
  const blockedBeforeConfirmation = await submit.isDisabled();
  const dialogAria = (await dialog.ariaSnapshot()).replaceAll(service.workspace, '<当前目录>').replaceAll(target, '<新目录>');
  const dialogOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await dialog.getByLabel('输入旧目录完整路径确认').fill(service.workspace);
  await submit.click();
  const pending = page.getByRole('status').filter({ hasText: '重启后生效' });
  await pending.waitFor();
  const awaitingRestart = (await pending.ariaSnapshot()).replaceAll(service.workspace, '<当前目录>').replaceAll(target, '<新目录>');
  await pending.getByRole('button', { name: '取消更换' }).click();
  await pending.waitFor({ state: 'hidden' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(JSON.stringify({ settingsPath: new URL(page.url()).pathname, movePath, blockedBeforeConfirmation, dialogAria, dialogOverflow,
    awaitingRestart, pendingAfterCancel: await pending.count(), overflow }, null, 2) + '\n').toMatchSnapshot('settings-relocation.json');
});
