import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import type { DayPlanVO, DraftVO, ReplaceDraftDTO } from '../src/features/dayplan/types/dayplan';
import type { SchedulePageVO } from '../src/features/schedule/types/schedule';
import type { StatsVO } from '../src/features/stats/types/stats';
import { goalTestSession } from './goal-detail-fixture';
import { openDayExecution } from './day-plan-interactions';
import { prepareWorkspace, test } from './isolated-server';

const date = '2026-11-16';
const activityName = '阅读 Spring 官方文档：事务管理';
const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];

test.use({ initialClock: '2026-11-15T06:20:00Z' });

test('未来日的作息活动可记录备注和计时，正式任务可提前完成', async ({ page, service }) => {
  const { data, mcp, createTask } = await goalTestSession(page, service, date);
  const { items: tags } = await data('GET', '/activity-tags') as { items: SchedulePageVO['activityTags'] };
  const activityTagId = tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId;
  await data('POST', '/days/2026-11-14/unplanned-activities', { name: '已有历史记录', activityTagId });
  const { version } = await data('GET', '/settings/business-day');
  await data('PUT', '/settings/business-day', { baseVersion: version, boundaryTime: '04:00', zoneId: 'Asia/Tokyo' });
  await saveFormalSchedule(page);
  const taskName = '提前完成资料整理';
  const taskId = await createTask({ name: taskName, activityTagId });
  const draft = await data('PUT', '/days/' + date + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{ kind: 'TASK', taskId, activityTagId, aiReason: null,
      timeRange: { start: { local: date + 'T11:00' }, end: { local: date + 'T11:30' } } }],
  }, mcp) as DraftVO;
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion });
  const fetchDay = (day = date): Promise<DayPlanVO> => data('GET', '/days/' + day);
  await page.goto(service.url + '/day/' + date);
  const note = '午餐准备记录';
  const meal = page.locator('article.day-schedule-card').filter({ hasText: '12:00–12:30' });
  const title = meal.getByRole('button', { name: '用餐', exact: true });
  await title.click();
  const aside = page.getByRole('complementary', { name: '作息活动详情' });
  await aside.getByRole('heading', { name: '用餐', exact: true }).waitFor();
  const sidebarTime = await aside.locator('.day-compact-time').textContent();
  const before = await fetchDay();
  const linkedTaskAction = await aside.getByRole('link').count();
  await aside.getByRole('textbox', { name: '备注' }).fill(note);
  await aside.getByRole('button', { name: '保存备注' }).click();
  await aside.getByRole('button', { name: '保存备注' }).waitFor({ state: 'hidden' });

  await page.setViewportSize({ width: 390, height: 844 });
  await meal.getByRole('button', { name: '开始计时' }).click();
  await meal.getByRole('button', { name: '暂停计时' }).waitFor();
  await page.getByRole('button', { name: '前一天' }).click();
  const reminder = page.getByRole('region', { name: '未结束计时' });
  const ownerLink = reminder.getByRole('link', { name: '查看原业务日期' });
  const reminderOwner = await ownerLink.getAttribute('href');
  await ownerLink.click();
  await meal.getByRole('button', { name: '暂停计时' }).waitFor();
  const selectionReset = await title.getAttribute('aria-pressed');
  await title.click();
  const drawer = page.getByRole('dialog', { name: '作息活动详情' });
  const savedNote = await drawer.getByRole('textbox', { name: '备注' }).inputValue();
  await service.setClock('2026-11-15T06:25:00Z');
  await drawer.getByRole('button', { name: '修正结束时刻' }).click();
  const correction = page.getByRole('dialog', { name: '修正结束时刻' });
  const actualStart = await correction.getByRole('textbox', { name: '开始时刻' }).inputValue();
  await correction.getByLabel('结束时刻').fill('2026-11-15T14:25');
  await correction.getByRole('button', { name: '保存', exact: true }).click();
  await correction.waitFor({ state: 'hidden' });
  await drawer.getByRole('region', { name: '实际耗时' }).getByText('5 分钟', { exact: true }).waitFor();
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await drawer.getByRole('button', { name: '关闭详情' }).click();
  await drawer.waitFor({ state: 'hidden' });
  await title.and(page.locator(':focus')).waitFor();
  const focusRestored = await title.evaluate(element => document.activeElement === element);

  await page.setViewportSize({ width: 1440, height: 900 });
  const free = page.locator('article.day-schedule-card').filter({ hasText: '21:30–23:00' });
  await free.getByRole('button', { name: '开始计时' }).click();
  await free.getByRole('button', { name: '暂停计时' }).waitFor();
  await service.setClock('2026-11-15T06:26:00Z');
  await free.getByRole('button', { name: '暂停计时' }).click();
  await free.getByRole('button', { name: '继续计时' }).waitFor();

  const taskCard = page.locator('article[data-plan-item]').filter({ hasText: taskName });
  const timerPath = '/api/plan-items/' + before.items[0].planItemId + '/timer';
  let timerRequests = 0;
  await page.route('**' + timerPath, async route => {
    timerRequests++;
    await route.fetch();
    await route.abort('failed');
  });
  const checkedTimer = await Promise.all([
    page.waitForResponse(response => response.url().endsWith(timerPath + '/result')),
    taskCard.getByRole('button', { name: '开始计时' }).click(),
  ]).then(([response]) => response.status());
  await taskCard.getByRole('button', { name: '暂停计时' }).waitFor();
  await service.setClock('2026-11-15T06:31:00Z');
  await taskCard.getByRole('button', { name: '暂停计时' }).click();
  await taskCard.getByRole('button', { name: '继续计时' }).waitFor();
  await taskCard.getByRole('button', { name: taskName }).click();
  await openDayExecution(page);
  const status = page.getByRole('button', { name: '执行状态', exact: true });
  await status.click();
  await page.getByRole('menuitemradio', { name: '已完成', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: '把「' + taskName + '」标为已完成' });
  await confirmation.getByRole('radio', { name: /同时确认任务完成/ }).check();
  await confirmation.getByRole('button', { name: '确认', exact: true }).click();
  await confirmation.waitFor({ state: 'hidden' });
  await taskCard.getByRole('img', { name: '本次已完成', exact: true }).waitFor();

  const originalMeal = (await fetchDay()).scheduleActivities?.find(activity => activity.name === '用餐');
  if (!originalMeal?.scheduleTimeRange) throw new Error('缺少已开始的作息记录');
  const settings = await data('GET', '/schedule') as SchedulePageVO;
  const toTemplateSlot = ({ startTime, endTime, fixedOccupied, activityTag }: NonNullable<SchedulePageVO['template']>['baseSlots'][number]) =>
    ({ startTime, endTime, fixedOccupied, activityTagId: activityTag.activityTagId });
  await data('PUT', '/schedule/template', {
    baseSlots: settings.template!.baseSlots.map(toTemplateSlot).filter(slot => slot.startTime !== '12:00'),
    weekdayOverrides: settings.template!.weekdayOverrides.map(({ weekday, slots }) => ({ weekday, slots: slots.map(toTemplateSlot) })),
  });
  await page.reload();
  await meal.getByText('原作息时段', { exact: true }).waitFor();
  await title.click();
  const historicalNote = await aside.getByRole('textbox', { name: '备注' }).inputValue();
  const after = await fetchDay();
  const retainedMeal = await data('POST', '/days/' + date + '/schedule-activities', {
    activityTagId: originalMeal.activityTag.activityTagId, timeRange: originalMeal.scheduleTimeRange,
  });
  const actualDay = await fetchDay('2026-11-15');
  const task = await data('GET', '/tasks/' + taskId);
  const stats = await data('GET', '/stats?period=DAY&anchor=2026-11-15&dimension=ACTIVITY_TAG') as StatsVO;
  const facts = (segments: DayPlanVO['items'][number]['execution']['segments']) =>
    segments.map(segment => [segment.businessDate, segment.ownerBusinessDate, segment.state]);
  const observation = {
    relation: after.day.relation, beforeSave: before.scheduleActivities?.length ?? 0, sidebarTime, linkedTaskAction,
    reminderOwner, selectionReset, zones: [actualDay.day.zoneId, after.day.zoneId], actualStart,
    mobileOverflow, savedNote, focusRestored, historicalNote,
    retainedMeal: {
      range: await meal.locator('time').allTextContents(),
      originalCarrier: retainedMeal.unplannedActivityId === originalMeal.unplannedActivityId,
      originalSegment: retainedMeal.segments[0]?.segmentId === originalMeal.segments[0]?.segmentId,
    },
    formalVersion: [before.formalPlan?.planVersion, after.formalPlan?.planVersion],
    receipt: { timerRequests, checkedTimer }, unrelatedActivities: after.unplannedActivities.length,
    schedule: after.scheduleActivities?.map(activity => ({
      name: activity.name, note: activity.note?.text, actualSeconds: activity.actualSeconds, segments: facts(activity.segments),
    })),
    plan: after.items.map(item => ({ status: item.execution.status, actualSeconds: item.execution.actualSeconds, segments: facts(item.execution.segments) })),
    task: task.task.status,
    statistics: {
      day: stats.range.startDate, plannedSeconds: stats.measures.plannedActualSeconds, unplannedSeconds: stats.measures.unplannedActualSeconds,
      tags: stats.breakdown.items.map(row => [row.category.ref?.name, row.actualSeconds]).sort(),
    },
  };
  expect(JSON.stringify(observation, null, 2) + '\n').toMatchSnapshot('dayplan-advance-execution.json');
});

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
    const slots = (entries: typeof monday) => entries.map(([startTime, endTime, name, fixedOccupied]) => {
      const tag = data.activityTags.find(tag => tag.name === name);
      if (!tag) throw new Error('缺少活动标签 ' + name);
      return { startTime, endTime, activityTagId: tag.activityTagId, fixedOccupied: fixedOccupied ?? false };
    });
    const base = { baseSlots: slots(crossesBoundary ? monday.slice(1) : monday), weekdayOverrides: [{ weekday: 2, slots: slots(crossesBoundary ? tuesday.slice(1) : tuesday) }] };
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
  await page.getByText('今天没有正式计划', { exact: true }).click();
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
      ...(configured && { lunchTitle: await page.locator('[data-slot="timeline-item"][data-kind="fixed"]')
        .filter({ hasText: '12:00–12:30' }).locator('.day-timeline-fixed-title').textContent() }),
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
  async function choosePreviousDay(destination: string) {
    await calendarButton.press('Enter');
    await calendar.waitFor();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await page.waitForURL('**' + destination);
    await calendarButton.waitFor();
    return new URL(page.url()).pathname;
  }
  const planDate = await choosePreviousDay('/day/2026-11-16');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '后一天', exact: true }).click();
  await page.waitForURL('**/day/' + target);
  await page.getByRole('link', { name: '审阅草稿', exact: true }).click();
  await page.waitForURL('**/day/' + target + '/draft');
  await calendarButton.press('Enter');
  await calendar.getByRole('textbox', { name: '输入业务日期（年-月-日）' }).fill('2026-11-16');
  await page.waitForURL('**/day/2026-11-16/draft');
  const draftDate = new URL(page.url()).pathname;
  await page.evaluate(() => history.back());
  await page.waitForURL('**/day/' + target + '/draft');
  const publish = page.getByRole('button', { name: '发布草稿', exact: true });
  const reason = page.getByRole('button', { name: '1 项排程冲突', exact: true });
  await reason.waitFor();
  const blocked = await publish.isDisabled();
  const inFirstViewport = await reason.evaluate(element => {
    const box = element.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight;
  });
  const conflictId = await page.evaluate(async date => {
    const response = await fetch('/api/days/' + date + '/draft');
    return (await response.json()).data.schedulingConflicts[0].planItemIds[0] as string;
  }, target);
  await reason.press('Enter');
  const focusedConflict = await page.evaluate(id => document.activeElement?.closest('article')?.id === 'draft-' + id, conflictId);
  const conflictRow = page.locator('#draft-' + conflictId);
  const conflictType = conflictRow.getByRole('button', { name: '计划时段重叠', exact: true });
  const detailTarget = await conflictType.getAttribute('aria-controls');
  await conflictType.click();
  const fullConflict = await page.locator('#' + detailTarget).textContent();
  await conflictRow.getByRole('button', { name: /^修改/ }).click();
  const editor = page.getByRole('dialog', { name: '修改草稿计划项' });
  const start = editor.getByLabel('开始时刻');
  await start.fill(target + 'T18:01');
  await page.evaluate(() => window.scrollTo(0, 0));
  const backgroundDate = await page.locator('.day-plan-date-trigger').boundingBox();
  if (!backgroundDate) throw new Error('需要可见的日期栏');
  await page.mouse.click(backgroundDate.x + backgroundDate.width / 2, backgroundDate.y + backgroundDate.height / 2);
  const dateWhileEditing = new URL(page.url()).pathname;
  const retainedValue = await start.inputValue();
  await editor.getByRole('button', { name: '取消', exact: true }).click();
  const warning = await editor.getByRole('status').textContent();
  const leave = page.getByRole('alertdialog', { name: '有未保存的修改' });
  await page.evaluate(() => history.back());
  await leave.getByRole('button', { name: '继续编辑', exact: true }).click();
  await leave.waitFor({ state: 'hidden' });
  await page.waitForURL('**/day/' + target + '/draft');
  const retainedAfterBack = await start.inputValue();
  const backDestination = new URL(page.url()).pathname;
  await page.evaluate(() => history.forward());
  await leave.getByRole('button', { name: '放弃并离开', exact: true }).click();
  await page.waitForURL('**/day/2026-11-16/draft');
  await editor.waitFor({ state: 'hidden' });
  const forwardDestination = new URL(page.url()).pathname;
  await page.getByRole('link', { name: '返回日计划', exact: true }).click();
  await page.waitForURL('**/day/2026-11-16');
  const returned = new URL(page.url()).pathname;
  await page.goto(service.url + '/day/2026-11-16/review');
  const reviewDate = await choosePreviousDay('/day/2026-11-15/review');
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
    datePicker: { focusReturned, planDate, draftDate, returned, reviewDate },
    conflictShortcut: { blocked, inFirstViewport, focusedConflict, fullConflict },
    unsavedEditor: { dateWhileEditing, retainedValue, warning, retainedAfterBack, backDestination, forwardDestination },
  };
  expect(JSON.stringify(result, null, 2) + '\n').toMatchSnapshot('dayplan-pending-formal.json');
});

test('生活计划项与同标签的剩余作息分开展示，桌面与窄屏共用卡片', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const mealTag = await saveFormalSchedule(page);
  const reason = '「用餐」标签已开启纳入计划与记录，按作息安排。';
  const input: ReplaceDraftDTO = {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{
      kind: 'LIFE', activityTagId: mealTag, aiReason: reason,
      timeRange: { start: { local: date + 'T12:15' }, end: { local: date + 'T12:25' } },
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
  await page.getByRole('heading', { name: '用餐', exact: true }).waitFor();
  await page.getByRole('button', { name: 'AI安排', exact: true }).click();
  await page.getByText(reason, { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  const plan: DayPlanVO = await page.evaluate(async () => (await fetch('/api/days/' + location.pathname.split('/').pop()).then(res => res.json())).data);
  const viewport = await measure(page);
  const layout = [];
  const list = page.getByRole('region', { name: '计划项', exact: true });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await list.getByRole('button', { name: '打开时间轴', exact: true }).waitFor({ state: width === 390 ? 'visible' : 'hidden' });
    layout.push(await list.evaluate(element => ({
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      sleepCards: [...element.querySelectorAll('.day-schedule-card')].filter(card => card.textContent?.includes('睡眠')).length,
      sleepNodes: [...element.querySelectorAll('.day-timeline-fixed')].filter(row => row.textContent?.includes('睡眠')).length,
      cards: [...element.querySelectorAll('.day-formal-plan-item')].filter(card =>
        ['用餐', '工作', '自由'].includes(card.querySelector('.day-item-title')?.textContent ?? '')).map(card => [
        card.querySelector('.day-plan-time > span')?.textContent,
        card.querySelector('.day-item-title')?.textContent,
        card.hasAttribute('data-plan-item') ? '正式计划' : card.querySelector('.day-plan-fixed')?.textContent,
        card.querySelectorAll('button').length,
      ].join(' · ')),
    })));
  }
  const sample = {
    writes: [created.status, status],
    item: plan.items.map(item => [item.kind, item.title, item.activityTag.name, item.plannedMinutes, item.execution.status, item.aiReason]),
    viewport, layout,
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
    const continuation = await timeline.locator(pageKind === 'draft'
      ? '.day-track-continuations span' : '.day-timeline-continuation').allTextContents();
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

test('正式日计划时间轴和详情随视口切换，保留计划标题、时段分组和键盘焦点', async ({ page, service }, info) => {
  const { data, mcp, createGoal, createTask } = await goalTestSession(page, service, date);
  const goalName = '整理工单数据';
  const longTitle = '检查工单缺失值与重复记录'.repeat(6);
  const shortTitle = '汇总核对结果';
  const { goal: { goal: { goalId } } } = await createGoal({ name: goalName });
  const { items: tags } = await data('GET', '/activity-tags') as { items: SchedulePageVO['activityTags'] };
  const tagId = (code: string) => {
    const tag = tags.find(tag => tag.builtinCode === code);
    if (!tag) throw new Error('缺少活动标签 ' + code);
    return tag.activityTagId;
  };
  const study = tagId('STUDY');
  const taskId = await createTask({ name: longTitle, activityTagId: study, attributions: [{ goalId }] });
  const resultId = await createTask({ name: shortTitle, activityTagId: study });
  await data('PUT', '/schedule/template', {
    baseSlots: [
      ['04:00', '06:30', study], ['06:30', '09:00', study], ['09:00', '10:00', study],
      ['10:00', '11:00', tagId('WORK'), true], ['11:00', '17:00', study],
      ['21:00', '00:30', tagId('REST'), true],
    ].map(([startTime, endTime, activityTagId, fixedOccupied]) => ({
      startTime, endTime, activityTagId, fixedOccupied: Boolean(fixedOccupied),
    })), weekdayOverrides: [],
  });
  const input: ReplaceDraftDTO = {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [[taskId, '04:00', '04:30'], [resultId, '06:30', '07:00']].map(([taskId, start, end]) => ({
      kind: 'TASK', taskId, activityTagId: study, aiReason: null,
      timeRange: { start: { local: date + 'T' + start }, end: { local: date + 'T' + end } },
    })),
  };
  const draft = await data('PUT', '/days/' + date + '/draft', input, mcp) as DraftVO;
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion });
  const plan = await data('GET', '/days/' + date) as DayPlanVO;
  const firstPlan = plan.items[0];
  const formalRow = page.locator('#plan-item-' + firstPlan.planItemId);
  const title = formalRow.getByRole('button', { name: longTitle, exact: true });
  const detail = page.locator('.day-plan-detail');
  const detailPanel = detail.locator('.day-selected-item');
  const timeline = page.getByRole('complementary', { name: '业务日期时间轴' });
  const add = page.getByRole('button', { name: '新增计划项', exact: true });
  const datePicker = page.getByRole('button', { name: '打开日期选择器', exact: true });
  const breakTimer = page.getByRole('button', { name: '休息 10 分钟', exact: true });
  const more = page.getByRole('button', { name: '更多当日操作', exact: true });
  const timelineTrigger = page.getByRole('button', { name: '打开时间轴', exact: true });
  const focusReturned = (target: ReturnType<Page['locator']>) => target.evaluate(async element => {
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return element === document.activeElement;
  });
  const bounds = (target: ReturnType<Page['locator']>) => target.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) };
  });
  const decoration = (target: ReturnType<Page['locator']>) => target.evaluate(element => {
    const text = element.querySelector('.day-timeline-title') ?? element;
    return { decoration: getComputedStyle(text).textDecorationLine, focusVisible: element.matches(':focus-visible'),
      outlineStyle: getComputedStyle(element).outlineStyle };
  });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto(service.url + '/day/' + date);
  await title.waitFor();
  const timer = formalRow.getByRole('button', { name: '开始计时', exact: true });
  await timer.and(page.locator(':enabled')).waitFor();
  const future = {
    timerDisabled: await timer.isDisabled(),
    timerRound: await timer.evaluate(element => element.clientWidth === element.clientHeight
      && getComputedStyle(element).borderTopLeftRadius === '50%'),
    noticeVisible: await page.getByText('仅当天可计时', { exact: true }).isVisible(),
    planHeadingVisible: await page.getByRole('heading', { name: '计划项', exact: true })
      .evaluate(element => element.getBoundingClientRect().height > 1),
    contentWidth: (await bounds(page.locator('.day-plan-grid'))).width,
    addBackground: await add.evaluate(element => getComputedStyle(element).backgroundColor),
    addAtEnd: await add.evaluate(element => {
      const row = element.closest('header')!;
      return Math.abs(element.getBoundingClientRect().right - row.getBoundingClientRect().right) < 1;
    }),
  };
  const unselected = page.locator('.day-formal-plan-item').filter({ hasText: shortTitle });
  const surface = (target: ReturnType<Page['locator']>) => target.evaluate(element => ({
    background: getComputedStyle(element).backgroundColor,
    border: getComputedStyle(element).borderLeftColor,
  }));
  const surfaces = {
    selected: await surface(formalRow), unselected: await surface(unselected), detail: await surface(detailPanel),
  };
  await page.screenshot({ path: info.outputPath('dayplan-1280.png'), animations: 'disabled' });
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await breakTimer.waitFor();
    await expect(page.locator('main > header')).toHaveScreenshot(`dayplan-break-header-${viewport.width}.png`, {
      animations: 'disabled', maxDiffPixels: 24,
    });
    await page.screenshot({ path: info.outputPath(`dayplan-break-${viewport.width}.png`), animations: 'disabled' });
  }
  const geometry = [];
  for (const width of [1280, 900]) {
    await page.setViewportSize({ width, height: 850 });
    await timelineTrigger.waitFor({ state: width >= 1024 ? 'hidden' : 'visible' });
    const collapse = page.getByRole('button', { name: '收起详情', exact: true });
    const expand = page.getByRole('button', { name: '显示详情', exact: true });
    await collapse.waitFor();
    const expanded = await bounds(formalRow);
    const frame = await bounds(detailPanel);
    const firstEvent = await bounds(width >= 1024 ? timeline.locator('[data-slot="timeline-item"]').first() : page.locator('.day-view-actions'));
    const toggle = await bounds(collapse);
    await collapse.press('Enter');
    await expand.waitFor();
    const collapsed = await bounds(formalRow);
    const collapsedToggle = await bounds(expand);
    const keptFocus = await focusReturned(expand);
    await expand.press('Enter');
    const returnedFocus = await focusReturned(collapse);
    geometry.push({ width, overflow: await overflow(), frameTopDelta: frame.top - firstEvent.top,
      widths: [expanded.width, collapsed.width], leftDelta: collapsed.left - expanded.left,
      toggleDelta: [collapsedToggle.left - toggle.left, collapsedToggle.top - toggle.top], keptFocus, returnedFocus });
  }

  await page.setViewportSize({ width: 1280, height: 850 });
  await timeline.waitFor();
  await unselected.getByRole('button', { name: shortTitle, exact: true }).click();
  await title.hover();
  const listHover = await decoration(title);
  await page.mouse.move(0, 0);
  await page.keyboard.press('Tab');
  await title.focus();
  const listFocus = await decoration(title);
  await title.press('Enter');
  const listSelected = await title.evaluate((element: HTMLElement) => {
    element.blur();
    return { pressed: element.getAttribute('aria-pressed'), decoration: getComputedStyle(element).textDecorationLine };
  });
  const item = timeline.locator('[data-slot="timeline-item"]').filter({ has: title });
  const nodeAlignment = await item.evaluate(element => {
    const row = element.querySelector('.day-formal-plan-item')!.getBoundingClientRect();
    const node = element.querySelector('[data-slot="timeline-indicator"]')!.getBoundingClientRect();
    const text = element.querySelector('.day-item-title')!;
    const content = document.createRange();
    content.selectNodeContents(text);
    return { multiline: new Set([...content.getClientRects()].map(rect => rect.top)).size > 1,
      centerDelta: Math.round(node.top + node.height / 2 - row.top - row.height / 2) };
  });
  const groups = await timeline.locator('[data-slot="timeline-item"]').evaluateAll(elements => elements
    .map(element => [...element.querySelectorAll('button[aria-label^="空时段 "]')].map(slot => slot.getAttribute('aria-label')))
    .filter(group => group.some(label => /07:00|09:00|11:00/.test(label ?? ''))));
  const fixed = await timeline.locator('[data-slot="timeline-item"][data-kind="fixed"]')
    .filter({ hasText: '休息' }).textContent();
  const detailOnlyGoal = [await formalRow.getByText(goalName, { exact: false }).count(),
    await detail.getByText(goalName, { exact: false }).isVisible()];

  await service.setClock('2026-11-16T06:20:00Z');
  await data('POST', '/plan-items/' + firstPlan.planItemId + '/execution/status', {
    baseVersion: firstPlan.execution.version, status: 'COMPLETED',
  });
  const completedPlan = await data('GET', '/days/' + date) as DayPlanVO;
  const note = Array.from({ length: 36 }, (_, index) => '核对第 ' + (index + 1) + ' 批工单的数据质量').join('\n');
  await data('PATCH', '/plan-items/' + firstPlan.planItemId + '/execution', {
    baseVersion: completedPlan.items[0].execution.version, note,
  });
  await page.reload();
  await formalRow.getByRole('img', { name: '本次已完成', exact: true }).waitFor();
  const completed = {
    background: await formalRow.evaluate(element => getComputedStyle(element).backgroundColor),
    timerCanStart: await unselected.getByRole('button', { name: '开始计时', exact: true }).isEnabled(),
  };
  const responsive = [];
  for (const width of [720, 719, 632, 390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await detail.waitFor({ state: width >= 720 ? 'visible' : 'hidden' });
    await breakTimer.waitFor();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const addBounds = await bounds(add);
    const dateBounds = await bounds(datePicker);
    const breakBounds = await bounds(breakTimer);
    const navigation = await bounds(page.locator('.topbar'));
    responsive.push({ width, overflow: await overflow(), inlineDetail: await detail.isVisible(),
      timelineButton: await timelineTrigger.isVisible(), add: await add.isEnabled(),
      addInDateRow: Math.abs(addBounds.top + addBounds.height / 2 - dateBounds.top - dateBounds.height / 2) < 1,
      breakBelowNavigation: breakBounds.top >= navigation.top + navigation.height,
      breakAlignedWithMore: await more.isVisible() ? (await bounds(more)).top === breakBounds.top : null });
  }
  await more.press('Enter');
  const menu = page.getByRole('menu');
  await menu.waitFor();
  const menuActions = await menu.getByRole('menuitem').allTextContents();
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  const menuFocus = await focusReturned(more);

  await page.setViewportSize({ width: 320, height: 400 });
  await timelineTrigger.press('Enter');
  const timelineDialog = page.getByRole('dialog', { name: '时间轴', exact: true });
  await timelineDialog.waitFor();
  const timelineTitle = timelineDialog.locator('.day-timeline-activity').filter({ hasText: longTitle });
  const timelineSelected = await timelineTitle.evaluate(element => ({
    pressed: element.getAttribute('aria-pressed'),
    decoration: getComputedStyle(element.querySelector('.day-timeline-title')!).textDecorationLine,
  }));
  await timelineTitle.hover();
  const timelineHover = await decoration(timelineTitle);
  await page.mouse.move(0, 0);
  await page.keyboard.press('Tab');
  await timelineTitle.focus();
  const timelineFocus = await decoration(timelineTitle);
  const timelineCompleted = {
    background: await timelineTitle.evaluate(element => getComputedStyle(element).backgroundColor),
    label: await timelineTitle.getByText('已完成', { exact: true }).isVisible(),
  };
  const shell = await timelineDialog.elementHandle();
  const overlay = await page.locator('.day-drawer-overlay').elementHandle();
  await timelineTitle.press('Enter');
  const close = page.getByRole('button', { name: '关闭详情', exact: true });
  await close.waitFor();
  const drawer = page.getByRole('dialog').filter({ has: close });
  const sameSurface = await drawer.evaluate((element, original) => ({
    dialog: element === original.shell,
    overlay: document.querySelector('.day-drawer-overlay') === original.overlay,
    focus: element.contains(document.activeElement),
  }), { shell, overlay });
  await drawer.getByRole('textbox', { name: '备注', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('dayplan-drawer-320.png'), animations: 'disabled' });
  const scrolledAndCloseHit = await close.evaluate(async button => {
    const dialog = button.closest('[role=dialog]')!;
    const scroll = [dialog, ...dialog.querySelectorAll('*')].find(element =>
      element.scrollHeight > element.clientHeight + 20 && ['auto', 'scroll'].includes(getComputedStyle(element).overflowY));
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const rect = button.getBoundingClientRect();
    return { scrolled: Boolean(scroll?.scrollTop),
      closeHit: button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) };
  });
  await close.click();
  await drawer.waitFor({ state: 'hidden' });
  const mobile = {
    overflow: await overflow(), menuActions, menuFocus, timelineSelected, timelineHover, timelineFocus, timelineCompleted,
    sameSurface, ...scrolledAndCloseHit, returnedFocus: await focusReturned(title), selected: await formalRow.getAttribute('data-selected'),
  };
  expect(JSON.stringify({ future, surfaces, geometry, listHover, listFocus, listSelected, nodeAlignment, groups,
    fixed, detailOnlyGoal, completed, responsive, mobile }, null, 2) + '\n').toMatchSnapshot('dayplan-ordered-responsive.json');
});
