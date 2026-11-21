import { randomUUID } from 'node:crypto';
import { expect, type APIResponse, type Page } from '@playwright/test';
import type { StatsVO } from '../src/features/stats/types/stats';
import { seedStatsBoard, seedStatsFacts } from './stats-fixture';
import { componentEvidence } from './visual-evidence';
import { readFile } from 'node:fs/promises';
import { test } from './isolated-server';

test('统计参数默认值、未来日期和非法筛选的 HTTP 契约', async ({ page, service }) => {
  await page.goto(service.url + '/setup');
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai');
  await page.getByRole('button', { name: '确认创建', exact: true }).click();
  await page.waitForURL(/\/day\/2026-11-19$/);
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

const now = '2026-11-16T06:20:00Z';

async function setupStats(page: Page, service: {
  url: string; workspace: string; mcpToken: () => Promise<string>; setClock(instant: string): Promise<void>;
}) {
  await service.setClock(now);
  await page.goto(service.url + '/setup');
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai');
  await page.getByLabel('日界', { exact: true }).selectOption('04:00');
  await page.getByRole('button', { name: '确认创建', exact: true }).click();
  await page.waitForURL(/\/day\/2026-11-16$/);
  const cookie = (await page.context().cookies()).find(item => item.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const api = service.url + '/api/';
  const read = (path: string, headers: Record<string, string> = web) => page.request.get(api + path, { headers });
  const write = (verb: 'PATCH' | 'POST', path: string, payload: unknown) =>
    page.request.fetch(api + path, { method: verb, data: payload, headers: { ...web, 'Idempotency-Key': randomUUID() } });
  return { read, write, mcp };
}

async function readData<T>(response: APIResponse): Promise<T> {
  if (!response.ok()) throw new Error(`HTTP ${response.status()} ${await response.text()}`);
  return (await response.json()).data;
}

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
  seedStatsBoard((await service.readWorkspace()).database.path);
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '统计', exact: true }).click();
  const chart = page.locator('.stats-main-plot');
  await page.getByText('21 小时 0 分', { exact: true }).waitFor();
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
  const empty = await kpis();

  await page.goto(service.url + '/stats?period=MONTH&anchor=2026-10-01');
  await page.getByText('没有正式计划', { exact: true }).waitFor();
  const noPlan = await kpis();

  expect(JSON.stringify({ all, filtered, empty, noPlan, samples }, null, 2) + '\n').toMatchSnapshot('stats-core-browser.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('stats-core-formal.json');
  }
});
