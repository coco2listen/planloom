import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { DraftVO } from '../src/features/dayplan/types/dayplan';
import type { ActivityTagListVO } from '../src/features/schedule/types/schedule';
import { prepareWorkspace, test } from './isolated-server';
import { goalTestSession } from './goal-detail-fixture';

test.use({ initialClock: '2026-10-30T16:00:00Z' });

test('日计划原地新建和删除例外，刷新当天的时间轴、空时段与排程冲突', async ({ page, service }) => {
  const date = '2026-10-31';
  const dayPath = '/day/' + date;
  const draftPath = '/api/days/' + date + '/draft';
  await prepareWorkspace(page, service.url, 'UTC', '04:00');
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!csrf) throw new Error('缺少隔离浏览器 CSRF Cookie');
  const webHeaders = { 'Sec-Fetch-Site': 'same-origin', Origin: service.url, 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
  const mcpHeaders = { Authorization: 'Bearer ' + await service.mcpToken() };
  async function write<T>(path: string, method: 'POST' | 'PUT', data: object, mcp = false): Promise<T> {
    const response = await page.request.fetch(service.url + path, {
      method, data, headers: { ...(mcp ? mcpHeaders : webHeaders), 'Idempotency-Key': randomUUID() },
    });
    if (!response.ok()) throw new Error(path + ' 返回 HTTP ' + response.status() + ' ' + await response.text());
    return (await response.json()).data;
  }

  const adjust = page.getByRole('button', { name: '调整当日作息', exact: true });
  const editor = page.getByRole('dialog', { name: '调整当日作息' });
  const timeline = page.getByRole('complementary', { name: '业务日期时间轴' });
  const plan = page.locator('section').filter({ has: page.getByRole('heading', { name: '计划项', exact: true }) });
  const confirmDelete = page.getByRole('dialog', { name: '删除 ' + date + ' 作息例外？' });
  async function observeDay() {
    return {
      fixed: await timeline.locator('.day-timeline-fixed-title').allTextContents(),
      free: await timeline.getByRole('button', { name: /^空时段/ })
        .evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))),
      fixedConflicts: await plan.locator('.day-alert').filter({ hasText: /^占用固定活动 ·/ }).locator('p').allTextContents(),
    };
  }

  await page.goto(service.url + dayPath);
  await page.getByRole('link', { name: '前往作息配置' }).waitFor();
  const unconfiguredEntry = await adjust.count();

  const tagsResponse = await page.request.get(service.url + '/api/activity-tags', { headers: webHeaders });
  const { data: tags }: { data: ActivityTagListVO } = await tagsResponse.json();
  const tag = tags.items.find(candidate => candidate.builtinCode === 'STUDY');
  const meal = tags.items.find(candidate => candidate.builtinCode === 'MEAL');
  if (!tag || !meal) throw new Error('缺少学习或用餐活动标签');
  await write('/api/schedule/template', 'PUT', {
    baseSlots: [],
    weekdayOverrides: [{
      weekday: 6,
      slots: [
        { startTime: '04:00', endTime: '09:00', activityTagId: meal.activityTagId, fixedOccupied: false },
        { startTime: '09:00', endTime: '17:00', activityTagId: tag.activityTagId, fixedOccupied: false },
      ],
    }],
  });
  await page.goto(service.url + '/day/2026-11-01');
  await adjust.click();
  await editor.getByRole('button', { name: '新增时段' }).waitFor();
  const tagPickers = editor.getByRole('combobox', { name: /^例外时段 \d+ 活动标签$/ });
  const emptyPrefill = await tagPickers.count();
  await editor.getByRole('button', { name: '新增时段' }).click();
  const newSlotAnchors = await editor.getByText(/业务日(起点|终点)/).allTextContents();
  await editor.getByRole('button', { name: '取消', exact: true }).click();

  const task = await write<{ taskId: string }>('/api/tasks', 'POST', { name: '阅读材料', activityTagId: tag.activityTagId }, true);
  const draft = await write<DraftVO>(draftPath, 'PUT', {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{
      kind: 'TASK', taskId: task.taskId, activityTagId: tag.activityTagId, aiReason: null,
      timeRange: { start: { local: date + 'T10:00' }, end: { local: date + 'T11:00' } },
    }],
  }, true);
  await write('/api/drafts/' + draft.draftId + '/publish', 'POST', { baseDraftVersion: draft.draftVersion });
  await service.setClock('2026-10-31T08:00:00Z');
  await page.goto(service.url + dayPath);
  await timeline.getByRole('button', { name: '空时段 09:00–10:00 · 学习', exact: true }).waitFor();
  const initial = await observeDay();

  await adjust.click();
  await tagPickers.nth(1).waitFor();
  const copiedTags = await tagPickers.locator('option:checked').allTextContents();
  const nameFields = await editor.getByRole('textbox', { name: /具体名称/ }).count();
  const overflow = await editor.evaluate(element => Math.max(
    element.scrollWidth - element.clientWidth,
    document.documentElement.scrollWidth - document.documentElement.clientWidth,
  ));
  await editor.getByRole('checkbox', { name: '固定占用' }).nth(1).check();
  await editor.getByRole('button', { name: '保存例外', exact: true }).click();
  await editor.waitFor({ state: 'hidden' });
  await plan.getByText('学习 · 09:00–17:00', { exact: true }).waitFor();
  const saved = await observeDay();

  await adjust.click();
  const outer = await editor.elementHandle();
  const mask = await page.locator('[data-slot="dialog-overlay"]').elementHandle();
  const deleteException = editor.getByRole('button', { name: '删除作息例外', exact: true });
  await deleteException.click();
  const deleteStep = await confirmDelete.evaluate((element, original) => ({
    sameDialog: element === original.outer,
    sameOverlay: document.querySelector('[data-slot="dialog-overlay"]') === original.mask,
    focused: document.activeElement?.textContent,
  }), { outer, mask });
  await page.keyboard.press('Escape');
  const returnedStep = {
    editorOpen: await editor.isVisible(),
    focusRestored: await deleteException.evaluate(button => button === document.activeElement),
  };
  await deleteException.click();
  await confirmDelete.getByRole('button', { name: '确认删除', exact: true }).click();
  await confirmDelete.waitFor({ state: 'hidden' });
  await timeline.getByRole('button', { name: '空时段 09:00–10:00 · 学习' }).waitFor();

  expect(JSON.stringify({
    unconfiguredEntry, emptyPrefill, newSlotAnchors, copiedTags, nameFields, overflow,
    initial, saved, deleteStep, returnedStep, restored: await observeDay(), path: new URL(page.url()).pathname,
  }, null, 2) + '\n').toMatchSnapshot('dayplan-schedule.json');
});

test('新建作息例外响应丢失后，恢复连接时保留草稿和原请求', async ({ page, service }) => {
  const date = '2026-10-31';
  const { data } = await goalTestSession(page, service, date);
  const tags: ActivityTagListVO = await data('GET', '/activity-tags');
  const study = tags.items.find(tag => tag.builtinCode === 'STUDY')!;
  await data('PUT', '/schedule/template', { baseSlots: [{ startTime: '10:00', endTime: '11:00',
    activityTagId: study.activityTagId, fixedOccupied: false }], weekdayOverrides: [] });
  await page.goto(service.url + '/day/' + date);
  await page.getByRole('button', { name: '调整当日作息', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '调整当日作息' });
  const tagPicker = editor.getByRole('combobox', { name: '例外时段 1 活动标签', exact: true });
  const selectedTag = tagPicker.locator('option:checked');
  await tagPicker.selectOption({ label: '用餐' });

  const attempts: { key: string; payload: string | null; status: number; exceptionId: string }[] = [];
  await page.route('**/api/schedule/exceptions', async route => {
    const upstream = await route.fetch();
    const body = await upstream.json();
    attempts.push({ key: (await route.request().allHeaders())['idempotency-key'], payload: route.request().postData(),
      status: upstream.status(), exceptionId: body.data?.exceptionId });
    if (attempts.length === 1) await route.abort('failed');
    else await route.fulfill({ response: upstream });
  });
  await editor.getByRole('button', { name: '保存例外', exact: true }).click();
  const readBack = editor.getByRole('button', { name: '读回日期作息' });
  await readBack.waitFor();
  await page.context().setOffline(true);
  await page.locator('.connection[aria-label="服务不可用，刷新状态"]').waitFor();

  const failRead = Promise.withResolvers<void>();
  const effectiveRoute = /\/api\/schedule\/effective\?/;
  await page.route(effectiveRoute, async route => {
    await failRead.promise;
    await route.abort('failed');
  });
  const readStarted = page.waitForRequest(effectiveRoute);
  await page.context().setOffline(false);
  await readStarted;
  const afterRender = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await afterRender();
  const pendingDraft = await selectedTag.textContent();
  const effectiveFailed = page.waitForEvent('requestfailed', request => effectiveRoute.test(request.url()));
  failRead.resolve();
  await effectiveFailed;
  await afterRender();
  const retry = editor.getByRole('button', { name: '按原请求重试', exact: true });
  await retry.waitFor({ timeout: 5000 });
  const failedReadDraft = await selectedTag.textContent();
  await retry.click();
  await editor.waitFor({ state: 'hidden' });
  const revised = page.getByRole('complementary', { name: '业务日期时间轴' }).locator('.day-timeline-fixed-title')
    .filter({ hasText: /^用餐$/ });
  await revised.waitFor();
  const [first, replay] = attempts;
  expect(JSON.stringify({ pendingDraft, failedReadDraft, attempts: attempts.map(attempt => attempt.status),
    sameKey: !!first?.key && first.key === replay?.key, samePayload: first?.payload === replay?.payload,
    sameException: !!first?.exceptionId && first.exceptionId === replay?.exceptionId, rendered: await revised.textContent(),
  }, null, 2) + '\n').toMatchSnapshot('dayplan-schedule-uncertain-create.json');
});
