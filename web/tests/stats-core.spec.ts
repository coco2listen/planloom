import { expect } from '@playwright/test';
import type { StatsVO } from '../src/features/stats/types/stats';
import { readData, seedStatsBoard, seedStatsFacts, setupStats } from './stats-fixture';
import { componentEvidence } from './visual-evidence';
import { readFile } from 'node:fs/promises';
import { prepareWorkspace, test } from './isolated-server';

test.use({ initialClock: '2026-11-15T00:00:00Z' });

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

test('统计页面按目标筛选更新指标和主图，保留缺失与零值的区别', async ({ page, service }, info) => {
  await setupStats(page, service);
  seedStatsBoard((await service.readWorkspace()).database.path, { archivedDevOps: true });
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '统计', exact: true }).click();
  const chart = page.locator('.stats-main-plot');
  const trend = page.getByRole('region', { name: '跨周期趋势' });
  const expectedDots = '.recharts-line-dot[stroke="var(--color-label-free-accent)"]';
  const expectedPoints = async () => [await chart.locator(expectedDots).count(), await trend.locator(expectedDots).count()];
  await page.getByLabel('统计口径', { exact: true }).getByText('21 小时 0 分', { exact: true }).waitFor();
  await chart.locator('.recharts-surface').first().waitFor();
  const kpis = () => page.locator('.stats-kpis div').allTextContents();
  const visiblePoints = () => chart.locator('.recharts-bar-rectangle path').count();
  const all = [await kpis(), await visiblePoints()];
  const samples = [];
  const formal = [];
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    });
    const board = await readFile(new URL(`../../docs/design/frontend/exports/stats-${viewport.width}.png`, import.meta.url));
    const screen = await page.screenshot({ animations: 'disabled' });
    const region = { top: 56, bottom: 700 };
    const measurement = await componentEvidence(info, `stats-core-${viewport.width}`, screen, board, region, region);
    formal.push({ viewport, withinTolerance: measurement.differingPixels <= 7_000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    samples.push({ viewport, overflow });
  }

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
  await page.getByText('没有正式计划', { exact: true }).waitFor();
  const noPlan = { kpis: await kpis(), expectedPoints: await expectedPoints() };

  expect(JSON.stringify({ all, filtered, empty, archived, noPlan, samples }, null, 2) + '\n').toMatchSnapshot('stats-core-browser.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('stats-core-formal.json');
  }
});

test('统计连续用所选周期导航，两段读取时保留上次口径、图表位置与按键焦点', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z');
  await prepareWorkspace(page, service.url);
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
      active: focus?.getAttribute('aria-label') ?? focus?.textContent?.trim(),
      status: document.querySelector('.stats-period-state')?.textContent?.trim(),
      chart: chart && [Math.round(chart.getBoundingClientRect().top + scrollY), Math.round(chart.getBoundingClientRect().height)],
      buckets: mainPlot?.dataset.bucketCount ?? null,
      analysisTop: analysis && Math.round(analysis.getBoundingClientRect().top + scrollY),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  await page.getByRole('heading', { name: '统计', exact: true }).evaluate(node => {
    node.setAttribute('tabindex', '-1');
    (node as HTMLElement).focus();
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
  const stats = await repeat('周', '11月16日–11月22日');
  const zone = await repeat('日', '11月19日 周四');
  expect(JSON.stringify({ stats, zone }, null, 2) + '\n').toMatchSnapshot('stats-read-retry.json');
});
