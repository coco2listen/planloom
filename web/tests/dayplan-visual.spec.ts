import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import type { DayPlanVO, DraftVO, ReplaceDraftDTO } from '../src/features/dayplan/types/dayplan';
import type { SchedulePageVO } from '../src/features/schedule/types/schedule';
import { prepareWorkspace, test } from './isolated-server';

const date = '2026-11-16';
const activityName = '阅读 Spring 官方文档：事务管理';
const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];

test.use({ initialClock: '2026-11-15T06:20:00Z' });

async function write(page: Page, path: string, method: 'POST' | 'PUT', data: object) {
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')?.value;
  if (!csrf) throw new Error('缺少隔离浏览器 CSRF Cookie');
  const response = await page.request.fetch(path, {
    method, data, headers: { Origin: new URL(page.url()).origin, 'Sec-Fetch-Site': 'same-origin',
      'X-XSRF-TOKEN': decodeURIComponent(csrf), 'Idempotency-Key': randomUUID() },
  });
  if (!response.ok()) throw new Error(path + ' 返回 HTTP ' + response.status() + ' ' + await response.text());
  return (await response.json()).data;
}

async function saveFormalSchedule(page: Page, crossesBoundary = false) {
  const monday: readonly [string, string, string, boolean?][] = [
    ['04:00', '07:30', '睡眠'], ['07:30', '08:00', '用餐'], ['08:00', '09:30', '复习'],
    ['09:30', '11:00', '实践'], ['11:00', '12:00', '学习'], ['12:00', '12:30', '用餐'],
    ['12:30', '13:30', '休息'], ['13:30', '16:00', '实践'], ['16:00', '17:00', '工作', true],
    ['17:00', '18:00', '学习'], ['18:00', '19:00', '用餐'], ['19:00', '21:30', '学习'],
    ['21:30', '23:00', '自由'], ['23:00', crossesBoundary ? '07:30' : '04:00', '睡眠'],
  ];
  const tuesday: typeof monday = [
    ...monday.slice(0, 7),
    ['13:30', '15:30', '实践'], ['15:30', '16:30', '学习'], ['16:30', '18:00', '工作', true],
    ['18:00', '19:00', '用餐'], ['19:00', '20:30', '学习'], ['20:30', '21:30', '运动'],
    ...monday.slice(-2),
  ];
  return page.evaluate(async ({ monday, tuesday, crossesBoundary }) => {
    const { data }: { data: SchedulePageVO } = await fetch('/api/schedule').then(response => response.json());
    const csrf = document.cookie.split('; ').find(entry => entry.startsWith('XSRF-TOKEN='))?.slice(11) ?? '';
    const slots = (entries: typeof monday, names: boolean) => entries.map(([startTime, endTime, name, fixedOccupied]) => {
      const tag = data.activityTags.find(tag => tag.name === name);
      if (!tag) throw new Error('缺少活动标签 ' + name);
      return { startTime, endTime, activityTagId: tag.activityTagId, fixedOccupied: fixedOccupied ?? false,
        ...(names && startTime === '12:00' ? { activityName: '午餐' } : {}) };
    });
    const base = { baseSlots: slots(crossesBoundary ? monday.slice(1) : monday, true), weekdayOverrides: [{ weekday: 2, slots: slots(crossesBoundary ? tuesday.slice(1) : tuesday, false) }],
      todayRemaining: 'USE_NEW' };
    async function save(path: string, method: string, body: object) {
      const response = await fetch(path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-XSRF-TOKEN': decodeURIComponent(csrf),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error('正式画板作息写入 HTTP ' + response.status + ' ' + await response.text());
      return response.json();
    }
    await save('/api/schedule/template', 'PUT', base);
    const meal = data.activityTags.find(tag => tag.name === '用餐');
    if (!meal) throw new Error('缺少用餐活动标签');
    await save('/api/activity-tags/' + meal.activityTagId, 'PATCH', { baseVersion: meal.version, includeInPlan: true });
    return meal.activityTagId;
  }, { monday, tuesday, crossesBoundary });
}

async function addFormalActivity(page: Page) {
  await page.getByRole('button', { name: '记录计划外活动', exact: true }).click();
  const form = page.getByRole('dialog', { name: '记录计划外活动' });
  await form.getByLabel('活动名称', { exact: true }).fill(activityName);
  await form.getByRole('combobox', { name: /^活动标签/ }).selectOption({ label: '学习' });
  await form.getByLabel('开始时刻', { exact: true }).fill(date + 'T10:00');
  await form.getByLabel('结束时刻', { exact: true }).fill(date + 'T11:20');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await page.getByRole('button', { name: activityName, exact: true }).waitFor();
  await page.locator('h1').click();
}

async function measure(page: Page) {
  const samples = [];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
    samples.push({ width: viewport.width, overflow });
  }
  return samples;
}

for (const configured of [false, true]) {
  const board = configured ? '补充A_今天没有正式计划' : '作息未配置';
  test('日计划正式视觉 · ' + board, async ({ page, service }) => {
    await prepareWorkspace(page, service.url);
    if (configured) await saveFormalSchedule(page);
    await service.setClock('2026-11-16T06:20:00Z');
    await page.goto(service.url + '/day/' + date);
    await addFormalActivity(page);
    const plan: DayPlanVO = await page.evaluate(async () => (await fetch('/api/days/' + location.pathname.split('/').pop()).then(res => res.json())).data);
    const snapshots = {
      date: plan.day.businessDate,
      relation: plan.day.relation,
      configured: plan.day.scheduleConfigured,
      formalItems: plan.items.length,
      activity: plan.unplannedActivities.map(item => [item.name, item.activityTag.name, item.actualSeconds, Boolean(item.task)]),
      viewport: await measure(page),
    };
    expect(JSON.stringify(snapshots, null, 2) + '\n').toMatchSnapshot(configured
      ? 'dayplan-empty-formal.json' : 'dayplan-unconfigured-formal.json');
  });
}

test('日计划正式视觉 · 未来日期有待审核草稿', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const mealTag = await saveFormalSchedule(page);
  await service.setClock('2026-11-16T14:35:00Z');
  const target = '2026-11-17';
  const range = (from: string, to: string) => ({ start: { local: target + 'T' + from }, end: { local: target + 'T' + to } });
  const input: ReplaceDraftDTO = {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [
      { kind: 'LIFE', activityTagId: mealTag, timeRange: range('18:00', '18:20'), aiReason: null },
      { kind: 'LIFE', activityTagId: mealTag, timeRange: range('18:30', '18:50'), aiReason: null },
    ],
  };
  const created = await fetch(service.url + '/api/days/' + target + '/draft', {
    method: 'PUT',
    headers: {
      'Authorization': 'Bearer ' + await service.mcpToken(), 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID(),
    },
    body: JSON.stringify(input),
  });
  if (!created.ok) throw new Error('构造正式草稿入口返回 HTTP ' + created.status + ' ' + await created.text());
  const { data: draft }: { data: DraftVO } = await created.json();
  await service.setClock('2026-11-16T14:36:00Z');
  await page.goto(service.url + '/day/' + target);
  await page.getByRole('heading', { name: '17日 星期二' }).waitFor();
  const moved = await page.evaluate(async ({ draft, changedTime }) => {
    const csrf = document.cookie.split('; ').find(entry => entry.startsWith('XSRF-TOKEN='))?.slice(11) ?? '';
    const response = await fetch('/api/drafts/' + draft.draftId + '/items/' + draft.items[1].planItemId, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID(), 'X-XSRF-TOKEN': decodeURIComponent(csrf),
      },
      body: JSON.stringify({ baseDraftVersion: draft.draftVersion, timeRange: changedTime }),
    });
    if (!response.ok) throw new Error('移动草稿项返回 HTTP ' + response.status + ' ' + await response.text());
    return response.status;
  }, { draft, changedTime: range('18:10', '18:30') });
  await page.reload();
  await page.getByRole('link', { name: '审阅草稿', exact: true }).waitFor();
  await page.getByText('存在 1 项排程冲突，解决后才能发布').waitFor();
  const plan: DayPlanVO = await page.evaluate(async () => (await fetch('/api/days/' + location.pathname.split('/').pop()).then(res => res.json())).data);
  const viewport = await measure(page);
  const calendarButton = page.getByRole('button', { name: '打开日期选择器', exact: true });
  const calendar = page.getByRole('dialog', { name: '选择业务日期', exact: true });
  await calendarButton.press('Enter');
  await calendar.waitFor();
  await page.keyboard.press('Escape');
  await calendar.waitFor({ state: 'hidden' });
  const focusReturned = await calendarButton.evaluate(element => element === document.activeElement);
  await calendarButton.press('Enter');
  await calendar.waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/day/2026-11-16');
  await page.getByRole('heading', { name: '16日 星期一' }).waitFor();
  const result = {
    writes: [created.status, moved],
    date: plan.day.businessDate,
    relation: plan.day.relation,
    conflicts: plan.draftSummary?.unresolvedConflictCount,
    aiRevision: plan.draftSummary?.latestAiRevision && {
      instant: new Date(plan.draftSummary.latestAiRevision.revisionAt).toISOString(),
      webEditedAfter: plan.draftSummary.latestAiRevision.webEditedAfter,
    },
    viewport,
    datePicker: { focusReturned, day: new URL(page.url()).pathname.split('/').pop() },
  };
  expect(JSON.stringify(result, null, 2) + '\n').toMatchSnapshot('dayplan-pending-formal.json');
});

test('日计划正式视觉 · 生活计划项详情头部', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const mealTag = await saveFormalSchedule(page);
  const reason = '「用餐」标签已开启纳入计划与记录，按作息安排。';
  const input: ReplaceDraftDTO = {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{
      kind: 'LIFE', activityTagId: mealTag, aiReason: reason,
      timeRange: { start: { local: date + 'T12:00' }, end: { local: date + 'T12:30' } },
    }],
  };
  const created = await fetch(service.url + '/api/days/' + date + '/draft', {
    method: 'PUT',
    headers: {
      'Authorization': 'Bearer ' + await service.mcpToken(), 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID(),
    },
    body: JSON.stringify(input),
  });
  if (!created.ok) throw new Error('生活计划项草稿返回 HTTP ' + created.status + ' ' + await created.text());
  const { data: draft }: { data: DraftVO } = await created.json();
  await page.goto(service.url + '/day/' + date + '/draft');
  const status = await page.evaluate(async ({ draftId, draftVersion }) => {
    const csrf = document.cookie.split('; ').find(entry => entry.startsWith('XSRF-TOKEN='))?.slice(11) ?? '';
    const response = await fetch('/api/drafts/' + draftId + '/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID(), 'X-XSRF-TOKEN': decodeURIComponent(csrf),
      },
      body: JSON.stringify({ baseDraftVersion: draftVersion }),
    });
    if (!response.ok) throw new Error('发布生活计划返回 HTTP ' + response.status + ' ' + await response.text());
    return response.status;
  }, { draftId: draft.draftId, draftVersion: draft.draftVersion });
  await service.setClock('2026-11-16T06:20:00Z');
  await page.goto(service.url + '/day/' + date);
  await page.getByRole('heading', { name: '午餐', exact: true }).waitFor();
  await page.getByText(reason, { exact: true }).waitFor();
  const plan: DayPlanVO = await page.evaluate(async () => (await fetch('/api/days/' + location.pathname.split('/').pop()).then(res => res.json())).data);
  const sample = {
    writes: [created.status, status],
    item: plan.items.map(item => [item.kind, item.title, item.activityTag.name, item.plannedMinutes, item.execution.status, item.aiReason]),
    viewport: await measure(page),
  };
  expect(JSON.stringify(sample, null, 2) + '\n').toMatchSnapshot('dayplan-life-detail-formal.json');
});


test('草稿与正式计划的时间轴可打开预填时段的表单', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await saveFormalSchedule(page, true);
  const path = service.url + '/api/days/' + date + '/draft';
  const response = await fetch(path, {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': randomUUID(),
      'Content-Type': 'application/json' },
    body: JSON.stringify({ draftId: null, baseDraftVersion: null, aiSummary: null, items: [], unscheduledTasks: [] }),
  });
  if (!response.ok) throw new Error(path + ' 返回 HTTP ' + response.status + ' ' + await response.text());
  const { data: draft }: { data: DraftVO } = await response.json();
  const observations = [];
  for (const pageKind of ['draft', 'formal']) {
    const target = service.url + '/day/' + date;
    if (pageKind === 'formal') {
      await write(page, service.url + '/api/drafts/' + draft.draftId + '/publish', 'POST',
        { baseDraftVersion: draft.draftVersion });
    }
    await page.goto(target + (pageKind === 'draft' ? '/draft' : ''));
    const timeline = page.getByRole('complementary', { name: '业务日期时间轴' });
    const slot = timeline.getByRole('button', { name: '空时段 11:00–12:00 · 学习', exact: true });
    const label = await slot.getAttribute('aria-label');
    const continuation = await timeline.locator('.day-track-continuations span').allTextContents();
    await slot.click();
    const dialog = page.getByRole('dialog', { name: '新增计划项' });
    const observation = {
      page: pageKind,
      slot: label,
      continuation,
      time: [await dialog.getByLabel('开始时刻').inputValue(), await dialog.getByLabel('结束时刻').inputValue()],
      tag: await dialog.getByRole('combobox', { name: '活动标签' }).locator('option:checked').textContent(),
      viewport: await measure(page),
    };
    await dialog.getByRole('radio', { name: /活动标签/ }).check();
    await dialog.getByRole('combobox', { name: '活动标签' }).selectOption({ label: '用餐' });
    await dialog.getByLabel('开始时刻').fill(date + 'T16:15');
    await dialog.getByLabel('结束时刻').fill(date + 'T16:45');
    await dialog.getByRole('button', { name: '新增', exact: true }).click();
    const rejection = dialog.getByRole('alert');
    await rejection.waitFor();
    observations.push({ ...observation, fixedOccupation: await rejection.getByRole('listitem').textContent() });
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await dialog.getByRole('button', { name: '放弃修改', exact: true }).click();
  }
  expect(JSON.stringify(observations, null, 2) + '\n').toMatchSnapshot('dayplan-free-slot-prefill.json');
});
