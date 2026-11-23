import { expect } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';

test('作息首次读取失败显示重试，放弃未保存草稿前确认', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.route(service.url + '/api/schedule', route => route.fulfill({
    status: 503,
    contentType: 'application/problem+json',
    json: { title: '作息读取失败' },
  }), { times: 1 });
  await page.goto(service.url + '/schedule');
  const readError = page.getByRole('alertdialog', { name: '读取失败' });
  await readError.waitFor();
  const initial = {
    content: await readError.ariaSnapshot(),
    focused: await page.evaluate(() => document.activeElement?.textContent),
  };
  await readError.getByRole('button', { name: '重试' }).click();
  await readError.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '采用建议' }).click();
  await page.route(service.url + '/api/schedule/template', route => route.fulfill({
    status: 503,
    contentType: 'application/problem+json',
    json: { title: '作息暂未保存。' },
  }), { times: 1 });
  await page.clock.install();
  await page.getByRole('button', { name: '保存作息' }).click();
  const saveError = page.getByRole('alert').filter({ hasText: '作息暂未保存。' });
  await saveError.waitFor();
  await page.clock.fastForward(4001);
  const visibleAfterTimeout = await saveError.isVisible();
  await saveError.getByRole('button', { name: '关闭提示' }).click();
  const failureToast = { afterTimeout: visibleAfterTimeout, afterDismiss: await saveError.isVisible() };
  const rules = page.getByRole('link', { name: '规则与决策' });
  await rules.click();
  const leave = page.getByRole('alertdialog', { name: '有未保存的改动' });
  await leave.waitFor();
  const confirmation = await leave.ariaSnapshot();
  await leave.getByRole('button', { name: '留下' }).click();
  await leave.waitFor({ state: 'hidden' });
  const draftPreserved = {
    path: new URL(page.url()).pathname,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    navBackground: await page.locator('.topbar').evaluate(element => getComputedStyle(element).backgroundColor),
    canSave: await page.getByRole('button', { name: '保存作息' }).isEnabled(),
  };
  await rules.click();
  await leave.getByRole('button', { name: '放弃并离开' }).click();
  await page.waitForURL('**/rules');
  const left = new URL(page.url()).pathname;
  expect(JSON.stringify({ initial, failureToast, confirmation, draftPreserved, left }, null, 2) + '\n')
    .toMatchSnapshot('schedule-read-error-and-leave.json');
});
