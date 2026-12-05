import { expect } from '@playwright/test';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { StatsVO } from '../src/features/stats/types/stats';
import { readData, seedStatsAnalysisBoard, seedStatsBoard, seedStatsFacts, setupStats } from './stats-fixture';
import type { DayPlanVO } from '../src/features/dayplan/types/dayplan';
import type { TaskDetail } from '../src/features/task/types/task';
import { goalTestSession, withGoalMcp } from './goal-detail-fixture';
import { prepareWorkspace, test } from './isolated-server';

test.use({ initialClock: '2026-11-15T00:00:00Z' });

test('统计按任务当前目标和阶段归属筛选，区分无记录与零投入', async ({ page, service }) => {
  const api = async <T,>(method: string, path: string, payload?: object) => readData<T>(await page.request.fetch(
    service.url + '/api' + path, { method, headers: { 'X-Planloom-Request': '1' }, data: payload },
  ));
  const { currentBusinessDate } = await api<StatsVO>('GET', '/stats');
  const date = new Date(Date.parse(currentBusinessDate) - 86_400_000).toISOString().slice(0, 10);
  const createGoal = async (payload: object) =>
    (await api<{ goal: { phases: { name: string; phaseId: string }[] } }>('POST', '/goals', payload)).goal;
  const first = (await createGoal({
    name: '原目标', phases: [{ clientRef: 'first', name: '原阶段' }],
  }));
  const current = (await createGoal({
    name: '当前目标', phases: [{ clientRef: 'current', name: '当前阶段' }, { clientRef: 'zero', name: '零时长阶段' }],
  }));
  const firstPhaseId = first.phases[0].phaseId;
  const currentPhaseId = current.phases.find(phase => phase.name === '当前阶段')!.phaseId;
  const zeroPhaseId = current.phases.find(phase => phase.name === '零时长阶段')!.phaseId;
  const { taskId } = await api<{ taskId: string }>('POST', '/tasks', { name: '写接口说明', phaseId: firstPhaseId });
  const zeroTask = await api<{ taskId: string }>('POST', '/tasks', { name: '即时停止', phaseId: zeroPhaseId });
  const { items: tags } = await api<{ items: { builtinCode: string; activityTagId: string }[] }>('GET', '/activity-tags');
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  const activities = `/days/${date}/unplanned-activities`;
  await api('POST', activities, {
    name: '整理接口字段', taskId, activityTagId,
    timeRange: { start: { local: date + 'T10:00' }, end: { local: date + 'T10:30' } },
  });
  await api('POST', activities, {
    name: '临时阅读', activityTagId,
    timeRange: { start: { local: date + 'T11:00' }, end: { local: date + 'T11:15' } },
  });
  await api('PATCH', `/tasks/${taskId}`, { phaseId: currentPhaseId });
  const zero = await api<{ unplannedActivityId: string }>('POST', activities, {
    name: '即时停表', taskId: zeroTask.taskId, activityTagId,
    timeRange: { start: { local: date + 'T12:00' }, end: { local: date + 'T12:01' } },
  });
  const db = new DatabaseSync(resolve(service.workspace, 'planloom.db'));
  try {
    const shortened = db.prepare('UPDATE execution_segment SET ended_at = started_at + 500 WHERE unplanned_activity_id = ?')
      .run(zero.unplannedActivityId);
    expect(shortened.changes).toBe(1);
  } finally {
    db.close();
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${service.url}/stats?period=DAY&anchor=${date}`);
  const scope = page.getByRole('button', { name: '统计范围', exact: true });
  const total = page.locator('.stats-kpis > div').filter({ hasText: '总实际投入' }).locator('dd');
  const breakdown = page.getByRole('region', { name: '分类投入' });
  await expect(scope).toHaveText('全部目标');
  await expect(total).toHaveText('45 分钟');
  await expect(breakdown.getByText('当前目标', { exact: true })).toBeVisible();
  await expect(breakdown.getByText('原目标', { exact: true })).toHaveCount(0);
  await scope.click();
  await page.getByRole('button', { name: '当前目标', exact: true }).click();
  await expect(scope).toHaveText('当前目标');
  await expect(total).toHaveText('30 分钟');
  await expect(scope).toBeFocused();

  const goalDimension = page.getByRole('radio', { name: '按目标' });
  const phaseDimension = page.getByRole('radio', { name: '按阶段' });
  await goalDimension.focus();
  await page.keyboard.down('ArrowRight');
  try {
    await expect(phaseDimension).toBeFocused();
    await expect(phaseDimension).toBeChecked();
  } finally {
    await page.keyboard.up('ArrowRight');
  }
  await expect(scope).toHaveText('全部阶段');
  await expect(total).toHaveText('45 分钟');
  await expect(breakdown.getByText('当前阶段', { exact: true })).toBeVisible();
  await expect(breakdown.getByText('原阶段', { exact: true })).toHaveCount(0);
  await scope.click();
  await page.getByRole('button', { name: '当前目标', exact: true }).click();
  await page.getByRole('button', { name: '当前阶段', exact: true }).click();
  await expect(scope).toHaveText('当前阶段');
  await expect(total).toHaveText('30 分钟');
  await scope.click();
  await page.getByRole('button', { name: '原目标', exact: true }).click();
  await page.getByRole('button', { name: '原阶段', exact: true }).click();
  await expect(scope).toHaveText('原阶段');
  await expect(page.getByText('所选范围本期没有正式计划或执行记录。')).toBeVisible();

  await scope.click();
  await page.getByRole('button', { name: '当前目标', exact: true }).click();
  await page.getByRole('button', { name: '零时长阶段', exact: true }).click();
  await expect(scope).toHaveText('零时长阶段');
  await expect(total).toHaveText('0 分钟');
  await page.reload();
  await expect(scope).toHaveText('零时长阶段');
  await expect(total).toHaveText('0 分钟');

  await page.getByRole('button', { name: '统计口径' }).click();
  const method = page.getByRole('dialog', { name: '统计口径' });
  await expect(method.getByText('按任务当前所属的阶段统计。', { exact: false })).toBeVisible();
  await expect(method.getByText('取各业务日已发布计划的预计时长，仅与计划内投入比较。')).toBeVisible();
  await expect(method.getByText(/共享投入|发生时的目标归属|确认时的归属/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('统计参数默认值、未来日期和非法筛选的 HTTP 契约', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z');
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00');
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  async function stats(query = '', headers: Record<string, string> = { 'Sec-Fetch-Site': 'same-origin' }) {
    const response = await page.request.get(service.url + '/api/stats' + query, { headers });
    const body = await response.json();
    if (!response.ok()) return [response.status(), body.code];
    const result = body.data;
    return [response.status(), result.period, result.dimension, result.range, result.filter,
      result.measures.plannedMinutes, result.measures.plannedDeltaSeconds, result.measures.recordedSegmentCount];
  }
  const failures = [];
  for (const input of ['?period=YEAR', '?period=', '?anchor=2026-13-01', '?anchor=2026-11-20',
    '?filter=ABC', '?filter=UNASSIGNED&dimension=ACTIVITY_TAG', '?filter=100', '?dimension=TASK']) {
    failures.push([input, await stats(input)]);
  }
  expect(JSON.stringify({
    defaults: await stats(),
    mcp: await stats('', mcp),
    explicit: await stats('?period=MONTH&anchor=2026-11-19&dimension=GOAL&filter=ALL'),
    failures,
  }, null, 2) + '\n').toMatchSnapshot('stats-core-parameters.json');
});

test('统计去重、历史归属、最后正式版本与修正后重新计算', async ({ page, service }) => {
  const { read, write, mcp } = await setupStats(page, service);
  seedStatsFacts((await service.readWorkspace()).database.path);
  const before = await readData<StatsVO>(await read('stats'));
  const byMcp = await readData<StatsVO>(await read('stats', mcp));
  const shared = await readData<StatsVO>(await read('stats?filter=20'));
  const emptyFilter = await readData<StatsVO>(await read('stats?filter=40'));
  const unassigned = await readData<StatsVO>(await read('stats?filter=UNASSIGNED'));
  const tags = await readData<{ items: { builtinCode: string; activityTagId: string }[] }>(await read('activity-tags'));
  const study = tags.items.find(tag => tag.builtinCode === 'STUDY')!.activityTagId;
  const byTag = await readData<StatsVO>(await read(`stats?filter=${study}&dimension=ACTIVITY_TAG`));
  const wrongType = await read('stats?filter=' + study);
  const past = await readData<StatsVO>(await read('stats?period=DAY&anchor=2026-11-15'));
  await readData(await write('PATCH', 'execution-segments/102', {
    baseVersion: 0, timeRange: { start: { local: '2026-11-16T10:00' }, end: { local: '2026-11-16T10:45' } },
  }));
  const corrected = await readData<StatsVO>(await read('stats'));
  await readData(await write('POST', 'execution-segments/101/void', { baseVersion: 0 }));
  const voided = await readData<StatsVO>(await read('stats'));
  const measure = (data: StatsVO) => [
    data.measures.plannedMinutes, data.measures.plannedActualSeconds, data.measures.unplannedActualSeconds,
    data.measures.totalActualSeconds, data.measures.plannedDeltaSeconds, data.measures.recordedSegmentCount,
  ];
  expect(JSON.stringify({
    before: measure(before), mcpSame: JSON.stringify(before) === JSON.stringify(byMcp),
    todayAndFuture: before.buckets.slice(15, 17).map(bucket =>
      [bucket.businessDate, bucket.beyondAsOf, bucket.actualSeconds, bucket.plannedMinutes]),
    categories: before.breakdown.items.map(item =>
      [item.category.ref?.name ?? '未归属', item.actualSeconds, item.shareBasisPoints]),
    overlap: before.breakdown.overlapSeconds, shared: [shared.filter.ref?.name, measure(shared)],
    emptyFilter: measure(emptyFilter), unassigned: measure(unassigned),
    category: [byTag.filter.ref?.name, measure(byTag)], wrongType: [wrongType.status(), (await wrongType.json()).code],
    noFormalPlan: [measure(past), past.buckets.map(bucket => [bucket.actualSeconds, bucket.plannedMinutes])],
    running: [before.runningSegment, shared.runningSegment], corrected: measure(corrected), voided: measure(voided),
  }, null, 2) + '\n').toMatchSnapshot('stats-core-facts.json');
});

test('共享的 120 分钟计一次，正式完成、历史归属和零值各自可读', async ({ page, service }) => {
  const date = '2026-11-16';
  const previous = '2026-11-15';
  const session = await goalTestSession(page, service, previous, '04:00');
  const { createGoal, createTask, data } = session;
  const goals = await Promise.all(['发布版本', '内部培训', '新版文档'].map(async name =>
    ({ goalId: (await createGoal({ name })).goal.goal.goalId as string })));
  const tags = (await data('GET', '/activity-tags')).items as { builtinCode: string; activityTagId: string }[];
  const study = tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId;
  const practice = tags.find(tag => tag.builtinCode === 'PRACTICE')!.activityTagId;
  const taskId = await createTask({ name: '编写部署手册', activityTagId: study, attributions: goals.slice(0, 2) });
  const taskPath = '/tasks/' + taskId;
  const time = (start: string, end: string) => ({
    start: { local: date + 'T' + start }, end: { local: date + 'T' + end },
  });
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId: study, fixedOccupied: false }],
    weekdayOverrides: [],
  });
  await data('PATCH', '/schedule/settings', { baseVersion: (await data('GET', '/schedule')).settings.version, focusMinutes: 90 });
  await withGoalMcp(service.home, call => call('create_day_plan', { businessDate: date, items: [{
    kind: 'TASK', taskId, activityTagId: study, aiReason: '编写部署手册', timeRange: time('08:30', '09:55'),
  }] }));

  const day = '/days/' + date;
  await service.setClock('2026-11-16T03:00:00Z');
  const plan: DayPlanVO = await data('GET', day);
  const item = plan.items.find(entry => entry.task?.taskId === taskId)!;
  const itemPath = '/plan-items/' + item.planItemId;
  const browserDay = (anchor: string) => page.goto(service.url + '/stats?period=DAY&anchor=' + anchor);
  const kpis = () => page.locator('.stats-kpis > div').allTextContents();
  await page.setViewportSize({ width: 390, height: 844 });
  await browserDay(date);
  await page.getByText('筛选范围内尚无执行记录。').waitFor();
  const plannedOnly = await kpis();

  const query = (filter = 'ALL', dimension = 'GOAL', anchor = date) =>
    data('GET', '/stats?' + new URLSearchParams({ period: 'DAY', anchor, dimension, filter })) as Promise<StatsVO>;
  const measure = ({ measures: m }: StatsVO) => ({
    actual: m.totalActualSeconds, plannedActual: m.plannedActualSeconds, unplannedActual: m.unplannedActualSeconds,
    expected: m.plannedMinutes, delta: m.plannedDeltaSeconds, segments: m.recordedSegmentCount,
    confirmed: m.confirmedTaskCount,
  });
  const plannedFacts = measure(await query());
  const missing = await query('ALL', 'GOAL', previous);
  await data('POST', itemPath + '/execution-segments', {
    baseVersion: item.execution.version, timeRange: time('08:30', '10:30'),
  });
  const updated: DayPlanVO = await data('GET', day);
  await data('POST', itemPath + '/execution/status', {
    baseVersion: updated.items.find(entry => entry.planItemId === item.planItemId)!.execution.version,
    status: 'COMPLETED',
  });
  const view = () => data('GET', taskPath) as Promise<TaskDetail>;
  const readings = async () => Promise.all([query(), ...goals.map(({ goalId }) => query(goalId))]).then(views => views.map(measure));
  const beforeConfirmation = await readings();
  const originalTask = await view();
  const action = async (name: string, baseVersion: number) => {
    const path = taskPath + '/' + name;
    const { previewBasis } = await data('POST', path + '/preview', { baseVersion });
    await data('POST', path, { baseVersion, previewBasis });
  };
  await action('complete', originalTask.task.version);

  await service.setClock('2026-11-16T03:01:00Z');
  const after = await withGoalMcp(service.home, async call => {
    const beforeChange = await call('get_task_detail', { taskId }) as TaskDetail;
    await call('update_task_attributions', { taskId, baseVersion: beforeChange.task.version, attributions: goals.slice(2) });
    await data('POST', day + '/unplanned-activities', {
      name: '临时演练', activityTagId: practice, timeRange: time('10:30', '11:00'),
    });
    return measure(await call('get_stats', { period: 'DAY', anchor: date }) as StatsVO);
  });
  const afterChange = await readings();
  const global = await query();
  const byCategory = await query(practice, 'ACTIVITY_TAG');
  const completedInStudy = (await query(study, 'ACTIVITY_TAG')).measures.confirmedTaskCount;
  const completedTask = await view();

  await browserDay(date);
  await page.getByText('2 小时 30 分', { exact: true }).first().waitFor();
  const withTime = await kpis();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await action('undo-completion', completedTask.task.version);
  const afterUndo = (await readings()).map(view => view.confirmed);

  const zeroDate = '2026-11-17';
  await service.setClock('2026-11-17T03:00:00Z');
  const zeroActivity = await data('POST', '/days/' + zeroDate + '/unplanned-activities', {
    name: '即时停表', activityTagId: practice,
  });
  const timer = await data('POST', '/unplanned-activities/' + zeroActivity.unplannedActivityId + '/timer', {
    baseVersion: zeroActivity.version,
  });
  await service.setClock('2026-11-17T03:00:00.500Z');
  await data('POST', '/execution-segments/' + timer.segmentId + '/stop', { baseVersion: timer.version });
  const zero = await query('ALL', 'GOAL', zeroDate);
  await browserDay(zeroDate);
  await page.getByText('0 分钟', { exact: true }).first().waitFor();
  const recordedZero = await kpis();
  const taskFacts = (await data('GET', '/tasks?goalIds=' + goals[2].goalId)).items as { ownActualSeconds: number }[];

  const presence = (stats: StatsVO) => [measure(stats), stats.buckets.map(bucket => bucket.actualSeconds),
    stats.trend.points.at(-1)?.actualSeconds];
  expect(JSON.stringify({
    plannedOnly, plannedFacts, missing: presence(missing),
    beforeConfirmation, afterChange, mcp: after,
    byGoal: global.breakdown.items.map(item => [item.category.ref?.name, item.actualSeconds, item.shareBasisPoints])
      .sort(([left], [right]) => String(left).localeCompare(String(right), 'zh-CN')),
    overlap: global.breakdown.overlapSeconds,
    byCategory: [measure(byCategory), byCategory.trend.points.at(-1)?.actualSeconds], completedInStudy,
    taskAccumulatedSeconds: taskFacts[0].ownActualSeconds, taskStatus: completedTask.task.status,
    withTime, overflow, afterUndo, zero: presence(zero), recordedZero,
  }, null, 2) + '\n').toMatchSnapshot('stats-shared-confirmed.json');
});

test('没有执行记录时，撤销唯一完成确认后仍能读到零项', async ({ page, service }) => {
  const date = '2026-11-16';
  await service.setClock('2026-11-16T03:00:00Z');
  const { createTask } = await goalTestSession(page, service, date, '04:00');
  const taskId = await createTask({ name: '确认无需计时的任务' });
  const taskUrl = service.url + '/tasks/' + taskId;
  const statsUrl = service.url + '/stats?period=DAY&anchor=' + date;
  await page.setViewportSize({ width: 390, height: 844 });

  const complete = page.getByRole('button', { name: '确认任务完成', exact: true });
  const undo = page.getByRole('button', { name: '撤销完成', exact: true });
  const dialog = page.getByRole('dialog');
  const readEmptyRange = async () => {
    await page.goto(statsUrl);
    const empty = page.getByText('所选范围本期没有正式计划或执行记录。', { exact: true });
    await empty.waitFor();
    const measure = page.locator('.stats-kpis > div').filter({ hasText: '确认完成任务' });
    return {
      empty: await empty.textContent(),
      confirmed: await measure.locator('dd').allTextContents(),
      chartCount: await page.locator('.stats-chart').count(),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    };
  };

  await page.goto(taskUrl);
  await complete.click();
  await dialog.getByRole('button', { name: '查看影响', exact: true }).click();
  await dialog.getByRole('button', { name: '确认完成', exact: true }).click();
  await undo.waitFor();
  const confirmed = await readEmptyRange();

  await page.goto(taskUrl);
  await undo.click();
  await dialog.getByRole('button', { name: '查看影响', exact: true }).click();
  await dialog.getByRole('button', { name: '撤销完成', exact: true }).click();
  await complete.waitFor();
  const revoked = await readEmptyRange();

  expect(JSON.stringify({ confirmed, revoked }, null, 2) + '\n').toMatchSnapshot('stats-confirmation-empty-range.json');
});

test('统计页面按目标筛选更新指标和主图，保留缺失与零值的区别', async ({ page, service }) => {
  await setupStats(page, service);
  seedStatsBoard((await service.readWorkspace()).database.path, { archivedDevOps: true });
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '统计', exact: true }).click();
  const chart = page.locator('.stats-main-plot');
  const trend = page.getByRole('region', { name: '跨周期趋势' });
  const expectedPoints = async () => {
    const selection = trend.getByRole('button', { name: '预计', exact: true });
    if (await selection.isVisible()) await selection.click();
    return [await chart.locator('.recharts-bar path[name="预计"]').count(),
      await trend.locator('.recharts-line path[name="预计时长"]').count()];
  };
  await page.getByLabel('投入指标', { exact: true }).getByText('21 小时 0 分', { exact: true }).waitFor();
  await chart.locator('.recharts-surface').first().waitFor();
  const kpis = () => page.locator('.stats-kpis div').allTextContents();
  const visiblePoints = () => chart.locator('.recharts-bar-rectangle path').count();
  const all = [await kpis(), await visiblePoints()];
  await page.getByRole('button', { name: '统计范围', exact: true }).click();
  await page.getByRole('button', { name: 'Java 后端', exact: true }).click();
  await page.getByRole('button', { name: '统计范围', exact: true }).getByText('Java 后端').waitFor();
  const filtered = [await kpis(), await visiblePoints()];
  await page.getByRole('button', { name: '统计范围', exact: true }).click();
  await page.getByRole('button', { name: '空目标', exact: true }).click();
  await page.getByRole('button', { name: '统计范围', exact: true }).getByText('空目标').waitFor();
  const empty = { kpis: await kpis(), expectedPoints: await expectedPoints() };
  await page.getByRole('button', { name: '统计范围', exact: true }).click();
  const archivedGoal = page.getByRole('button', { name: 'DevOps', exact: true });
  await archivedGoal.click({ timeout: 3_000 });
  await page.getByRole('button', { name: '统计范围', exact: true }).getByText('DevOps').waitFor();
  const archived = { kpis: await kpis(), expectedPoints: await expectedPoints() };

  await page.goto(service.url + '/stats?period=MONTH&anchor=2026-10-01');
  const emptyState = page.locator('.stats-empty');
  await emptyState.waitFor();
  const noPlan = { message: await emptyState.textContent(), kpis: await kpis(), expectedPoints: await expectedPoints() };

  expect(JSON.stringify({ all, filtered, empty, archived, noPlan }, null, 2) + '\n').toMatchSnapshot('stats-core-browser.json');
});

test('统计连续用所选周期导航，两段读取时保留上次口径、图表位置与按键焦点', async ({ page, service }) => {
  await service.setClock('2026-11-18T04:00:00Z');
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00');
  seedStatsAnalysisBoard((await service.readWorkspace()).database.path);
  await page.goto(service.url + '/stats');
  const date = page.getByRole('button', { name: '打开日期选择器' });
  await date.getByText('2026年11月').waitFor();

  let firstStarted!: () => void;
  let releaseFirst!: () => void;
  const firstStartedReading = new Promise<void>(done => { firstStarted = done; });
  const firstHeld = new Promise<void>(done => { releaseFirst = done; });
  await page.route('**/api/stats?period=DAY', async route => {
    firstStarted();
    await firstHeld;
    await route.continue().catch(() => {});
  }, { times: 1 });
  let dateStarted!: (businessDate: string) => void;
  let releaseDate!: () => void;
  const dateStartedReading = new Promise<string>(done => { dateStarted = done; });
  const dateHeld = new Promise<void>(done => { releaseDate = done; });
  await page.route(/\/api\/days\/\d{4}-\d{2}-\d{2}$/, async route => {
    dateStarted(new URL(route.request().url()).pathname.split('/').at(-1)!);
    await dateHeld;
    await route.continue();
  }, { times: 1 });

  const sample = () => page.evaluate(() => {
    const chart = document.querySelector<HTMLElement>('.stats-chart');
    const mainPlot = document.querySelector<HTMLElement>('.stats-main-plot');
    const analysis = document.querySelector<HTMLElement>('.stats-analysis');
    const focus = document.activeElement;
    return {
      search: location.search,
      period: document.querySelector('.stats-segmented button[aria-pressed=true]')?.textContent,
      date: document.querySelector('.stats-date-controls button[aria-label="打开日期选择器"]')?.textContent?.trim(),
      active: focus?.getAttribute('aria-label') ?? (focus === document.body ? 'BODY' : focus?.textContent?.trim()),
      status: document.querySelector('.stats-period-state')?.textContent?.trim(),
      chart: chart && [Math.round(chart.getBoundingClientRect().top + scrollY), Math.round(chart.getBoundingClientRect().height)],
      buckets: mainPlot?.dataset.bucketCount ?? null,
      analysisTop: analysis && Math.round(analysis.getBoundingClientRect().top + scrollY),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  const month = await sample();
  try {
    await page.getByRole('button', { name: '日', exact: true }).press('Enter');
    await firstStartedReading;
    const awaitingStats = await sample();
    const previousDay = page.waitForResponse(response => new URL(response.url()).pathname === '/api/stats'
      && new URL(response.url()).searchParams.has('anchor'));
    await page.getByRole('button', { name: '上一个周期', exact: true }).press('Enter');
    const received = await previousDay;
    const facts = (await received.json()).data as StatsVO;
    const requestedZone = await dateStartedReading;
    const awaitingZone = await sample();
    releaseDate();
    await page.locator('.stats-main-plot[data-bucket-count="6"]').waitFor();
    const day = await sample();
    releaseFirst();
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const afterFirst = await sample();
    expect(JSON.stringify({ month, awaitingStats, requested: [facts.period, facts.range.startDate, requestedZone],
      awaitingZone, day, afterFirst }, null, 2) + '\n').toMatchSnapshot('stats-pending-period.json');
  } finally {
    releaseDate();
    releaseFirst();
  }
});

test('统计或时区读取失败时可在原位置重读，并返回所选周期控件', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z');
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/stats');
  const date = page.getByRole('button', { name: '打开日期选择器' });
  await date.getByText('2026年11月').waitFor();
  for (const [path, detail] of [['stats?period=WEEK', '暂时无法读取统计。'], ['days/2026-11-19', '暂时无法读取业务日。']] as const) {
    await page.route('**/api/' + path, route => route.fulfill({ status: 503, contentType: 'application/problem+json',
      body: JSON.stringify({ type: 'about:blank', title: '暂不可用', detail, status: 503, code: 'SERVICE_UNAVAILABLE' }),
    }), { times: 1 });
  }
  const sample = () => page.evaluate(() => {
    const focus = document.activeElement;
    return {
      date: document.querySelector('.stats-date-controls button[aria-label="打开日期选择器"]')?.textContent?.trim(),
      buckets: document.querySelector('.stats-main-plot')?.getAttribute('data-bucket-count'),
      focus: focus?.getAttribute('aria-label') ?? (focus === document.body ? 'BODY' : focus?.textContent),
      error: document.querySelector('.stats-page [role=alert]')?.textContent ?? null,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  const retry = page.getByRole('button', { name: '重新读取', exact: true });
  const repeat = async (period: string, label: string) => {
    await page.getByRole('button', { name: period, exact: true }).press('Enter');
    await retry.waitFor();
    const failed = await sample();
    await retry.press('Enter');
    await date.getByText(label, { exact: true }).waitFor();
    return { failed, recovered: await sample() };
  };
  const stats = await repeat('周', '11月16日至今');
  const zone = await repeat('日', '11月19日 周四 · 至今');
  expect(JSON.stringify({ stats, zone }, null, 2) + '\n').toMatchSnapshot('stats-read-retry.json');
});
