import { withFixtureGoal } from './goal-detail-fixture'
import { expect } from '@playwright/test';
import type { ActivityTagListVO } from '../src/features/schedule/types/schedule';
import { fixtureWriteHeaders, prepareWorkspace, test } from './isolated-server';
import { goalTestSession } from './goal-detail-fixture';

test.use({ initialClock: '2026-10-30T16:00:00Z' });

test('日计划原地新建和删除例外，刷新当天的时间轴、空时段与排程冲突', async ({ page, service }) => {
  const date = '2026-10-31';
  const dayPath = '/day/' + date;
  const planPath = '/api/days/' + date + '/plan';
  await prepareWorkspace(page, service.url, 'UTC', '04:00');
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!csrf) throw new Error('缺少隔离浏览器 CSRF Cookie');
  const webHeaders = { 'Sec-Fetch-Site': 'same-origin', Origin: service.url, 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
  const mcpHeaders = { Authorization: 'Bearer ' + await service.mcpToken() };
  async function write<T>(path: string, method: 'POST' | 'PUT' | 'PATCH', data: object, mcp = false): Promise<T> {
    const response = await page.request.fetch(service.url + path, {
      method, data, headers: await fixtureWriteHeaders(page.request, service.url + path, method, mcp ? mcpHeaders : webHeaders),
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

  const ownedTask = withFixtureGoal(page, service);
  const task = await write<{ taskId: string }>('/api/tasks', 'POST',
    await ownedTask({ name: '阅读材料', activityTagId: tag.activityTagId }), true);
  await write('/api/schedule/settings', 'PATCH', { baseVersion: 0, focusMinutes: 60 });
  await write(planPath, 'POST', {
    items: [{
      kind: 'TASK', taskId: task.taskId, activityTagId: tag.activityTagId, aiReason: null,
      timeRange: { start: { local: date + 'T10:00' }, end: { local: date + 'T11:00' } },
    }],
  }, true);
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

test('作息例外实际保存后丢失响应，读回同一天且保留草稿', async ({ page, service }) => {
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
  await tagPicker.selectOption({ label: '用餐' });

  const attempts: { legacyKey: string | null; status: number }[] = [];
  await page.route('**/api/schedule/exceptions', async route => {
    const upstream = await route.fetch();
    attempts.push({ legacyKey: route.request().headers()['idempotency-key'] ?? null, status: upstream.status() });
    await route.abort('failed');
  });
  const save = editor.getByRole('button', { name: '保存例外', exact: true });
  await save.click();
  const readBack = editor.getByRole('button', { name: '读回日期作息' });
  await readBack.waitFor();
  const pendingDraft = await tagPicker.locator('option:checked').textContent();
  await readBack.click();
  await readBack.waitFor({ state: 'hidden' });
  const later = await data('GET', '/days/' + date);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(JSON.stringify({
    pendingDraft, draftAfterRead: await tagPicker.locator('option:checked').textContent(), attempts,
    evidence: await editor.getByRole('status').allTextContents(), saveDisabled: await save.isDisabled(),
    actual: later.scheduleException.slots.map((slot: { activityTag: { name: string } }) => slot.activityTag.name),
    overflow,
  }, null, 2) + '\n').toMatchSnapshot('dayplan-schedule-uncertain-create.json');
});
