import { expect, type Page, type Response } from '@playwright/test';
import type { ActivityTagVO, ScheduleExceptionVO, SchedulePageVO, ScheduleSettingsVO, WeekTemplatePreviewVO } from '../src/features/schedule/types/schedule';
import type { BusinessDayChangePreviewVO } from '../src/features/settings/types/settings';
import { test } from './isolated-server';

async function waitWrite(page: Page, method: string, path: RegExp, action: () => Promise<void>) {
  const [result] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === method && path.test(new URL(response.url()).pathname)),
    action(),
  ]);
  return result;
}

async function readData<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok()) throw new Error(`HTTP ${response.status()} ${JSON.stringify(body)}`);
  return body.data;
}

async function initialize(page: Page, url: string, workspace: string) {
  await page.goto(url + '/setup');
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai');
  await page.getByLabel('位置', { exact: true }).fill(workspace);
  await page.getByRole('button', { name: '确认创建' }).click();
  await page.waitForURL(/\/day\/2026-11-19$/);
}

async function saveTemplate(page: Page) {
  await page.getByRole('link', { name: '作息', exact: true }).click();
  await page.getByRole('button', { name: '编辑周模板' }).click();
  await page.getByRole('button', { name: '星期五', exact: true }).last().click();
  await page.getByLabel('时段 1 具体名称').fill('星期五清晨');
  const preview = await waitWrite(page, 'POST', /\/week-template\/preview$/, () =>
    page.getByRole('button', { name: '预览生效' }).click());
  await waitWrite(page, 'PUT', /\/week-template$/, () =>
    page.getByRole('button', { name: '确认保存' }).click());
  await page.getByRole('status', { name: '' }).filter({ hasText: '已保存' }).first().waitFor();
  return readData<WeekTemplatePreviewVO>(preview);
}

test('例外覆盖单日，解除活动标签引用，再停用并处理同名恢复冲突', async ({ page, service }) => {
  await initialize(page, service.url, service.workspace);
  const preview = await saveTemplate(page);
  const targetDate = preview.effectiveFromDate;
  await page.getByRole('button', { name: '配置历史' }).click();
  await page.getByRole('button', { name: new RegExp(targetDate + '.*待生效') }).click();
  const readOnly = page.getByRole('dialog', { name: '配置历史' });
  await readOnly.getByText(/星期五清晨/).waitFor();
  const versionView = {
    readOnlyInputs: await readOnly.locator('input,textarea,select').count(),
    fridayCustomized: await readOnly.getByText(/星期五清晨/).count(),
  };
  await readOnly.getByRole('button', { name: '关闭' }).click();

  await page.getByRole('button', { name: '管理标签' }).click();
  let manage = page.getByRole('dialog', { name: '管理标签' });
  await manage.getByRole('button', { name: '新建活动标签' }).click();
  await manage.getByLabel('名称', { exact: true }).fill('通勤');
  await manage.getByRole('combobox', { name: '颜色', exact: true }).selectOption('exercise');
  let created = await waitWrite(page, 'POST', /\/activity-tags$/, () => manage.getByRole('button', { name: '新建', exact: true }).click());
  const original = await readData<ActivityTagVO>(created);
  await manage.getByRole('button', { name: '关闭' }).click();

  const dateInput = page.getByLabel('业务日期', { exact: true });
  await dateInput.fill(targetDate);
  await page.waitForURL((url) => url.searchParams.get('date') === targetDate);
  const typedDate = await dateInput.inputValue();
  const calendarButton = page.getByRole('button', { name: '打开日期选择器' });
  await calendarButton.focus();
  await calendarButton.press('Enter');
  const calendar = page.getByRole('dialog', { name: '选择业务日期' });
  await calendar.waitFor();
  const calendarFocus = await calendar.evaluate((element) => element.contains(document.activeElement));
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await calendar.waitFor({ state: 'hidden' });
  await page.waitForURL((url) => url.searchParams.get('date') === '2026-11-19');
  const calendarDate = await dateInput.inputValue();
  await dateInput.fill(targetDate);
  await page.getByRole('button', { name: '新建作息例外' }).click();
  await page.getByRole('dialog', { name: '新建作息例外' }).getByRole('button', { name: '继续', exact: true }).click();
  const createException = page.getByRole('dialog', { name: '新建作息例外' });
  await createException.getByLabel('例外时段 1 活动标签').selectOption(original.activityTagId);
  const covered = await waitWrite(page, 'POST', /\/schedule\/exceptions$/, () =>
    createException.getByRole('button', { name: '保存例外' }).click());
  const exception = await readData<ScheduleExceptionVO>(covered);

  await page.getByRole('button', { name: '管理标签' }).click();
  manage = page.getByRole('dialog', { name: '管理标签' });
  await manage.getByRole('button', { name: '停用通勤', exact: true }).click();
  const denied = await waitWrite(page, 'POST', /\/activity-tags\/\d+\/disable$/, () =>
    manage.getByRole('button', { name: '确认停用' }).click());
  const denial = await denied.json();
  await manage.getByRole('button', { name: `去调整 ${targetDate} 作息例外` }).click();
  const editException = page.getByRole('dialog', { name: '编辑作息例外' });
  await editException.getByRole('button', { name: '删除作息例外' }).click();
  await waitWrite(page, 'DELETE', /\/schedule\/exceptions\/\d+$/, () => page.getByRole('button', { name: '确认删除' }).click());

  await page.getByRole('button', { name: '管理标签' }).click();
  manage = page.getByRole('dialog', { name: '管理标签' });
  await manage.getByRole('button', { name: '停用通勤', exact: true }).click();
  const disabled = await waitWrite(page, 'POST', /\/activity-tags\/\d+\/disable$/, () => manage.getByRole('button', { name: '确认停用' }).click());
  const disabledTag = await readData<ActivityTagVO>(disabled);
  await manage.getByRole('button', { name: '恢复启用通勤', exact: true }).click();
  const enabled = await waitWrite(page, 'POST', /\/activity-tags\/\d+\/enable$/, () => manage.getByRole('button', { name: '确认恢复启用' }).click());
  const enabledTag = await readData<ActivityTagVO>(enabled);

  await manage.getByRole('button', { name: '停用通勤', exact: true }).click();
  await waitWrite(page, 'POST', /\/activity-tags\/\d+\/disable$/, () => manage.getByRole('button', { name: '确认停用' }).click());
  await manage.getByRole('button', { name: '新建活动标签' }).click();
  await manage.getByLabel('名称', { exact: true }).fill('通勤');
  created = await waitWrite(page, 'POST', /\/activity-tags$/, () => manage.getByRole('button', { name: '新建', exact: true }).click());
  const second = await readData<ActivityTagVO>(created);
  await manage.getByRole('button', { name: '恢复启用通勤', exact: true }).click();
  const conflict = await waitWrite(page, 'POST', /\/activity-tags\/\d+\/enable$/, () => manage.getByRole('button', { name: '确认恢复启用' }).click());
  const conflictBody = await conflict.json();
  const after = await page.evaluate(async (date) => {
    const [schedule, tags] = await Promise.all([
      fetch('/api/schedule?date=' + date).then((response) => response.json()),
      fetch('/api/activity-tags?includeDisabled=true').then((response) => response.json()),
    ]);
    return [schedule.data, tags.data.items] as [SchedulePageVO, ActivityTagVO[]];
  }, targetDate);
  const projection = {
    versionView,
    dateControl: { typedDate, calendarFocus, calendarDate },
    window: targetDate,
    exception: [covered.status(), exception.businessDate, exception.slots[0].activityTag.name],
    referenced: [denied.status(), denial.code, denial.activityTagReferences?.exceptionDates],
    restoredSource: after[0].selectedDay.source,
    disabled: [disabled.status(), disabledTag.activityTagId === original.activityTagId, !!disabledTag.disabledAt],
    enabled: [enabled.status(), enabledTag.activityTagId === original.activityTagId, !!enabledTag.disabledAt],
    duplicate: [conflict.status(), conflictBody.code, second.activityTagId !== original.activityTagId],
    finalTags: after[1].filter((tag) => tag.name === '通勤').map((tag) => ({
      original: tag.activityTagId === original.activityTagId, disabled: !!tag.disabledAt,
    })).sort((a, b) => Number(b.original) - Number(a.original)),
  };
  expect(JSON.stringify(projection, null, 2) + '\n').toMatchSnapshot('schedule-exception-tag.json');
});

test('设置先预览业务日变更，再读回已安排的配置', async ({ page, service }) => {
  await initialize(page, service.url, service.workspace);
  await page.getByRole('link', { name: '设置', exact: true }).click();
  const open = page.getByRole('button', { name: '修改日界与时区' });
  await open.focus();
  await open.press('Enter');
  const dialog = page.getByRole('dialog', { name: '修改业务日界与业务时区' });
  await dialog.waitFor();
  const focusInside = await dialog.evaluate((content) => content.contains(document.activeElement));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.textContent === '修改日界与时区');
  const focusReturned = await open.evaluate((button) => button === document.activeElement);
  await open.press('Enter');
  await dialog.getByLabel('日界', { exact: true }).selectOption('06:00');
  const previewResponse = await waitWrite(page, 'POST', /\/business-day\/preview$/, () =>
    dialog.getByRole('button', { name: '预览生效' }).click());
  const preview = await readData<BusinessDayChangePreviewVO>(previewResponse);
  const confirmed = await waitWrite(page, 'PUT', /\/business-day$/, () =>
    dialog.getByRole('button', { name: '确认安排修改' }).click());
  const after = await confirmed.json();
  await page.getByText(/已安排修改。/).waitFor();
  const projection = {
    keyboard: { focusInside, focusReturned },
    preview: [previewResponse.status(), preview.applicable, preview.current.boundaryTime, preview.proposed.boundaryTime,
      preview.effectiveFromDate, preview.transitionDay?.durationMinutes],
    confirmed: [confirmed.status(), after.data?.current.boundaryTime, after.data?.scheduled?.boundaryTime, after.data?.scheduled?.effectiveFromDate],
    visible: await page.getByText(/已安排修改。/).textContent(),
  };
  expect(JSON.stringify(projection, null, 2) + '\n').toMatchSnapshot('business-day-change.json');
});

test('周模板编辑基准改变时，仅重试尚未保存的周模板', async ({ page, context, service }) => {
  await initialize(page, service.url, service.workspace);
  await page.getByRole('link', { name: '作息', exact: true }).click();
  await page.getByRole('button', { name: '编辑周模板' }).click();
  const editor = page.getByRole('dialog', { name: '编辑周模板' });
  await editor.getByLabel('时段 1 具体名称').fill('保留的时段名称');
  await editor.getByText('同时编辑规划偏好', { exact: true }).click();
  await editor.getByLabel('默认专注时长（分钟）').fill('45');
  await waitWrite(page, 'POST', /\/week-template\/preview$/, () => editor.getByRole('button', { name: '预览生效' }).click());

  const another = await context.newPage();
  try {
    await another.goto(service.url + '/schedule');
    await another.getByRole('button', { name: '编辑周模板' }).click();
    await another.getByRole('button', { name: '预览生效' }).click();
    const competingWrite = await waitWrite(another, 'PUT', /\/week-template$/, () =>
      another.getByRole('button', { name: '确认保存' }).click());
    await readData(competingWrite);
  } finally {
    await another.close();
  }

  const [weekConflict, settings] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'PUT' && response.url().endsWith('/api/schedule/week-template')),
    page.waitForResponse((response) => response.request().method() === 'PATCH' && response.url().endsWith('/api/schedule/settings')),
    editor.getByRole('button', { name: '确认保存' }).click(),
  ]);
  const conflict = await weekConflict.json();
  const preferences = await readData<ScheduleSettingsVO>(settings);
  await editor.getByText('规划偏好已保存', { exact: true }).waitFor();
  const retained = await editor.getByLabel('时段 1 具体名称').inputValue();
  await editor.getByRole('button', { name: '采用最新版本作为编辑依据' }).click();
  await editor.getByRole('button', { name: '预览生效' }).click();

  let retrySettings = 0;
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && request.url().endsWith('/api/schedule/settings')) retrySettings += 1;
  });
  const retried = await waitWrite(page, 'PUT', /\/week-template$/, () =>
    editor.getByRole('button', { name: '确认保存' }).click());
  await readData(retried);
  await editor.waitFor({ state: 'hidden' });
  const after = await page.evaluate(async () => (await (await fetch('/api/schedule')).json()).data as SchedulePageVO);
  const projection = {
    firstCommit: [weekConflict.status(), conflict.code, settings.status(), preferences.focusMinutes],
    retained,
    retry: [retried.status(), retrySettings, after.settings.focusMinutes, after.template?.slots.some((slot) => slot.activityName === retained)],
  };
  expect(JSON.stringify(projection, null, 2) + '\n').toMatchSnapshot('schedule-partial-save.json');
});

test('写入响应丢失后，读回失败仍锁定原请求，恢复后用同键重放', async ({ page, service }, info) => {
  await initialize(page, service.url, service.workspace);
  await page.getByRole('link', { name: '作息', exact: true }).click();
  await page.getByRole('button', { name: '编辑规划偏好' }).click();
  const editor = page.getByRole('dialog', { name: '编辑规划偏好' });
  const focus = editor.getByLabel('默认专注时长（分钟）');

  const attempts: { key: string | undefined; body: string | null }[] = [];
  let firstStatus = 0;
  let firstVersion: number | undefined;
  let lostConnection = false;
  await page.route('**/api/schedule/settings', async (route) => {
    const request = route.request();
    attempts.push({ key: (await request.allHeaders())['idempotency-key'], body: request.postData() });
    if (attempts.length !== 1) {
      await route.continue();
      return;
    }
    const committed = await route.fetch({ maxRetries: 0 });
    firstStatus = committed.status();
    firstVersion = (await committed.json()).data?.version;
    lostConnection = true;
    await route.abort('failed');
  });
  await page.route('**/api/schedule', (route) => lostConnection ? route.abort('failed') : route.continue());
  await page.route('**/api/health', (route) => lostConnection ? route.abort('failed') : route.continue());

  const save = editor.getByRole('button', { name: '保存规划偏好' });
  await focus.fill('0');
  await save.click();
  await editor.getByText('请检查默认专注时长。', { exact: true }).waitFor();
  const invalid = { requests: attempts.length, field: await focus.getAttribute('aria-invalid') };
  await focus.fill('42');
  await save.click();
  const readBack = editor.getByRole('button', { name: '读回规划偏好' });
  const retry = editor.getByRole('button', { name: '按原请求重试' });
  await editor.getByText(/结果待核实/).waitFor();
  await page.locator('.connection').filter({ hasText: '服务不可用' }).waitFor();
  await readBack.click();
  await editor.getByText(/读回失败。/).waitFor();
  await info.attach('写入响应丢失', { body: await page.screenshot(), contentType: 'image/png' });
  const failedReadBack = {
    retryDisabled: await retry.isDisabled(),
    input: await editor.getByLabel('默认专注时长（分钟）').inputValue(),
  };
  lostConnection = false;
  const recoveredRead = await page.waitForResponse(response => new URL(response.url()).pathname === '/api/schedule' && response.ok());
  await readBack.waitFor({ state: 'hidden' });
  const beforeManualReplay = attempts.length;
  const replay = await waitWrite(page, 'PATCH', /\/api\/schedule\/settings$/, () => retry.click());
  const data = await readData<ScheduleSettingsVO>(replay);
  await editor.waitFor({ state: 'hidden' });

  const projection = {
    invalid, failedReadBack, firstStatus,
    recoveredRead: recoveredRead.status(), beforeManualReplay,
    attempts: attempts.length,
    preservedKey: !!attempts[0].key && attempts[0].key === attempts[1].key,
    preservedBody: attempts[0].body === attempts[1].body,
    replayStatus: replay.status(),
    sameVersion: firstVersion === data.version,
    savedFocusMinutes: data.focusMinutes,
  };
  await info.attach('读回及重放观测', { body: JSON.stringify(projection, null, 2), contentType: 'application/json' });
  expect(JSON.stringify(projection, null, 2) + '\n').toMatchSnapshot('schedule-uncertain-save.json');
});

test('规划偏好冲突时保留输入，重试只提交规划偏好', async ({ page, service }) => {
  await initialize(page, service.url, service.workspace);
  await page.getByRole('link', { name: '作息', exact: true }).click();
  await page.getByRole('button', { name: '编辑周模板' }).click();
  const editor = page.getByRole('dialog', { name: '编辑周模板' });
  await editor.getByLabel('时段 1 具体名称').fill('独立保存的周模板');
  await editor.getByText('同时编辑规划偏好', { exact: true }).click();
  const focus = editor.getByLabel('默认专注时长（分钟）');
  await focus.fill('55');
  await editor.getByLabel('第 2 轮（天）').fill('4');

  const concurrent = await page.evaluate(async () => {
    const token = document.cookie.split('; ').find((cookie) => cookie.startsWith('XSRF-TOKEN='))?.slice(11);
    if (!token) throw new Error('缺少 Web CSRF Cookie');
    const schedule = await (await fetch('/api/schedule')).json();
    const response = await fetch('/api/schedule/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(token), 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ baseVersion: schedule.data.settings.version, focusMinutes: 51 }),
    });
    return response.status;
  });
  await editor.getByRole('button', { name: '预览生效' }).click();
  await editor.getByRole('region', { name: '保存生效预览' }).waitFor();
  const conflict = await waitWrite(page, 'PATCH', /\/schedule\/settings$/, () =>
    editor.getByRole('button', { name: '确认保存' }).click());
  await editor.getByText('复习默认间隔已保存', { exact: true }).waitFor();
  const rows = await editor.getByRole('status').allTextContents();
  const retained = await focus.inputValue();
  const writes: string[] = [];
  page.on('request', (request) => {
    if (['PATCH', 'PUT'].includes(request.method())) writes.push(new URL(request.url()).pathname);
  });
  await editor.getByRole('button', { name: '采用最新规划偏好作为编辑依据' }).click();
  const saved = await waitWrite(page, 'PATCH', /\/schedule\/settings$/, () =>
    editor.getByRole('button', { name: '确认保存' }).click());
  await editor.waitFor({ state: 'hidden' });
  expect(JSON.stringify({
    concurrent, conflict: [conflict.status(), (await conflict.json()).code], rows, retained, writes,
    savedFocus: (await readData<ScheduleSettingsVO>(saved)).focusMinutes,
  }, null, 2) + '\n').toMatchSnapshot('schedule-partial-preferences-conflict.json');
});
