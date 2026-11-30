import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import type { BusinessDaySettingsVO } from '../src/features/settings/types/settings';
import { goalTestSession } from './goal-detail-fixture';
import { prepareWorkspace, test } from './isolated-server';

const endpoint = '/api/settings/business-day';

test('业务日期在原位编辑并显式保存，可取消草稿、替换或撤销待生效安排', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/settings');

  const panel = page.getByRole('region', { name: '业务日期', exact: true });
  const save = panel.getByRole('button', { name: '保存', exact: true });
  const cancel = panel.getByRole('button', { name: '取消', exact: true });
  const cancelSchedule = panel.getByRole('button', { name: '取消安排', exact: true });
  const boundary = panel.getByRole('combobox', { name: '日界（整点）', exact: true });
  const timeZone = panel.getByRole('combobox', { name: '业务时区', exact: true });
  const { fixToday, read } = await webActions(page, service.url);
  const observations = [];
  const writes: string[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === endpoint && request.method() === 'PUT') {
      writes.push(request.postDataJSON().boundaryTime);
    }
  });

  await timeZone.and(panel.locator(':not([aria-busy])')).waitFor();
  observations.push({ state: '直接呈现', boundary: await boundary.inputValue(), timeZone: await timeZone.inputValue(),
    fieldFocused: await panel.locator('input:focus, select:focus').count(),
    actions: await save.or(cancel).count(), boundaryOptions: await boundary.locator('option').allTextContents(),
    dialog: await page.getByRole('dialog', { name: '编辑业务日期', exact: true }).count(),
    summary: await panel.getByText('当前业务日', { exact: true }).count() });
  const layouts = [];
  for (const width of [320, 390, 700, 701, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    layouts.push({ width, ...await boundary.evaluate(select => {
      const form = select.closest('form')!;
      const zoneInput = form.querySelector<HTMLInputElement>('input[role="combobox"]')!;
      const zone = zoneInput.getBoundingClientRect();
      const day = select.getBoundingClientRect();
      return {
        stacked: day.top >= zone.bottom,
        zoneWider: zone.width > day.width,
        labelsAbove: [zoneInput, select as HTMLSelectElement].map(control =>
          control.labels![0].getBoundingClientRect().bottom <= control.getBoundingClientRect().top),
        horizontalOverflow: Math.max(
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
          form.scrollWidth - form.clientWidth,
        ),
      };
    }) });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await boundary.selectOption('05:00');
  await save.waitFor();
  await boundary.selectOption('04:00');
  await save.waitFor({ state: 'hidden' });
  observations.push({ state: '改回已保存值', actions: await save.or(cancel).count(), requests: writes.length });

  await boundary.selectOption('05:00');
  await cancel.click();
  await boundary.and(page.locator(':focus')).waitFor();
  observations.push({ state: '取消草稿', boundary: await boundary.inputValue(), actions: await save.or(cancel).count(),
    savedBoundary: (await read<BusinessDaySettingsVO>(endpoint)).lastSaved.boundaryTime, requests: writes.length });

  await boundary.selectOption('05:00');
  await observeSave('立即生效', '已保存，立即生效');
  await fixToday();

  await boundary.selectOption('06:00');
  await observeSave('延后生效', '已保存，11月20日起生效');
  await page.reload();
  await cancelSchedule.waitFor();
  const pendingDate = page.locator('time[datetime="2026-11-20"]');
  const pendingStatus = panel.getByRole('status').filter({ has: pendingDate });
  observations.push({ state: '最近保存的是待生效值', boundary: await boundary.inputValue(),
    actions: await save.or(cancel).count(), pendingStatus: await pendingStatus.innerText(), canCancel: await cancelSchedule.isEnabled() });
  await boundary.selectOption('07:00');
  await observeSave('替换待生效修改', '已保存，11月20日起生效');

  await cancelSchedule.click();
  observations.push({ state: '暂存取消安排', boundary: await boundary.inputValue(), requests: writes.length,
    supersededValue: (await read<BusinessDaySettingsVO>(endpoint)).lastSaved.boundaryTime });
  await observeSave('取消待生效修改', '已取消 11月20日起的修改');
  expect(JSON.stringify({ observations, layouts, writes }, null, 2) + '\n').toMatchSnapshot('business-day-settings.json');

  async function observeSave(state: string, message: string) {
    const result = waitForSettings(page, 'PUT');
    const toast = page.getByRole('status').filter({ hasText: message });
    await save.and(panel.locator(':enabled')).waitFor();
    await save.press('Enter');
    await save.waitFor({ state: 'hidden' });
    await toast.waitFor();
    await boundary.and(page.locator(':focus')).waitFor();
    observations.push({ state, status: (await result).status(), toast: await toast.innerText(), boundary: await boundary.inputValue(),
      pendingActions: await cancelSchedule.count() });
  }
});

test('按中文和 IANA 标识搜索时区，从地区分组用键盘选择', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(service.url + '/settings');
  const panel = page.getByRole('region', { name: '业务日期', exact: true });
  const zone = panel.getByRole('combobox', { name: '业务时区', exact: true });
  const list = panel.getByRole('listbox');
  const save = panel.getByRole('button', { name: '保存', exact: true });
  await zone.and(panel.locator(':not([aria-busy])')).waitFor();
  await zone.focus();
  await zone.and(page.locator(':focus')).waitFor();

  await zone.fill('中欧');
  const european = list.getByRole('group', { name: '欧洲', exact: true });
  const chinese = await european.getByRole('option', { name: /^Europe\/Paris/ }).textContent();
  await zone.fill('Pacific/Honolulu');
  await list.getByRole('option', { name: /^Pacific\/Honolulu/ }).waitFor();
  const iana = await list.getByRole('option').allTextContents();
  await zone.press('ArrowDown');
  await zone.press('Enter');
  await list.waitFor({ state: 'hidden' });
  const selected = await zone.inputValue();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await zone.fill('Asia');
  await list.waitFor();
  await zone.press('Escape');
  await list.waitFor({ state: 'hidden' });

  expect(JSON.stringify({ chinese, iana, selected, overflow,
    afterEscape: { selection: await zone.inputValue(), focused: await zone.and(page.locator(':focus')).count(),
      canSave: await save.isEnabled() },
  }, null, 2) + '\n').toMatchSnapshot('business-day-time-zone-search.json');
});

test('时区结果自行滚动，短视口仍可取消或保存业务日期', async ({ page, service }, info) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/settings');
  const panel = page.getByRole('region', { name: '业务日期', exact: true });
  const zone = panel.getByRole('combobox', { name: '业务时区', exact: true });
  const boundary = panel.getByRole('combobox', { name: '日界（整点）', exact: true });
  const expand = panel.getByRole('button', { name: '展开业务时区', exact: true });
  const list = panel.getByRole('listbox');
  const cancel = panel.getByRole('button', { name: '取消', exact: true });
  const save = panel.getByRole('button', { name: '保存', exact: true });
  const layouts = [];

  await boundary.selectOption('05:00');
  for (const viewport of [{ width: 390, height: 400 }, { width: 320, height: 400 },
    { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await expand.click();
    await list.waitFor();
    await panel.evaluate(section => section.scrollIntoView({ block: 'start' }));
    await list.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const shortMobile = viewport.width === 390 && viewport.height === 400;
    if (shortMobile) {
      await list.hover();
      const scrollTop = await list.evaluate(element => element.scrollTop);
      await page.mouse.wheel(0, 120);
      await page.waitForFunction(top => document.querySelector('.settings-time-zone-list')!.scrollTop > top, scrollTop);
    }
    const layout = await list.evaluate(element => {
      const form = element.closest('form')!;
      const bounds = form.getBoundingClientRect();
      const results = element.getBoundingClientRect();
      const fields = [...form.querySelectorAll('input[role="combobox"], select')];
      const footer = form.querySelector<HTMLElement>('.settings-business-actions')!;
      const disjoint = (control: Element) => {
        const rect = control.getBoundingClientRect();
        return rect.bottom <= results.top || rect.top >= results.bottom
          || rect.right <= results.left || rect.left >= results.right;
      };
      const hit = (control: Element) => {
        const rect = control.getBoundingClientRect();
        return control.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
      };
      return {
        fieldsClear: fields.map(disjoint),
        fieldsExposed: fields.map(hit),
        resultsAboveActions: results.bottom <= footer.getBoundingClientRect().top,
        listHeight: Math.round(results.height),
        ownScroll: getComputedStyle(element).overflowY === 'auto' && element.scrollHeight > element.clientHeight,
        contained: results.left >= bounds.left && results.right <= bounds.right,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        buttons: [...footer.querySelectorAll('button')].map(button => ({
          name: button.textContent, clear: disjoint(button), hit: hit(button), fill: getComputedStyle(button).backgroundColor,
        })),
      };
    });
    layouts.push({ ...viewport, ...layout });
    if (viewport.height === 400) {
      const name = `业务时区-${viewport.width}x400`;
      const path = info.outputPath(name + '.png');
      await page.screenshot({ path, animations: 'disabled' });
      await info.attach(name, { path, contentType: 'image/png' });
    }
    await zone.press('Escape');
    await list.waitFor({ state: 'hidden' });
  }
  expect(JSON.stringify(layouts, null, 2) + '\n').toMatchSnapshot('business-day-time-zone-layout.json');

  await page.setViewportSize({ width: 390, height: 400 });
  await zone.press('ArrowDown');
  await list.waitFor();
  await cancel.click();
  await list.waitFor({ state: 'hidden' });
  await cancel.waitFor({ state: 'hidden' });
  await boundary.and(page.locator(':focus')).waitFor();
  const canceledDraft = await boundary.inputValue();
  await zone.fill('Pacific/Honolulu');
  await list.getByRole('option', { name: /^Pacific\/Honolulu/ }).click();
  await list.waitFor({ state: 'hidden' });
  await zone.press('ArrowDown');
  await list.waitFor();
  const result = waitForSettings(page, 'PUT');
  await save.click();
  await list.waitFor({ state: 'hidden' });
  await save.waitFor({ state: 'hidden' });
  await zone.and(page.locator(':focus')).waitFor();
  const response = await result;
  expect(JSON.stringify({ canceledDraft, saved: response.status(), zone: response.request().postDataJSON().zoneId }, null, 2) + '\n')
    .toMatchSnapshot('business-day-time-zone-actions.json');
});

test('版本冲突和响应丢失通过读回恢复，草稿保留并沿用安全的重试键', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Tokyo');
  await page.clock.install();
  await page.goto(service.url + '/settings');
  const panel = page.getByRole('region', { name: '业务日期', exact: true });
  const boundary = panel.getByRole('combobox', { name: '日界（整点）', exact: true });
  const zone = panel.getByRole('combobox', { name: '业务时区', exact: true });
  const save = panel.getByRole('button', { name: /^(保存|按原请求重试)$/ });
  const dialog = page.getByRole('alertdialog');
  const readBack = dialog.getByRole('button', { name: '读回当前配置', exact: true });
  const { read, write } = await webActions(page, service.url);
  const original = await read<BusinessDaySettingsVO>(endpoint);

  await boundary.selectOption('06:00');
  await selectTimeZone(page, zone, 'Asia/Shanghai');
  await write('PUT', endpoint, { zoneId: 'Asia/Tokyo', boundaryTime: '07:00', baseVersion: original.version });
  const refreshed = waitForSettings(page, 'GET');
  await page.clock.fastForward(15_001);
  const refreshedVersion = (await (await refreshed).json()).data.version;
  const conflict = waitForSettings(page, 'PUT');
  await save.click();
  await dialog.waitFor();
  const response = await conflict;
  const conflictObservation = {
    capturedVersionUsed: response.request().postDataJSON().baseVersion === original.version,
    listHadRefreshed: refreshedVersion !== original.version,
    status: response.status(), dialog: await dialog.ariaSnapshot(),
  };
  await readBack.click();
  await dialog.waitFor({ state: 'hidden' });
  const comparison = panel.getByRole('radiogroup', { name: '日界冲突', exact: true });
  const versionRecovery = {
    comparison: await comparison.count() ? await comparison.ariaSnapshot() : null,
    zoneConflict: await panel.getByRole('radiogroup', { name: '业务时区冲突', exact: true }).count(),
    boundary: await boundary.inputValue(), zone: await zone.inputValue(), disabled: await save.isDisabled(),
  };
  if (versionRecovery.comparison) await comparison.getByRole('radio', { name: /^我的修改/ }).press('Space');

  let droppedKey: string | undefined;
  let retriedKey: string | undefined;
  let committedStatus: number | undefined;
  let failReadBack = false;
  await page.route('**' + endpoint, async route => {
    const request = route.request();
    if (request.method() !== 'PUT') {
      if (!failReadBack) return route.fallback();
      failReadBack = false;
      return route.abort();
    }
    const key = request.headers()['idempotency-key'];
    if (droppedKey) {
      retriedKey = key;
      committedStatus = (await route.fetch()).status();
    } else {
      droppedKey = key;
    }
    await route.abort();
  });

  await save.click();
  await dialog.waitFor();
  const uncertainDialog = await dialog.ariaSnapshot();
  failReadBack = true;
  const readFailed = page.waitForEvent('requestfailed', request => new URL(request.url()).pathname === endpoint);
  await readBack.click();
  await readFailed;
  await readBack.click();
  await dialog.waitFor({ state: 'hidden' });
  const failedWriteRecovery = { boundary: await boundary.inputValue(), disabled: await save.isDisabled() };

  await save.click();
  await dialog.waitFor();
  await readBack.click();
  await save.waitFor({ state: 'hidden' });
  await page.getByRole('status').filter({ hasText: '已保存，立即生效' }).waitFor();
  const committedWriteRecovery = {
    accepted: committedStatus, reusedKey: Boolean(droppedKey) && retriedKey === droppedKey,
    boundary: await boundary.inputValue(), zone: await zone.inputValue(),
    actions: await save.count(), successToasts: await page.getByRole('status').filter({ hasText: '已保存' }).count(),
  };
  expect(JSON.stringify({ conflictObservation, versionRecovery, uncertainDialog, failedWriteRecovery, committedWriteRecovery }, null, 2) + '\n')
    .toMatchSnapshot('business-day-settings-recovery.json');
});

test('日界和业务时区同时冲突时逐项裁决，以读回的新版本提交组合结果', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(service.url + '/settings?category=business-day');
  const panel = page.getByRole('region', { name: '业务日期', exact: true });
  const boundary = panel.getByRole('combobox', { name: '日界（整点）', exact: true });
  const zone = panel.getByRole('combobox', { name: '业务时区', exact: true });
  const save = panel.getByRole('button', { name: '保存', exact: true });
  const { read, write } = await webActions(page, service.url);
  const original = await read<BusinessDaySettingsVO>(endpoint);
  await boundary.selectOption('06:00');
  await selectTimeZone(page, zone, 'Asia/Tokyo');
  await write('PUT', endpoint, { zoneId: 'Asia/Taipei', boundaryTime: '07:00', baseVersion: original.version });
  const concurrent = await read<BusinessDaySettingsVO>(endpoint);

  await save.press('Enter');
  const alert = page.getByRole('alertdialog');
  await alert.getByRole('button', { name: '读回当前配置' }).press('Enter');
  await alert.waitFor({ state: 'hidden' });
  const zoneConflict = panel.getByRole('radiogroup', { name: '业务时区冲突', exact: true });
  const boundaryConflict = panel.getByRole('radiogroup', { name: '日界冲突', exact: true });
  const initial = {
    zone: await zoneConflict.count() ? await zoneConflict.ariaSnapshot() : null,
    boundary: await boundaryConflict.count() ? await boundaryConflict.ariaSnapshot() : null,
    saveDisabled: await save.isDisabled(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  };
  let resolved: unknown = null;
  if (initial.zone && initial.boundary) {
    const useCurrent = zoneConflict.getByRole('radio', { name: /^当前值/ });
    await useCurrent.press('Enter');
    const afterOne = { zone: await zone.inputValue(), saveDisabled: await save.isDisabled() };
    await boundaryConflict.getByRole('radio', { name: /^当前值/ }).press('ArrowRight');
    const pending = waitForSettings(page, 'PUT');
    await save.press('Enter');
    const response = await pending;
    await save.waitFor({ state: 'hidden' });
    const { lastSaved } = await read<BusinessDaySettingsVO>(endpoint);
    resolved = { afterOne, status: response.status(), usedLatestVersion: response.request().postDataJSON().baseVersion === concurrent.version,
      zone: lastSaved.zoneId, boundary: lastSaved.boundaryTime };
  }
  expect(JSON.stringify({ initial, resolved }, null, 2) + '\n').toMatchSnapshot('business-day-settings-field-conflicts.json');
});

test('另一请求写入相同日界时，按原键读回不会认作自己的保存', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/settings?category=business-day');
  const panel = page.getByRole('region', { name: '业务日期', exact: true });
  const boundary = panel.getByRole('combobox', { name: '日界（整点）', exact: true });
  const save = panel.getByRole('button', { name: '保存', exact: true });
  const retry = panel.getByRole('button', { name: '按原请求重试', exact: true });
  const dialog = page.getByRole('alertdialog');
  const { read, write } = await webActions(page, service.url);
  const original = await read<BusinessDaySettingsVO>(endpoint);

  await boundary.selectOption('06:00');
  let firstKey: string | undefined;
  let firstPayload: unknown;
  const confirmations: unknown[] = [];
  await page.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.fallback();
    firstKey = route.request().headers()['idempotency-key'];
    firstPayload = route.request().postDataJSON();
    await page.unroute('**' + endpoint);
    await route.abort();
  });
  await page.route('**' + endpoint + '/result', async route => {
    const response = await route.fetch();
    confirmations.push({ sameKey: route.request().headers()['idempotency-key'] === firstKey,
      payload: route.request().postDataJSON(), status: response.status(), result: (await response.json()).data });
    await route.fulfill({ response });
  });
  await save.click();
  await dialog.waitFor();
  await write('PUT', endpoint, { zoneId: 'Asia/Shanghai', boundaryTime: '06:00', baseVersion: original.version });
  await dialog.getByRole('button', { name: '读回当前配置' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await retry.and(page.locator(':focus')).waitFor();
  const afterRead = {
    boundary: await boundary.count() ? await boundary.inputValue() : null,
    retry: await retry.isVisible(), focusedRetry: await retry.and(page.locator(':focus')).count(),
    toasts: await page.getByRole('status').filter({ hasText: '已保存' }).count(),
  };
  let attemptedRetry: unknown = null;
  if (afterRead.retry) {
    const sent = waitForSettings(page, 'PUT');
    await retry.click();
    const result = await sent;
    await dialog.waitFor();
    const message = await dialog.getByRole('heading').textContent();
    await dialog.getByRole('button', { name: '读回当前配置' }).click();
    await dialog.waitFor({ state: 'hidden' });
    attemptedRetry = { status: result.status(), sameKey: result.request().headers()['idempotency-key'] === firstKey,
      samePayload: JSON.stringify(result.request().postDataJSON()) === JSON.stringify(firstPayload),
      message, afterConflictRead: { boundary: await boundary.inputValue(), actions: await save.or(retry).count(),
        toasts: await page.getByRole('status').filter({ hasText: '已保存' }).count() } };
  }
  expect(JSON.stringify({ confirmations, afterRead, attemptedRetry }, null, 2) + '\n')
    .toMatchSnapshot('business-day-settings-same-value-external.json');
});

test('设置三组的核实只读取当前空间中的原键，拒绝异体与 MCP 渠道', async ({ page, service }) => {
  const { request, web, mcp } = await goalTestSession(page, service);
  const day = await request('GET', '/settings/business-day');
  const setup = [
    { path: '/settings/business-day', method: 'PUT',
      original: { baseVersion: day.body.data.version, zoneId: 'Asia/Shanghai', boundaryTime: '06:00' }, different: { boundaryTime: '07:00' } },
    { path: '/schedule/settings', method: 'PATCH', original: { baseVersion: 0, focusMinutes: 58 }, different: { focusMinutes: 59 } },
    { path: '/repetition/settings', method: 'PATCH', original: { baseVersion: 0, round1Days: 2 }, different: { round1Days: 3 } },
  ];
  const receipts = [];
  for (const { path, method, original, different } of setup) {
    const resultPath = path + '/result';
    const key = path + '/receipt';
    const absent = await request('POST', resultPath, original, web, key);
    const written = await request(method, path, original, web, key);
    const confirmed = await request('POST', resultPath, original, web, key);
    const reused = await request('POST', resultPath, { ...original, ...different }, web, key);
    const denied = await request('POST', resultPath, original, mcp, key);
    receipts.push({
      path, absent: [absent.status, absent.body.data], written: written.status,
      confirmed: [confirmed.status, confirmed.body.data], reused: [reused.status, reused.body.code],
      denied: [denied.status, denied.body.code],
    });
  }
  expect(JSON.stringify(receipts, null, 2) + '\n').toMatchSnapshot('settings-write-results-http.json');
});

test('作息例外冲突只列日期，历史非整点日界只在取消待生效修改时可选', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:30');
  const { read, write, fixToday } = await webActions(page, service.url);
  const activityTagId = await fixToday();
  for (const [businessDate, nextDate] of [['2026-11-20', '2026-11-21'], ['2026-11-21', '2026-11-22']]) {
    const split = { local: nextDate + 'T03:00' };
    await write('POST', '/api/schedule/exceptions', { businessDate, slots: [
      { start: null, end: split, activityTagId, fixedOccupied: true },
      { start: split, end: null, activityTagId, fixedOccupied: true },
    ] });
  }
  await page.goto(service.url + '/settings');
  const panel = page.getByRole('region', { name: '业务日期', exact: true });
  const boundary = panel.getByRole('combobox', { name: '日界（整点）', exact: true });
  const timeZone = panel.getByRole('combobox', { name: '业务时区', exact: true });
  const save = panel.getByRole('button', { name: '保存', exact: true });
  const fractional = boundary.locator('option[value="04:30"]');
  const dialog = page.getByRole('alertdialog');
  const whenUnchanged = { value: await boundary.inputValue(), fractionalDisabled: await fractional.isDisabled(), actions: await save.count() };
  await boundary.selectOption('02:00');
  const rejected = waitForSettings(page, 'PUT');
  await save.click();
  await dialog.waitFor();
  const conflict = { status: (await rejected).status(), dialog: await dialog.ariaSnapshot() };
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  const inputAfterConflict = await boundary.inputValue();

  await boundary.selectOption('05:00');
  await save.click();
  await save.waitFor({ state: 'hidden' });
  const canCancel = { option: await fractional.textContent(), fractionalDisabled: await fractional.isDisabled() };
  await boundary.selectOption('04:30');
  await selectTimeZone(page, timeZone, 'UTC');
  const differentZone = { fractionalDisabled: await fractional.isDisabled(), saveDisabled: await save.isDisabled() };
  await selectTimeZone(page, timeZone, 'Asia/Shanghai');
  await save.click();
  await save.waitFor({ state: 'hidden' });
  const { current, lastSaved } = await read<BusinessDaySettingsVO>(endpoint);
  const afterCancel = { current: current.boundaryTime, lastSaved: lastSaved.boundaryTime };
  expect(JSON.stringify({ whenUnchanged, conflict, inputAfterConflict, canCancel, differentZone, afterCancel }, null, 2) + '\n')
    .toMatchSnapshot('business-day-settings-legacy.json');
});

async function selectTimeZone(page: Page, field: Locator, zoneId: string) {
  await field.fill(zoneId);
  const result = page.getByRole('listbox').getByRole('option', { name: new RegExp('^' + RegExp.escape(zoneId) + ' ·') });
  await result.click();
}

function waitForSettings(page: Page, method: 'GET' | 'PUT') {
  return page.waitForResponse(response => new URL(response.url()).pathname === endpoint && response.request().method() === method);
}

async function webActions(page: Page, url: string) {
  const headers = { Origin: url, 'Sec-Fetch-Site': 'same-origin' };
  const health = await page.request.get(url + '/api/health', { headers });
  if (!health.ok()) throw new Error(await health.text());
  const cookie = (await page.context().cookies()).find(item => item.name === 'XSRF-TOKEN');
  if (!cookie) throw new Error('缺少 Web CSRF Cookie');
  const read = async <T>(path: string): Promise<T> => {
    const response = await page.request.get(url + path, { headers });
    if (!response.ok()) throw new Error(await response.text());
    return (await response.json()).data;
  };
  const write = async (method: 'PUT' | 'POST', path: string, data: unknown) => {
    const response = await page.request.fetch(url + path, { method, data,
      headers: { ...headers, 'X-XSRF-TOKEN': decodeURIComponent(cookie.value), 'Idempotency-Key': randomUUID() },
    });
    if (!response.ok()) throw new Error(await response.text());
  };
  return { read, write, async fixToday() {
    const { items } = await read<{ items: { category: string; activityTagId: string }[] }>('/api/activity-tags');
    const activityTagId = items.find(tag => tag.category === 'LIFE')!.activityTagId;
    await write('POST', '/api/days/2026-11-19/unplanned-activities', { name: '固化当前业务日', activityTagId });
    return activityTagId;
  } };
}
