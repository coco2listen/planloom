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
  await save.click();
  await dialog.getByText('第 1 轮请填写大于 0 的整数天数。').waitFor();
  const validation = await dialog.getByRole('alert').allTextContents();
  const rejected = writes.length;
  await focus.fill('55');
  await round.fill('1');
  await save.click();
  await dialog.waitFor({ state: 'hidden' });
  expect({ validation, rejected, writes }).toMatchInlineSnapshot(`
    {
      "rejected": 0,
      "validation": [
        "请输入大于 0 的整数分钟。",
        "第 1 轮请填写大于 0 的整数天数。",
      ],
      "writes": [
        [
          "/api/schedule/settings",
          {
            "baseVersion": 0,
            "focusMinutes": 55,
          },
        ],
      ],
    }
  `);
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
  expect({ conflict, kept, payload }).toMatchInlineSnapshot(`
    {
      "conflict": [
        "复习默认间隔已在其他位置更新：第 1 轮当前为 4 天，本次修改为 2 天。",
      ],
      "kept": [
        "2",
        "5",
      ],
      "payload": {
        "baseVersion": 1,
        "round1Days": 2,
      },
    }
  `);
});

test('作息设置冲突要求先读回，并显示其他位置保存的时长', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '时长与偏好' }).click();
  const dialog = page.getByRole('dialog', { name: '时长与偏好' });
  const focus = dialog.getByRole('spinbutton', { name: '每段专注' });
  await focus.fill('62');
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
  const conflict = { messages: await dialog.getByRole('alert').allTextContents(), saveDisabled: await save.isDisabled() };
  await read.click();
  await read.waitFor({ state: 'hidden' });
  expect({ conflict, latest: await focus.inputValue(), saveDisabled: await save.isDisabled() }).toMatchInlineSnapshot(`
    {
      "conflict": {
        "messages": [
          "作息设置在其他位置有更新。读回最新设置后再保存。",
        ],
        "saveDisabled": true,
      },
      "latest": "58",
      "saveDisabled": true,
    }
  `);
});

test('时长与偏好部分成功后，读回并使用同一请求只重试待核实的组', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const writes: Array<{ path: string; body: unknown; key: string }> = [];
  await page.route(/\/api\/(schedule|repetition)\/settings$/, async route => {
    if (route.request().method() !== 'PATCH') return route.continue();
    const path = new URL(route.request().url()).pathname;
    const key = (await route.request().allHeaders())['idempotency-key'];
    writes.push({ path, body: route.request().postDataJSON(), key });
    if (path.includes('repetition') && writes.length === 2) {
      const response = await route.fetch();
      if (!response.ok()) throw new Error(await response.text());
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
  await retry.click();
  await dialog.waitFor({ state: 'hidden' });
  expect({
    partial,
    writes: writes.map(({ path, body }) => [path, body]),
    sameKey: Boolean(writes[1]?.key) && writes[1].key === writes[2]?.key,
  }).toMatchInlineSnapshot(`
    {
      "partial": {
        "disabledUntilRead": true,
        "messages": [
          "作息设置已保存；复习默认间隔结果待核实，读回后只重试这一组。",
        ],
        "saved": 1,
      },
      "sameKey": true,
      "writes": [
        [
          "/api/schedule/settings",
          {
            "baseVersion": 0,
            "focusMinutes": 55,
          },
        ],
        [
          "/api/repetition/settings",
          {
            "baseVersion": 0,
            "round1Days": 2,
          },
        ],
        [
          "/api/repetition/settings",
          {
            "baseVersion": 0,
            "round1Days": 2,
          },
        ],
      ],
    }
  `);
});
