import { randomUUID } from 'node:crypto';
import { openDayExecution } from './day-plan-interactions';
import { readFile } from 'node:fs/promises';
import { expect, type APIResponse, type Page, type TestInfo } from '@playwright/test';
import type { DayReviewVO } from '../src/features/dayreview/types/dayreview';
import type { ExecutionSegmentVO } from '../src/features/execution/types/execution';
import { recordedReviewConfirmation, seedConfirmableReviewActivity, seedReviewBoards } from './day-review-fixture';
import { goalTestSession } from './goal-detail-fixture';
import { componentEvidence, designEvidence, variantEvidence } from './visual-evidence';
import { prepareWorkspace, test } from './isolated-server';

const confirmationNow = '2026-11-16T14:25:00Z';
test.use({ initialClock: confirmationNow });

async function data(response: APIResponse) {
  if (!response.ok()) throw new Error(`HTTP ${response.status()} ${await response.text()}`);
  return (await response.json()).data;
}

async function setupReview(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> }) {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00');
  const cookie = (await page.context().cookies()).find(item => item.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const request = (path: string, headers: Record<string, string> = web) =>
    page.request.get(service.url + '/api/' + path, { headers });
  const post = (path: string, payload: unknown) => page.request.post(service.url + '/api/' + path,
    { data: payload, headers: { ...web, 'Idempotency-Key': randomUUID() } });
  return { web, mcp, request, post };
}

test('复盘读取保留有效事实，未来日期返回可供页面跳转的业务日', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z');
  const { mcp, request, post } = await setupReview(page, service);
  const date = '2026-11-19';
  const tags = await data(await request('activity-tags'));
  const tag = tags.items.find((value: { builtinCode: string }) => value.builtinCode === 'STUDY').activityTagId;
  await data(await post(`days/${date}/unplanned-activities`, {
    name: '补读笔记', activityTagId: tag, timeRange: {
      start: { local: date + 'T10:00' }, end: { local: date + 'T10:30' },
    },
  }));
  const today = await request(`days/${date}/review`);
  const readByMcp = await request(`days/${date}/review`, mcp);
  const future = await request('days/2026-11-20/review');
  const invalid = await request('days/2026-11-99/review');
  const invalidToken = await request(`days/${date}/review`, { Authorization: 'Bearer invalid' });
  async function project(response: APIResponse) {
    const body = await response.json();
    if (!response.ok()) return [response.status(), body.code];
    const review = body.data;
    return [response.status(), review.day.relation, review.day.allowedActions, review.summary.plannedMinutes,
      review.summary.plannedActualSeconds, review.summary.unplannedActualSeconds, review.summary.totalActualSeconds,
      review.unplannedActivities.map((activity: { name: string; allowedActions: string[] }) =>
        [activity.name, activity.allowedActions]),
      review.pendingChecks.map((item: { kind: string }) => item.kind)];
  }
  expect(JSON.stringify({
    today: await project(today), mcp: await project(readByMcp), future: await project(future),
    invalid: await project(invalid), invalidToken: await project(invalidToken),
  }, null, 2) + '\n').toMatchSnapshot('day-review-http.json');
});

test('提前执行在实际日期计入复盘，完成状态留在原计划', async ({ page, service }) => {
  const { data: api, mcp, createTask } = await goalTestSession(page, service, '2026-11-16', '04:00');
  const actualDate = '2026-11-16';
  const ownerDate = '2026-11-17';
  const tag = (await api('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK');
  const activityTagId = tag.activityTagId;
  const taskId = await createTask({ name: '提前核对计划任务', activityTagId });
  await api('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] });
  await api('POST', `/days/${ownerDate}/plan`, {
    items: [{ kind: 'TASK', taskId, activityTagId, aiReason: null,
      timeRange: { start: { local: `${ownerDate}T09:00` }, end: { local: `${ownerDate}T10:00` } } }],
  }, mcp);
  const initialPlan = await api('GET', `/days/${ownerDate}`);
  await api('POST', `/days/${actualDate}/review/confirmation`);
  const itemPath = `/plan-items/${initialPlan.items[0].planItemId}`;
  const read = (date: string): Promise<DayReviewVO> => api('GET', `/days/${date}/review`);
  const timer: ExecutionSegmentVO = await api('POST', itemPath + '/timer', { baseVersion: 0 });
  const running = await read(actualDate);
  await service.setClock('2026-11-16T14:30:00Z');
  const tomorrow = await api('GET', `/days/${ownerDate}`);
  await api('POST', itemPath + '/execution/status', { status: 'COMPLETED',
    baseVersion: tomorrow.items[0].execution.version, stopRunningSegmentId: timer.segmentId });
  const actual = await read(actualDate);

  await page.goto(`${service.url}/day/${actualDate}/review`);
  const summary = page.locator('.review-overview');
  await summary.waitFor();
  const actualOverview = await summary.locator('dl > div').evaluateAll(rows => rows.map(row =>
    [row.querySelector('dt')?.textContent, row.querySelector('dd')?.textContent]));

  await service.setClock('2026-11-16T21:00:00Z');
  const owner = await read(ownerDate);
  await page.goto(`${service.url}/day/${ownerDate}/review`);
  await page.getByRole('button', { name: '提前核对计划任务', exact: true }).waitFor();
  const ownerTimeline = await page.getByRole('button', { name: '实际：提前核对计划任务', exact: true }).count();

  const project = (value: DayReviewVO) => ({
    version: value.formalPlan?.versionNo ?? null,
    facts: [value.summary.plannedMinutes, value.summary.plannedActualSeconds, value.summary.totalActualSeconds,
      value.summary.itemsWithRecords, value.summary.unfinishedSegmentCount],
    items: value.items.map(({ item }) => [item.title, item.execution.status, item.execution.actualSeconds]),
  });
  expect(JSON.stringify({
    running: [running.runningTimer?.businessDate, running.runningTimer?.ownerBusinessDate,
      running.pendingChecks.map(check => check.kind), running.summary.unfinishedSegmentCount],
    actual: project(actual), actualConfirmation: actual.confirmation?.updatedAfterConfirmation, actualOverview,
    owner: project(owner), ownerTimeline,
  }, null, 2) + '\n').toMatchSnapshot('day-review-cross-date.json');
});

test('复盘中的作息记录可以保存备注，侧栏仅显示作息详情', async ({ page, service }) => {
  const { data: api } = await goalTestSession(page, service, '2026-11-16', '04:00');
  const date = '2026-11-17';
  const meal = (await api('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'MEAL');
  const activityTagId = meal.activityTagId;
  await api('PUT', '/schedule/template', { baseSlots: [
    { startTime: '12:00', endTime: '13:00', activityTagId, fixedOccupied: true },
  ], weekdayOverrides: [] });
  await api('POST', `/days/${date}/schedule-activities`, { activityTagId,
    timeRange: { startAt: `${date}T12:00:00+08:00`, endAt: `${date}T13:00:00+08:00` } });
  await service.setClock('2026-11-17T04:00:00Z');
  await page.goto(`${service.url}/day/${date}/review`);
  await page.getByRole('button', { name: meal.name, exact: true }).click();
  const sidebar = page.locator('.day-sidebar .day-selected-item');
  const note = sidebar.getByRole('textbox', { name: '备注', exact: true });
  await note.fill('午饭后休息');
  const save = sidebar.getByRole('button', { name: '保存备注', exact: true });
  await save.click();
  await save.waitFor({ state: 'hidden' });
  const review: DayReviewVO = await api('GET', `/days/${date}/review`);
  expect(JSON.stringify({
    title: await sidebar.getByRole('heading').allTextContents(),
    taskDetails: await sidebar.getByText('关联任务', { exact: true }).count(),
    startTimer: await sidebar.getByRole('button', { name: '开始计时', exact: true }).count(),
    note: review.unplannedActivities[0].note?.text,
    plan: review.formalPlan ?? null,
  }, null, 2) + '\n').toMatchSnapshot('day-review-schedule-note.json');
});

const reviewDate = '2026-11-16';
const frozenDate = '2026-11-15';
const exampleNow = '2026-11-16T14:30:00Z';
const widths = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];
const visualTolerance = 7_000;

test('到期复习与已安排轮次都能定位原任务轮次，并按原日期返回入口', async ({ page, service }) => {
  const { data: api, mcp } = await goalTestSession(page, service, reviewDate, '04:00');
  const database = (await service.readWorkspace()).database.path;
  seedReviewBoards(database);
  seedConfirmableReviewActivity(database);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const tomorrow = '2026-11-17';
  const tag = (await api('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'REVIEW');
  await api('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '10:00', activityTagId: tag.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] });
  await api('POST', `/days/${tomorrow}/plan`, {
    items: [{ kind: 'REVIEW', review: { reviewSequenceId: '8', round: 1 }, activityTagId: tag.activityTagId, aiReason: null,
      timeRange: { start: { local: `${tomorrow}T09:00` }, end: { local: `${tomorrow}T09:30` } } }],
  }, mcp);
  const cases = [
    { date: reviewDate, view: '', title: 'MySQL 索引原理' },
    { date: reviewDate, view: '/review', title: 'MySQL 索引原理' },
    { date: tomorrow, view: '', title: 'JVM 内存模型' },
  ];
  const capture = () => page.evaluate(() => {
    const active = document.activeElement;
    return { path: location.pathname, anchor: location.hash,
      focus: active === document.body ? 'BODY' : active?.firstElementChild?.textContent ?? active?.textContent,
      scroll: window.scrollY > 0,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  const observations = [];
  for (const entry of cases) {
    const source = `/day/${entry.date}${entry.view}`;
    await page.goto(service.url + source);
    if (!entry.view) {
      const title = page.getByRole('button', { name: entry.title, exact: true });
      await title.waitFor();
      await page.evaluate(() => window.scrollTo(0, 96));
      await title.press('Enter');
    }
    const link = page.getByRole('link', { name: entry.title, exact: true });
    await link.scrollIntoViewIfNeeded();
    await link.focus();
    await page.keyboard.press('Enter');
    await page.locator('details[open] > summary').filter({ hasText: /^复习/ }).waitFor();
    await browserFrame(page);
    const task = await capture();
    const returnLink = page.getByRole('navigation', { name: '当前位置' }).getByRole('link').first();
    const breadcrumb = (await returnLink.innerText()).trim();
    await returnLink.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(url => !url.pathname.startsWith('/tasks/'));
    if (new URL(page.url()).pathname === source) await link.waitFor();
    await browserFrame(page);
    observations.push({ breadcrumb, task, returned: await capture() });
  }
  expect(JSON.stringify(observations, null, 2) + '\n').toMatchSnapshot('day-review-round-return.json');
});

test('复盘正式画板：当日待核对、过去版本、未来回跳与双侧栏滚动', async ({ page, service }, info) => {
  await service.setClock(exampleNow);
  await page.clock.setFixedTime(new Date(exampleNow));
  const { request } = await setupReview(page, service);
  seedReviewBoards((await service.readWorkspace()).database.path);
  const current = await data(await request(`days/${reviewDate}/review`)) as DayReviewVO;
  const frozen = await data(await request(`days/${frozenDate}/review`)) as DayReviewVO;
  const project = (review: DayReviewVO) => ({
    relation: review.day.relation,
    frozen: review.day.planLayerFrozen,
    version: review.formalPlan?.versionNo,
    items: review.items.map(({ item, actualMinusPlannedSeconds }) =>
      [item.title, item.execution.status, item.plannedMinutes, item.execution.actualSeconds, actualMinusPlannedSeconds]),
    checks: review.pendingChecks.map(check => [check.kind, check.ownerName, check.segment?.state]),
    timer: review.runningTimer ? [review.runningTimer.businessDate, review.runningTimer.startedAt] : null,
    summary: review.summary,
  });
  expect(JSON.stringify({ current: project(current), frozen: project(frozen) }, null, 2) + '\n')
    .toMatchSnapshot('day-review-plan-http.json');

  await page.getByRole('link', { name: '开始复盘', exact: true }).click();
  await page.waitForURL(`**/day/${reviewDate}/review`);
  await selectBoardItem(page);
  const pending = await page.locator('.review-checks h2').innerText();
  const running = await page.locator('.review-checks').getByText('的计时仍在运行', { exact: false }).innerText();
  const formal = [];
  const scroll = [];
  for (const viewport of widths) {
    await page.setViewportSize(viewport);
    await browserFrame(page, true);
    formal.push(await compareReview(page, info, 'today', viewport.width));
    scroll.push({ viewport, coords: await scrollCoordinates(page) });
  }
  await page.goto(service.url + `/day/${frozenDate}/review`);
  await selectBoardItem(page);
  const layer = await page.locator('.day-summary').getByText('计划已冻结').innerText();
  const version = await page.locator('.day-summary').getByText('正式计划 · 第 2 版').innerText();
  for (const viewport of widths) {
    await page.setViewportSize(viewport);
    await browserFrame(page, true);
    formal.push(await compareReview(page, info, 'past', viewport.width, '过去业务日'));
  }

  const followingDate = '2026-11-17';
  await page.goto(service.url + `/day/${followingDate}/review`);
  await page.waitForURL(`**/day/${followingDate}`);
  await page.getByRole('heading', { name: /17日/ }).waitFor();
  expect(JSON.stringify({ pending, running, layer, version, redirected: new URL(page.url()).pathname }, null, 2) + '\n')
    .toMatchSnapshot('day-review-browser.json');
  expect(JSON.stringify(scroll, null, 2) + '\n').toMatchSnapshot('day-review-scroll.json');
  expect(JSON.stringify(formal.map(({ state, width, overflow }) => ({ state, width, overflow })), null, 2) + '\n')
    .toMatchSnapshot('day-review-plan-overflow.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal.map(({ state, width, withinTolerance }) => ({ state, width, withinTolerance })), null, 2) + '\n')
      .toMatchSnapshot('day-review-plan-formal.json');
  }
});

test('没有正式计划时只显示真实的计划外投入', async ({ page, service }, info) => {
  await service.setClock(exampleNow);
  await page.clock.setFixedTime(new Date(exampleNow));
  const { request, post } = await setupReview(page, service);
  const tags = await data(await request('activity-tags'));
  const tag = tags.items.find((entry: { builtinCode: string }) => entry.builtinCode === 'STUDY').activityTagId;
  await data(await post(`days/${reviewDate}/unplanned-activities`, {
    name: '阅读 Spring 官方文档：事务管理', activityTagId: tag,
    timeRange: { start: { local: reviewDate + 'T10:00' }, end: { local: reviewDate + 'T11:20' } },
  }));
  await page.goto(service.url + `/day/${reviewDate}/review`);
  await page.getByRole('heading', { name: '计划外活动' }).waitFor();
  const stats = await page.locator('.review-overview dl > div').allTextContents();
  const activity = await page.locator('.day-activity .day-item-title').innerText();
  const samples = [];
  for (const viewport of widths) {
    await page.setViewportSize(viewport);
    await browserFrame(page, true);
    samples.push(await compareReview(page, info, 'no-plan', viewport.width, '没有正式计划'));
  }
  expect(JSON.stringify({ stats, activity, overflow: samples.map(({ width, overflow }) => ({ width, overflow })) }, null, 2) + '\n')
    .toMatchSnapshot('day-review-unplanned-browser.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(samples.map(({ width, withinTolerance }) => ({ width, withinTolerance })), null, 2) + '\n')
      .toMatchSnapshot('day-review-unplanned-formal.json');
  }
});

test('窄屏仅计划外复盘的长名称不挤出待核对、时间轴或详情，刷新后事实一致', async ({ page, service }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date(exampleNow));
  const { request, post } = await setupReview(page, service);
  const { activityTagId } = (await data(await request('activity-tags'))).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY');
  const name = '连续复盘条目' + 'LongReviewReference'.repeat(8);
  const carrier = await data(await post(`days/${reviewDate}/unplanned-activities`, { name, activityTagId }));
  await data(await post('unplanned-activities/' + carrier.unplannedActivityId + '/timer', { baseVersion: carrier.version }));
  await page.goto(service.url + `/day/${reviewDate}/review`);
  const reminder = page.getByRole('region', { name: '待核对提醒' });
  const timeline = page.getByRole('complementary', { name: '复盘时间轴' });
  const marker = timeline.getByRole('button', { name: '实际：' + name, exact: true });
  const sidebar = page.locator('.day-sidebar');
  async function observe() {
    await reminder.getByText(name, { exact: false }).waitFor();
    await marker.focus();
    await page.keyboard.press('Enter');
    await sidebar.getByRole('heading', { name, exact: true }).scrollIntoViewIfNeeded();
    await browserFrame(page);
    return {
      selection: await marker.getAttribute('aria-pressed'),
      pending: (await reminder.innerText()).includes('的计时仍在运行'),
      canStop: await reminder.getByRole('button', { name: '现在停止', exact: true }).isEnabled(),
      detail: await sidebar.getByText('计划外活动', { exact: true }).count(),
      totals: await page.locator('.review-overview dd').allTextContents(),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    };
  }
  const before = await observe();
  await page.reload();
  const after = await observe();
  const screenshot = info.outputPath('窄屏长名称待核对.png');
  await reminder.screenshot({ path: screenshot, animations: 'disabled' });
  await info.attach('窄屏长名称待核对', { path: screenshot, contentType: 'image/png' });
  expect(JSON.stringify({ before, after }, null, 2) + '\n').toMatchSnapshot('day-review-long-narrow.json');
});

test('过去复盘的补录、作废和恢复只重算执行事实', async ({ page, service }) => {
  await service.setClock(exampleNow);
  const { request, post } = await setupReview(page, service);
  seedReviewBoards((await service.readWorkspace()).database.path);
  await service.setClock('2026-11-17T05:00:00Z');
  const read = async () => {
    const day = await data(await request('days/' + reviewDate + '/review')) as DayReviewVO;
    return {
      relation: day.day.relation, frozen: day.day.planLayerFrozen, version: day.formalPlan?.versionNo,
      minutes: day.summary.plannedMinutes, actual: day.summary.plannedActualSeconds,
      total: day.summary.totalActualSeconds, running: day.summary.unfinishedSegmentCount,
      planItems: day.items.map(({ item }) => [item.planItemId, item.timeRange.startAt, item.timeRange.endAt]),
    };
  };
  const item = 'plan-items/25/execution-segments';
  const initial = await read();
  const timeRange = (start: string, end: string) => ({
    start: { local: reviewDate + 'T' + start }, end: { local: reviewDate + 'T' + end },
  });
  const added = await data(await post(item, { baseVersion: 0, timeRange: timeRange('15:20', '15:40') })) as ExecutionSegmentVO;
  const backfilled = await read();
  const path = 'execution-segments/' + added.segmentId;
  const voided = await data(await post(path + '/void', { baseVersion: added.version })) as ExecutionSegmentVO;
  const afterVoid = await read();
  await data(await post(path + '/restore', { baseVersion: voided.version }));
  const restored = await read();
  const rejected = await post(item, { baseVersion: 0, timeRange: timeRange('20:40', '21:10') });
  const conflict = await rejected.json();
  const afterReject = await read();
  const facts = ({ planItems: _, ...rest }: Awaited<ReturnType<typeof read>>) => rest;
  expect(JSON.stringify({
    initial: facts(initial), backfilled: facts(backfilled), voided: facts(afterVoid),
    restored: facts(restored), afterReject: facts(afterReject),
    samePlanItems: [backfilled, afterVoid, restored, afterReject]
      .map(day => JSON.stringify(day.planItems) === JSON.stringify(initial.planItems)),
    rejected: [rejected.status(), conflict.code, conflict.segmentConflicts?.map((entry: { state: string; ownerName: string }) =>
      [entry.state, entry.ownerName])],
  }, null, 2) + '\n').toMatchSnapshot('s3-review-backfill-http.json');
});

test('复盘修正运行计时并重试补录，跨页读回同一执行事实', async ({ page, service }, info) => {
  await service.setClock(exampleNow);
  await page.clock.setFixedTime(new Date(exampleNow));
  const { request } = await setupReview(page, service);
  seedReviewBoards((await service.readWorkspace()).database.path);
  const target = service.url + '/day/' + reviewDate;
  const name = '回看 Spring 事务笔记';
  const reviewRead = () => request('days/' + reviewDate + '/review').then(data) as Promise<DayReviewVO>;
  const open = async () => {
    await page.getByRole('button', { name: '记录计划外活动', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '记录计划外活动', exact: true });
    await dialog.getByLabel('活动名称', { exact: true }).fill(name);
    await dialog.getByLabel('活动标签', { exact: true }).selectOption({ label: '学习' });
    await dialog.getByLabel('开始时刻', { exact: true }).fill(reviewDate + 'T20:40');
    await dialog.getByLabel('结束时刻', { exact: true }).fill(reviewDate + 'T21:10');
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
    await dialog.getByRole('alert').getByText(/的计时从.*仍在运行/).waitFor();
    return dialog;
  };
  await page.goto(target);
  const planConflict = await (await open()).getByRole('alert').innerText();
  await page.goto(target + '/review');
  const reminder = page.getByRole('region', { name: '待核对提醒' });
  await reminder.waitFor();
  const reminderControls = await Promise.all(['修正结束时刻', '现在停止'].map(label =>
    reminder.getByRole('button', { name: label, exact: true }).count()));
  await selectBoardItem(page);
  const original = await open();
  const conflict = await original.getByRole('alert').innerText();
  const screenshots = await compareEditDialog(page, info, '记录计划外活动_与运行中计时重叠被拒绝');
  await original.getByRole('button', { name: '修正结束时刻', exact: true }).click();
  const correction = page.getByRole('dialog', { name: '修正结束时刻', exact: true });
  await correction.getByLabel('结束时刻', { exact: true }).fill(reviewDate + 'T18:50');
  await correction.getByRole('button', { name: '保存', exact: true }).click();
  await correction.getByRole('alert').getByText(/结束时刻/).waitFor();
  screenshots.push(...await compareEditDialog(page, info, '修正结束时刻'));
  await correction.getByLabel('结束时刻', { exact: true }).fill(reviewDate + 'T20:35');
  await correction.getByRole('button', { name: '保存', exact: true }).click();
  await correction.waitFor({ state: 'hidden' });
  await original.getByLabel('活动名称', { exact: true }).waitFor();
  const preserved = await Promise.all(['活动名称', '开始时刻', '结束时刻'].map(label =>
    original.getByLabel(label, { exact: true }).inputValue()));
  const beforeRetry = await reviewRead();
  await original.getByRole('button', { name: '保存', exact: true }).click();
  await original.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name, exact: true }).click();
  const detail = page.locator('.day-sidebar');
  const reviewDetail = await detail.getByRole('region', { name: '执行概况' }).innerText();

  await selectBoardItem(page);
  await detail.getByRole('button', { name: '补录时段', exact: true }).click();
  const backfill = page.getByRole('dialog', { name: '补录时段', exact: true });
  await backfill.getByLabel('开始时刻', { exact: true }).fill(reviewDate + 'T15:20');
  await backfill.getByLabel('结束时刻', { exact: true }).fill(reviewDate + 'T15:30');
  await backfill.getByRole('button', { name: '保存', exact: true }).click();
  await backfill.waitFor({ state: 'hidden' });
  const afterBackfill = await reviewRead();
  await page.getByRole('link', { name: '返回日计划', exact: true }).click();
  await page.waitForURL(target);
  await page.getByRole('button', { name, exact: true }).click();
  await openDayExecution(page);
  const planDetail = await detail.getByRole('region', { name: '执行概况' }).innerText();
  const planActivity = await data(await request('days/' + reviewDate)).then(day =>
    day.unplannedActivities.find((entry: { name: string }) => entry.name === name));
  expect(JSON.stringify({
    reminderControls, conflict: [planConflict, conflict], preserved,
    beforeRetry: [beforeRetry.runningTimer ?? null, beforeRetry.unplannedActivities.some(entry => entry.name === name)],
    afterBackfill: [afterBackfill.formalPlan?.versionNo, afterBackfill.summary],
    details: [reviewDetail, planDetail, planActivity.actualSeconds],
    overflow: screenshots.map(({ viewport, variant, overflow }) => ({ viewport, variant, overflow })),
  }, null, 2) + '\n').toMatchSnapshot('s3-review-backfill-browser.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(screenshots.map(({ viewport, variant, withinTolerance }) =>
      ({ viewport, variant, withinTolerance })), null, 2) + '\n').toMatchSnapshot('s3-review-backfill-formal.json');
  }
});

test('复盘只确认一次，更新执行事实后保留首次时间', async ({ page, service }) => {
  await service.setClock(exampleNow);
  const { web, mcp, request, post } = await setupReview(page, service);
  const database = (await service.readWorkspace()).database.path;
  seedReviewBoards(database);
  const path = 'days/' + reviewDate + '/review';
  const confirm = async (date: string, headers: Record<string, string> = web, key = randomUUID()) => {
    const response = await page.request.post(service.url + '/api/days/' + date + '/review/confirmation',
      { headers: { ...headers, 'Idempotency-Key': key } });
    const body = await response.json();
    return [response.status(), response.ok() ? body.data : body.code, body.dayReviewConfirmedAt ?? null];
  };
  const read = () => request(path).then(data) as Promise<DayReviewVO>;
  const initial = await read();
  const key = randomUUID();
  const fromMcp = await confirm(reviewDate, mcp);
  const invalidBearer = await confirm(reviewDate, { Authorization: 'Bearer invalid' });
  const withoutCsrf = await confirm(reviewDate, { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' });
  const confirmed = await confirm(reviewDate, web, key);
  const afterConfirmation = await read();
  const repeat = await confirm(reviewDate);
  await service.setClock('2026-11-16T14:40:00Z');
  await data(await post('plan-items/25/execution-segments', { baseVersion: 0, timeRange: {
    start: { local: reviewDate + 'T15:20' }, end: { local: reviewDate + 'T15:40' },
  } }));
  const updated = await read();
  const mcpReview = await request(path, mcp).then(data) as DayReviewVO;
  const replay = await confirm(reviewDate, web, key);
  const future = await confirm('2026-11-17');
  const older = await confirm('2026-08-16');
  const facts = (value: DayReviewVO) => [value.summary, value.pendingChecks, value.runningTimer, value.items, value.unplannedActivities];
  expect(JSON.stringify({
    j29Window: {
      confirmed, readBack: afterConfirmation.confirmation, planVersion: afterConfirmation.formalPlan?.versionNo,
      operation: recordedReviewConfirmation(database, reviewDate),
    },
    unchangedExecution: JSON.stringify(facts(initial)) === JSON.stringify(facts(afterConfirmation)),
    pendingBeforeAndAfter: [initial.pendingChecks.length, afterConfirmation.pendingChecks.length],
    fromMcp, invalidBearer, withoutCsrf, repeat, replay, future, older,
    refreshed: { confirmation: updated.confirmation, actual: updated.summary.plannedActualSeconds },
    mcpRead: mcpReview.confirmation,
  }, null, 2) + '\n').toMatchSnapshot('s3-review-confirmation-http.json');
});

test('确认复盘的弹层、更新提示与复习达标跨页同步', async ({ page, service }, info) => {
  await page.clock.setFixedTime(new Date(exampleNow));
  const { request } = await setupReview(page, service);
  const database = (await service.readWorkspace()).database.path;
  seedReviewBoards(database);
  seedConfirmableReviewActivity(database);
  const target = service.url + '/day/' + reviewDate;
  await page.goto(target + '/review');
  await selectBoardItem(page);
  const trigger = page.getByRole('button', { name: '确认今日复盘', exact: true });
  const modal = page.getByRole('dialog', { name: '确认今日复盘？', exact: true });
  await trigger.click();
  await modal.waitFor();
  const preview = await modal.locator('.review-confirmation-body').innerText();
  const samples = await compareConfirmation(page, info, '确认复盘弹窗');
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  await browserFrame(page);
  const focusReturned = await trigger.evaluate(button => button === document.activeElement);
  await trigger.click();
  const submit = modal.getByRole('button', { name: '确认复盘', exact: true });
  let requestCount = 0;
  let receiptSent = false;
  const started = Promise.withResolvers<void>();
  const releaseWrite = Promise.withResolvers<void>();
  const reading = Promise.withResolvers<void>();
  const releaseRead = Promise.withResolvers<void>();
  await page.route('**/api/days/' + reviewDate + '/review', async route => {
    if (receiptSent) {
      reading.resolve();
      await releaseRead.promise;
    }
    await route.continue();
  });
  await page.route('**/api/days/' + reviewDate + '/review/confirmation', async route => {
    requestCount += 1;
    started.resolve();
    await releaseWrite.promise;
    const response = await route.fetch();
    receiptSent = true;
    await route.fulfill({ response });
  });
  await submit.click();
  await started.promise;
  const pending = modal.getByRole('button', { name: '提交中…', exact: true });
  const disabledWhilePending = await pending.isDisabled();
  await browserFrame(page);
  const keepsPendingFocus = await pending.evaluate(button => button === document.activeElement);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  const staysOpenWhilePending = await pending.isVisible();
  releaseWrite.resolve();
  const badge = page.getByText('复盘 · 已确认', { exact: true });
  await reading.promise;
  const beforeReadBack = { confirmed: await badge.isVisible(), pending: await pending.isVisible() };
  releaseRead.resolve();
  await modal.waitFor({ state: 'hidden' });
  await badge.waitFor();
  const current = page.locator('.review-confirmation-times');
  const confirmed = await current.innerText();
  const confirmationAnnouncements = await page.getByRole('status').filter({ hasText: '首次确认于' }).allTextContents();
  const afterConfirm = await page.getByRole('region', { name: '待核对提醒' }).locator('h2').innerText();
  samples.push(...await compareConfirmation(page, info, '复盘已确认'));

  await service.setClock('2026-11-16T14:40:00Z');
  await page.clock.setFixedTime(new Date('2026-11-16T14:45:00Z'));
  await page.getByRole('region', { name: '待核对提醒' }).getByRole('button', { name: '修正结束时刻', exact: true }).click();
  const correction = page.getByRole('dialog', { name: '修正结束时刻', exact: true });
  await correction.getByLabel('结束时刻', { exact: true }).fill(reviewDate + 'T20:35');
  await correction.getByRole('button', { name: '保存', exact: true }).click();
  await page.getByText('复盘确认后有更新', { exact: true }).waitFor();
  const updated = await current.innerText();
  const afterUpdate = await page.locator('.review-overview dd').allTextContents();
  samples.push(...await compareConfirmation(page, info, '确认后有更新'));

  const activityName = '回看 JVM 内存模型笔记';
  const chooseCarrier = () => page.getByRole('button', { name: activityName, exact: true }).click();
  const details = page.locator('.day-sidebar');
  const taskRound = async () => {
    const round = (await request('tasks/8').then(data)).review.sequences[0].rounds[0];
    return [round.passBusinessDate, round.passConfirmedAt];
  };
  const planRound = async () => (await request('days/' + reviewDate).then(data)).unplannedActivities
    .find((entry: { name: string }) => entry.name === activityName).review.passedAt ?? null;
  await chooseCarrier();
  await details.getByRole('button', { name: '确认复习达标', exact: true }).click();
  await page.getByRole('dialog', { name: '确认复习达标', exact: true })
    .getByRole('button', { name: '确认达标', exact: true }).click();
  const undo = details.getByRole('button', { name: '撤销达标', exact: true });
  await undo.waitFor();
  const passed = { task: await taskRound(), passTime: await planRound(), status: await details.locator('.day-review-passed').innerText() };
  samples.push(...await compareConfirmation(page, info, '计划外活动_复习已达标'));
  await undo.click();
  await page.getByRole('dialog', { name: '撤销复习达标', exact: true })
    .getByRole('button', { name: '确认撤销', exact: true }).click();
  await details.getByRole('button', { name: '确认复习达标', exact: true }).waitFor();
  const undone = { task: await taskRound(), passTime: await planRound() };
  await page.getByRole('link', { name: '返回日计划', exact: true }).click();
  await page.waitForURL(target);
  await chooseCarrier();
  await openDayExecution(page);
  const dayPlanCanPass = await details.getByRole('button', { name: '确认复习达标', exact: true }).isVisible();

  expect(JSON.stringify({
    preview, focusReturned, requestCount, disabledWhilePending, keepsPendingFocus, staysOpenWhilePending, beforeReadBack,
    confirmed, confirmationAnnouncements, afterConfirm, updated, afterUpdate,
    passed, undone, dayPlanCanPass, overflow: samples.map(({ variant, width, overflow }) => ({ variant, width, overflow })),
  }, null, 2) + '\n').toMatchSnapshot('s3-review-confirmation-browser.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(samples.map(({ variant, width, withinTolerance }) => ({ variant, width, withinTolerance })),
      null, 2) + '\n').toMatchSnapshot('s3-review-confirmation-formal.json');
  }
});

async function compareConfirmation(page: Page, info: TestInfo, variant: string) {
  const results = [];
  for (const viewport of widths) {
    await page.setViewportSize(viewport);
    await browserFrame(page, true);
    const screen = await page.screenshot({ animations: 'disabled' });
    const path = viewport.width === 1440
      ? './fixtures/design/day-review/变体_' + variant + '.png'
      : './fixtures/design/narrow-formal/day-review_变体_' + variant + '.png';
    const reference = await readFile(new URL(path, import.meta.url));
    const { width, height } = viewport;
    const region = variant === '确认复盘弹窗'
      ? { left: (width - 520) / 2, right: (width + 520) / 2, top: (height - 426) / 2, bottom: (height + 426) / 2 }
      : variant === '计划外活动_复习已达标'
        ? { left: width - 462, right: width - 32, top: 176, bottom: 685 }
        : { left: 24, right: width - 24, top: 89, bottom: 130 };
    const measurement = await componentEvidence(info, variant + '-' + width, screen, reference, region, region);
    results.push({ variant, width, withinTolerance: measurement.differingPixels <= visualTolerance,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) });
  }
  return results;
}

async function compareEditDialog(page: Page, info: TestInfo, variant: string) {
  const results = [];
  for (const viewport of widths) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const screen = await page.screenshot({ animations: 'disabled' });
    const path = viewport.width === 1440
      ? './fixtures/design/day-review/变体_' + variant + '.png'
      : './fixtures/design/narrow-formal/day-review_变体_' + variant + '.png';
    const reference = await readFile(new URL(path, import.meta.url));
    const height = variant === '修正结束时刻' ? 302 : 614;
    const region = { left: (viewport.width - 520) / 2, right: (viewport.width + 520) / 2,
      top: (viewport.height - height) / 2, bottom: (viewport.height + height) / 2 };
    const measurement = await componentEvidence(info, variant + '-' + viewport.width, screen, reference, region, region);
    results.push({ viewport, variant, withinTolerance: measurement.differingPixels <= visualTolerance,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) });
  }
  return results;
}

async function selectBoardItem(page: Page) {
  await page.locator('.review-plan-row').getByRole('button', { name: '刷 MySQL 面试题', exact: true }).click();
  await page.locator('.day-sidebar').getByRole('heading', { name: '刷 MySQL 面试题', exact: true }).waitFor();
}

async function compareReview(page: Page, info: TestInfo, state: string, width: number, variant?: string) {
  const screen = await page.screenshot({ animations: 'disabled' });
  const path = width === 1440
    ? `./fixtures/design/day-review/变体_${variant}.png`
    : `./fixtures/design/narrow-formal/day-review_变体_${variant}.png`;
  const result = variant
    ? await variantEvidence(info, `day-review-${state}-${width}`, screen, await readFile(new URL(path, import.meta.url)), { top: 56 })
    : await designEvidence(info, 'day-review', width, screen, 56);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  return { state, width, overflow, withinTolerance: result.differingPixels <= visualTolerance };
}

async function browserFrame(page: Page, top = false) {
  await page.evaluate(async reset => {
    if (reset) window.scrollTo(0, 0);
    await document.fonts.ready;
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  }, top);
}

async function scrollCoordinates(page: Page) {
  await page.mouse.move(20, 120);
  const start = await coordinates();
  const violations = new Set<string>();
  const end = await sweep(100);
  const returned = await sweep(-100);
  return { start, end, returned, violations: [...violations] };

  async function sweep(step: number) {
    let frame = await coordinates();
    for (let count = 0; count < 12; count++) {
      if (step > 0 ? frame.y >= frame.limit : frame.y === 0) break;
      const previous = frame;
      await page.mouse.wheel(0, step);
      await page.evaluate(async () => {
        let lastY = window.scrollY;
        let stable = 0;
        for (let paint = 0; paint < 60 && stable < 6; paint++) {
          await new Promise<void>(done => requestAnimationFrame(() => done()));
          const y = window.scrollY;
          stable = y === lastY ? stable + 1 : 0;
          lastY = y;
        }
      });
      frame = await coordinates();
      for (const track of ['timeline', 'detail'] as const) {
        const [top, bottom, left, right] = frame[track];
        const height = bottom - top;
        const overlap = track === 'timeline' ? right > frame.main[2] : left < frame.main[3];
        if (left !== start[track][2] || right !== start[track][3] || overlap) violations.add(track + ' 水平位置');
        if (top < frame.main[0] - 1 || bottom > frame.regionBottom + 1) violations.add(track + ' 工作区边界');
        if (height <= frame.viewport - 32
          && Math.abs(top - Math.min(Math.max(16, frame.main[0]), frame.regionBottom - height)) > 1) {
          violations.add(track + ' 短栏吸顶');
        }
        if (height > frame.viewport - 32 && step > 0
          && bottom < Math.min(frame.viewport - 16, frame.regionBottom) - 1) {
          violations.add(track + ' 长栏吸底');
        }
        if (Math.abs(top - previous[track][0]) > Math.abs(frame.y - previous.y) + 1) violations.add(track + ' 连续性');
      }
    }
    return frame;
  }

  async function coordinates() {
    return page.evaluate(() => {
      function box(selector: string) {
        const rect = document.querySelector(selector)!.getBoundingClientRect();
        return [rect.top, rect.bottom, rect.left, rect.right].map(Math.round);
      }
      const regionBottom = Math.round(document.querySelector('.day-grid')!.getBoundingClientRect().bottom);
      return { y: window.scrollY, limit: document.documentElement.scrollHeight - innerHeight, viewport: innerHeight,
        timeline: box('.review-timeline'), main: box('.day-main'), detail: box('.day-sidebar'), regionBottom };
    });
  }
}

test('复盘确认丢失回执时，另一端的确认保留为冲突并用原键重试', async ({ page, service }) => {
  const { post } = await setupReview(page, service);
  const database = (await service.readWorkspace()).database.path;
  seedReviewBoards(database);
  const review = 'days/' + reviewDate + '/review';
  const confirmation = review + '/confirmation';
  await page.goto(service.url + '/day/' + reviewDate + '/review');
  await page.getByRole('button', { name: '确认今日复盘', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '确认今日复盘？', exact: true });
  const keys: string[] = [];
  let otherStatus: number | undefined;
  await page.route('**/api/' + confirmation, async route => {
    keys.push(route.request().headers()['idempotency-key']);
    if (keys.length > 1) return route.continue();
    otherStatus = (await post(confirmation, undefined)).status();
    await route.abort('connectionreset');
  });

  const submit = dialog.getByRole('button', { name: '确认复盘', exact: true });
  await submit.click();
  const alert = dialog.getByRole('alert');
  await alert.getByText('结果待核实。请先读取最新数据。', { exact: true }).waitFor();
  const duringRecovery = {
    otherStatus,
    recorded: await page.getByText('复盘 · 已确认', { exact: true }).isVisible(),
    requests: keys.length,
    dialog: await dialog.isVisible(),
  };
  await dialog.getByRole('button', { name: '按原请求重试', exact: true }).click();
  await alert.getByText('该业务日期的复盘已确认', { exact: true }).waitFor();
  const conflict = await alert.innerText();
  await alert.getByRole('button', { name: '读取最新反馈', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  expect(JSON.stringify({
    duringRecovery,
    retry: { requests: keys.length, sameKey: keys[0] === keys[1], conflict },
    confirmed: await page.getByText('复盘 · 已确认', { exact: true }).isVisible(),
  }, null, 2) + '\n').toMatchSnapshot('day-review-confirmation-other-client.json');
});
