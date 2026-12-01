import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';

test('时长与偏好显示组内校验，只保存修改过的组', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const writes: unknown[] = [];
  page.on('request', request => {
    if (request.method() === 'PATCH' && request.url().endsWith('/settings')) {
      writes.push([new URL(request.url()).pathname, request.postDataJSON()]);
    }
  });
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '时长与偏好' }).click({ timeout: 4000 });
  const dialog = page.getByRole('dialog', { name: '时长与偏好' });
  const focus = dialog.getByRole('spinbutton', { name: '每段专注' });
  const round = dialog.getByRole('spinbutton', { name: '第 1 轮' });
  const save = dialog.getByRole('button', { name: '保存', exact: true });
  await focus.fill('0');
  await round.fill('0');
  const repetitionHint = await dialog.getByText('第 1 轮从任务完成日算起').allTextContents();
  await save.click();
  await dialog.getByText('第 1 轮请填写大于 0 的整数天数。').waitFor();
  const validation = await dialog.getByRole('alert').allTextContents();
  const rejected = writes.length;
  await focus.fill('55');
  await round.fill('1');
  await page.clock.install();
  await save.click();
  await dialog.waitFor({ state: 'hidden' });
  const saved = page.getByRole('status').filter({ hasText: '时长与偏好已保存' });
  await saved.waitFor();
  const visibleBeforeTimeout = await saved.isVisible();
  await page.clock.fastForward(4001);
  await saved.waitFor({ state: 'hidden', timeout: 2000 });
  const successToast = { beforeTimeout: visibleBeforeTimeout, afterTimeout: await saved.isVisible() };
  expect(JSON.stringify({ repetitionHint, validation, rejected, writes, successToast }, null, 2) + '\n')
    .toMatchSnapshot('schedule-preference-validation.json');
});

test('时长与偏好冲突后采用最新版本，保留自己改过的复习间隔', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '时长与偏好' }).click();
  const dialog = page.getByRole('dialog', { name: '时长与偏好' });
  const round1 = dialog.getByRole('spinbutton', { name: '第 1 轮' });
  const round2 = dialog.getByRole('spinbutton', { name: '第 2 轮' });
  await round1.fill('2');
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!csrf) throw new Error('缺少 Web CSRF Cookie');
  const url = service.url + '/api/repetition/settings';
  const concurrent = await page.request.patch(url, {
    data: { baseVersion: 0, round1Days: 4, round2Days: 5 },
    headers: { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value),
      'Idempotency-Key': randomUUID() },
  });
  if (!concurrent.ok()) throw new Error(await concurrent.text());
  const save = dialog.getByRole('button', { name: '保存', exact: true });
  await save.click();
  const adopt = dialog.getByRole('button', { name: '采用最新版本' });
  await adopt.waitFor();
  const conflict = await dialog.getByRole('alert').allTextContents();
  await adopt.click();
  await adopt.waitFor({ state: 'hidden' });
  const kept = [await round1.inputValue(), await round2.inputValue()];
  const retry = page.waitForRequest(request => request.url() === url && request.method() === 'PATCH');
  await save.click();
  const payload = (await retry).postDataJSON();
  await dialog.waitFor({ state: 'hidden' });
  expect(JSON.stringify({ conflict, kept, payload }, null, 2) + '\n')
    .toMatchSnapshot('schedule-preference-repetition-conflict.json');
});

test('作息设置冲突可以先保存复习间隔，读回显示其他位置保存的时长', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '时长与偏好' }).click();
  const dialog = page.getByRole('dialog', { name: '时长与偏好' });
  const focus = dialog.getByRole('spinbutton', { name: '每段专注' });
  const rest = dialog.getByRole('spinbutton', { name: '休息' });
  await focus.fill('62');
  await rest.fill('12');
  await dialog.getByRole('spinbutton', { name: '第 1 轮' }).fill('6');
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!csrf) throw new Error('缺少 Web CSRF Cookie');
  const url = service.url + '/api/schedule/settings';
  const concurrent = await page.request.patch(url, {
    data: { baseVersion: 0, focusMinutes: 58 },
    headers: { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value),
      'Idempotency-Key': randomUUID() },
  });
  if (!concurrent.ok()) throw new Error(await concurrent.text());
  const save = dialog.getByRole('button', { name: '保存', exact: true });
  await save.click();
  const read = dialog.getByRole('button', { name: '读回作息设置' });
  await read.waitFor();
  const saved = dialog.getByText('已保存', { exact: true });
  await saved.waitFor();
  const round = dialog.getByRole('spinbutton', { name: '第 1 轮' });
  const conflict = { messages: await dialog.getByRole('alert').allTextContents(), saveDisabled: await save.isDisabled(),
    saved: await saved.textContent(), savedRound: await round.inputValue(), savedRoundDisabled: await round.isDisabled() };
  await read.click();
  await read.waitFor({ state: 'hidden' });
  const recovered = { latest: await focus.inputValue(), keptRest: await rest.inputValue(), saveDisabled: await save.isDisabled() };
  let payload: unknown = null;
  if (!recovered.saveDisabled) {
    const next = page.waitForRequest(request => request.url() === url && request.method() === 'PATCH');
    await save.click();
    payload = (await next).postDataJSON();
    await dialog.waitFor({ state: 'hidden' });
  }
  expect(JSON.stringify({ conflict, recovered, payload }, null, 2) + '\n')
    .toMatchSnapshot('schedule-preference-settings-conflict.json');
});

for (const committed of [true, false]) test(
  committed ? '部分成功后读回已提交的复习间隔免去重试' : '部分成功后按原请求只重试未提交的复习间隔',
  async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const writes: Array<{ path: string; body: unknown; key: string }> = [];
  const receipts: unknown[] = [];
  await page.route('**/api/repetition/settings/result', async route => {
    const response = await route.fetch();
    const data = (await response.json()).data;
    receipts.push({ status: response.status(), sameKey: route.request().headers()['idempotency-key'] === writes[1]?.key,
      samePayload: JSON.stringify(route.request().postDataJSON()) === JSON.stringify(writes[1]?.body),
      round1: data?.round1Days ?? null });
    await route.fulfill({ response });
  });
  await page.route(/\/api\/(schedule|repetition)\/settings$/, async route => {
    if (route.request().method() !== 'PATCH') return route.continue();
    const path = new URL(route.request().url()).pathname;
    const key = (await route.request().allHeaders())['idempotency-key'];
    writes.push({ path, body: route.request().postDataJSON(), key });
    if (path.includes('repetition') && writes.length === 2) {
      if (committed) {
        const response = await route.fetch();
        if (!response.ok()) throw new Error(await response.text());
      }
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '时长与偏好' }).click();
  const dialog = page.getByRole('dialog', { name: '时长与偏好' });
  await dialog.getByRole('spinbutton', { name: '每段专注' }).fill('55');
  await dialog.getByRole('spinbutton', { name: '第 1 轮' }).fill('2');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  const retry = dialog.getByRole('button', { name: '重试复习间隔' });
  await retry.waitFor();
  const partial = {
    messages: await dialog.getByRole('alert').allTextContents(),
    disabledUntilRead: await retry.isDisabled(),
    saved: await dialog.getByText('已保存', { exact: true }).count(),
  };
  const read = page.waitForResponse(response => response.url() === service.url + '/api/schedule' && response.ok());
  await dialog.getByRole('button', { name: '读回', exact: true }).click();
  await read;
  const confirm = await Promise.race([
    dialog.waitFor({ state: 'hidden' }).then(() => false),
    retry.and(page.locator(':enabled')).waitFor().then(() => true),
  ]);
  if (confirm) await retry.click();
  await dialog.waitFor({ state: 'hidden' });
  expect(JSON.stringify({
    partial,
    receipts,
    writes: writes.map(({ path, body }) => [path, body]),
    retrySameKey: writes[2] ? writes[1]?.key === writes[2].key : null,
  }, null, 2) + '\n')
    .toMatchSnapshot(committed ? 'schedule-preference-partial.json' : 'schedule-preference-partial-retry.json');
  });

test('时长与偏好写入成功但读回失败，重新打开仍显示确认值', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  let failReads = false;
  let failedRead = false;
  await page.route('**/api/schedule', async route => {
    if (!failReads) return route.continue();
    failedRead = true;
    await route.fulfill({ status: 500, contentType: 'application/problem+json', body: JSON.stringify({
      type: 'about:blank', title: '读取作息失败', status: 500, code: 'INTERNAL_ERROR',
    }) });
  });
  const opened = page.getByRole('button', { name: '时长与偏好' });
  await page.goto(service.url + '/schedule');
  await opened.click();
  const dialog = page.getByRole('dialog', { name: '时长与偏好' });
  const focus = dialog.getByRole('spinbutton', { name: '每段专注' });
  const round = dialog.getByRole('spinbutton', { name: '第 1 轮' });
  await focus.fill('55');
  await round.fill('2');
  failReads = true;
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await opened.click();
  expect(JSON.stringify({ failedRead, focus: await focus.inputValue(), round: await round.inputValue() }, null, 2) + '\n')
    .toMatchSnapshot('schedule-preference-confirmed-without-readback.json');
});

for (const clicks of [2, 1, 5]) {
  test(clicks === 2 ? '作息设置同一渲染周期的两次读回操作共用一个在途请求'
    : '作息设置同一渲染周期的读回保持同一在途请求 · ' + clicks, async ({ page, service }) => {
    await prepareWorkspace(page, service.url);
    await page.route('**/api/schedule/settings', route => route.abort(), { times: 1 });
    const receiptStarted = Promise.withResolvers<void>();
    const finishReceipt = Promise.withResolvers<void>();
    const attempts: string[] = [];
    await page.route('**/api/schedule/settings/result', async route => {
      attempts.push(route.request().method());
      receiptStarted.resolve();
      await finishReceipt.promise;
      await route.continue();
    });
    await page.goto(service.url + '/schedule');
    await page.getByRole('button', { name: '时长与偏好' }).click();
    const dialog = page.getByRole('dialog', { name: '时长与偏好' });
    await dialog.getByRole('spinbutton', { name: '每段专注' }).fill('55');
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
    const read = dialog.getByRole('button', { name: '读回', exact: true });
    await read.evaluate((button, count) => {
      for (let index = 0; index < count; index++) {
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
    }, clicks);
    await receiptStarted.promise;
    await page.evaluate(() => new Promise<void>(done =>
      requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const cancel = dialog.getByRole('button', { name: '取消', exact: true });
    const retry = dialog.getByRole('button', { name: '重试作息设置', exact: true });
    const pending = { read: await read.isDisabled(), cancel: await cancel.isDisabled(), retry: await retry.isDisabled() };
    finishReceipt.resolve();
    await read.waitFor({ state: 'hidden' });
    const retryEnabled = await retry.isEnabled();
    const actual = { attempts, pending, retryEnabled };
    const expected = { attempts: ['POST'], pending: { read: true, cancel: true, retry: true }, retryEnabled: true };
    const counterexamples = JSON.stringify(actual) === JSON.stringify(expected) ? [] : [{ clicks, actual, expected }];
    expect(JSON.stringify(counterexamples, null, 2) + '\n').toMatchSnapshot('schedule-receipt-counterexamples.json');
    if (clicks === 2) {
      expect(JSON.stringify(actual, null, 2) + '\n').toMatchSnapshot('schedule-preferences-read-in-flight.json');
    }
  });
}
