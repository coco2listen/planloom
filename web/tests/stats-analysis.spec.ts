import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { StatsVO } from '../src/features/stats/types/stats';
import type { UnplannedActivityVO } from '../src/features/execution/types/execution';
import type { ActivityTagVO } from '../src/features/schedule/types/schedule';
import type { BusinessDaySettingsOutcomeVO, BusinessDaySettingsVO } from '../src/features/settings/types/settings';
import type { AttributionCorrectionPreview } from '../src/features/task/types/attribution-correction';
import { test } from './isolated-server';
import { componentEvidence } from './visual-evidence';
import { readData, seedStatsAnalysisBoard, seedStatsFacts, seedStatsShared, setupStats } from './stats-fixture';

test.use({ initialClock: '2026-11-01T00:00:00Z' });

test('趋势窗口使用周一和完整有记录周期，当前月保留整日计划差值', async ({ page, service }) => {
  const { read } = await setupStats(page, service);
  seedStatsAnalysisBoard((await service.readWorkspace()).database.path, true);
  const stats = async (query = '') => readData<StatsVO>(await read('stats' + query));
  const month = await stats();
  const week = await stats('?period=WEEK&anchor=2026-11-15');
  const day = await stats('?period=DAY');
  const invalid = await read('stats?period=BIWEEK');
  const measures = month.measures;
  const trend = (p: StatsVO) => ({
    range: p.range,
    count: p.trend.points.length,
    first: p.trend.points[0].startDate,
    points: p.trend.points.map(point => [point.startDate, point.complete, point.actualSeconds, point.plannedMinutes]),
    average: [p.trend.completeAverageSeconds, p.trend.completeRecordedCount],
    peak: p.trend.peak ? [p.trend.peak.startDate, p.trend.peak.actualSeconds] : null,
  });
  expect(JSON.stringify({
    defaults: [month.period, month.dimension, month.filter.kind, month.currentBusinessDate],
    currentComparison: [measures.totalActualSeconds, measures.plannedMinutes, measures.plannedDeltaSeconds],
    lastTwoDays: month.buckets.slice(15, 17).map(b => [b.businessDate, b.beyondAsOf, b.actualSeconds, b.plannedMinutes]),
    month: trend(month),
    week: { ...trend(week), buckets: week.buckets.map(b => b.businessDate) },
    day: { ...trend(day), recorded: day.recordedBucketCount },
    invalid: [invalid.status(), (await invalid.json()).code],
  }, null, 2) + '\n').toMatchSnapshot('stats-analysis-periods.json');
});

test('统计日视图按实际日界分桶，跨日界时段完整归入开始日期', async ({ page, service }) => {
  const { read, write } = await setupStats(page, service, {
    instant: '2026-11-01T04:00:00Z', date: '2026-10-31', zone: 'America/New_York',
  });
  const tags = await readData<{ items: { builtinCode: string; activityTagId: string }[] }>(await read('activity-tags'));
  const tag = tags.items.find(item => item.builtinCode === 'STUDY')!.activityTagId;
  // 固化更早的业务日，让这次设置走过渡日规则，并保留待统计日期的日界变更。
  await readData(await write('POST', 'days/2026-10-30/unplanned-activities', {
    name: '已有计划外活动', activityTagId: tag,
  }));
  const { version } = await readData<BusinessDaySettingsVO>(await read('settings/business-day'));
  const { effectiveFromDate } = await readData<BusinessDaySettingsOutcomeVO>(await write('PUT', 'settings/business-day', {
    boundaryTime: '02:00', zoneId: 'America/New_York', baseVersion: version,
  }));
  await service.setClock('2026-11-03T14:00:00Z');
  await readData(await write('POST', 'days/2026-10-31/unplanned-activities', {
    name: '跨夏令时和日界时段', activityTagId: tag,
    timeRange: { start: { local: '2026-11-01T03:30' }, end: { local: '2026-11-01T09:00' } },
  }));
  const dates = ['2026-10-31', effectiveFromDate, '2026-11-02'];
  const result = [];
  for (const date of dates) {
    const stats = await readData<StatsVO>(await read('stats?period=DAY&anchor=' + date));
    result.push({
      date, actual: stats.measures.totalActualSeconds, recorded: stats.recordedBucketCount,
      buckets: stats.buckets.map(bucket => [bucket.startAt, bucket.endAt, bucket.actualSeconds]),
    });
  }
  const beforeZoneChange = await readData<BusinessDaySettingsVO>(await read('settings/business-day'));
  await readData(await write('PUT', 'settings/business-day', {
    boundaryTime: '02:00', zoneId: 'America/Los_Angeles', baseVersion: beforeZoneChange.version,
  }));
  await service.setClock('2026-11-04T08:00:00Z');
  const activeZone = (await readData<BusinessDaySettingsVO>(await read('settings/business-day'))).current.zoneId;
  await page.goto(service.url + '/stats?period=DAY&anchor=2026-10-31');
  const historyChart = page.getByRole('region', { name: '投入与预计' });
  await historyChart.getByText('04–08', { exact: true }).waitFor();
  const historyLabel = await historyChart.getByText('04–08', { exact: true }).textContent();
  expect(JSON.stringify({ effective: effectiveFromDate, result, historicalDisplay: { activeZone, historyLabel } }, null, 2) + '\n')
    .toMatchSnapshot('stats-analysis-buckets.json');
});

test('凌晨运行中的计时按当地自然日显示开始时间，投入仍归开始业务日', async ({ page, service }) => {
  const { read, write } = await setupStats(page, service, {
    instant: '2026-11-16T18:15:00Z', date: '2026-11-16', zone: 'Asia/Shanghai',
  });
  const tags = await readData<{ items: ActivityTagVO[] }>(await read('activity-tags'));
  const activity = await readData<UnplannedActivityVO>(await write('POST', 'days/2026-11-16/unplanned-activities', {
    name: '凌晨计时', activityTagId: tags.items[0].activityTagId,
  }));
  await readData(await write('POST', `unplanned-activities/${activity.unplannedActivityId}/timer`, {
    baseVersion: activity.version,
  }));
  const stats = await readData<StatsVO>(await read('stats?period=DAY'));
  await page.goto(service.url + '/stats?period=DAY');
  await page.getByRole('button', { name: '统计口径' }).click();
  const notice = page.getByRole('dialog', { name: '统计口径' }).getByText(/开始的计时仍在进行中/);
  expect(JSON.stringify({ running: stats.runningSegment, totalSeconds: stats.measures.totalActualSeconds,
    notice: await notice.innerText() }, null, 2) + '\n').toMatchSnapshot('stats-overnight-timer.json');
});

test('目标历史更正只改变物化实际归属，归档目标和停用标签仍在统计中', async ({ page, service }) => {
  const { read, write, mcp } = await setupStats(page, service);
  seedStatsFacts((await service.readWorkspace()).database.path);
  const { items } = await readData<{ items: { builtinCode: string; activityTagId: string; version: number }[] }>(
    await read('activity-tags'));
  const tag = items.find(item => item.builtinCode === 'STUDY')!;
  await readData(await write('POST', 'activity-tags/' + tag.activityTagId + '/disable', { baseVersion: tag.version }));
  const projection = async () => {
    const get = async (search = '') => readData<StatsVO>(await read('stats' + search));
    const all = await get();
    const target = await get('?filter=40');
    const original = await get('?filter=10');
    const archived = await get('?filter=20');
    const category = await get('?dimension=ACTIVITY_TAG&filter=' + tag.activityTagId);
    const measures = (s: StatsVO) => [s.filter.ref?.name, s.measures.totalActualSeconds, s.measures.plannedMinutes];
    return {
      target: measures(target), original: measures(original), archived: measures(archived), disabled: measures(category),
      all: [all.measures.totalActualSeconds, all.breakdown.overlapSeconds],
      categories: all.breakdown.items.map(item =>
        [item.category.kind, item.category.ref?.name ?? '未归属', item.actualSeconds, item.shareBasisPoints, item.distributionBasisPoints]),
      tags: [category.breakdown.overlapSeconds, category.breakdown.items.map(item =>
        [item.category.ref?.name, item.category.colorKey, item.actualSeconds, item.shareBasisPoints, item.distributionBasisPoints])],
    };
  };
  const changed = await readData<{ version: number }>(await write('PUT', 'tasks/1/attributions', {
    baseVersion: 0, attributions: [{ goalId: '10' }, { goalId: '40' }],
  }, mcp));
  const before = await projection();
  const path = 'tasks/1/attribution-corrections';
  const basis = { baseVersion: changed.version, dateFrom: '2026-11-16', dateTo: '2026-11-16', fromGoalId: '10', toGoalId: '40' };
  const preview = await readData<AttributionCorrectionPreview>(await write('POST', path + '/preview', basis));
  await readData(await write('POST', path, { ...basis, previewBasis: preview.previewBasis }));
  expect(JSON.stringify({ before, corrected: await projection() }, null, 2) + '\n').toMatchSnapshot('stats-analysis-correction.json');
});

test('统计趋势、构成、共享及日分桶在筛选和周期切换中保持对应口径', async ({ page, service }, info) => {
  await setupStats(page, service);
  const database = (await service.readWorkspace()).database.path;
  seedStatsAnalysisBoard(database);
  await page.goto(service.url + '/stats');
  await page.getByRole('heading', { name: '近 6 个月投入', exact: true }).waitFor();
  const analysis = page.locator('.stats-analysis');
  const breakdown = page.getByRole('region', { name: '分类投入' });
  const trend = page.getByRole('region', { name: '跨周期趋势' });
  const method = page.getByRole('button', { name: '统计口径', exact: true });
  const dialog = page.getByRole('dialog', { name: '统计口径', exact: true });
  const distribution = () => breakdown.locator('.stats-category-plot').evaluate(plot => ({
    rows: Array.from(plot.querySelectorAll('.stats-category-rows li'), row => ({
      values: Array.from(row.querySelectorAll('.stats-category-caption > *'), item => item.textContent),
      extent: row.querySelector('i')?.style.width ?? null,
    })),
    scale: Array.from(plot.querySelectorAll('.stats-category-axis > span'), item => item.textContent),
  }));
  const overflow = [];
  const visual = [];
  for (const width of [1280, 961, 960, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1280 ? 1050 : 900 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    });
    overflow.push(await analysis.evaluate(layout => ({
      viewport: innerWidth,
      columns: getComputedStyle(layout).gridTemplateColumns.split(' ').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    })));
    if (width === 1280 || width === 320) {
      const screen = await page.screenshot({ path: info.outputPath(`stats-${width}.png`), animations: 'disabled', fullPage: true });
      const reference = await readFile(new URL(`./expected/stats-release-${width}.png`, import.meta.url));
      const region = { top: 60 };
      const measurement = await componentEvidence(info, `stats-release-${width}`, screen, reference, region, region);
      visual.push({ width, withinTolerance: measurement.differingPixels <= 1000 });
    }
  }
  const month = { title: await trend.locator('h2').textContent(),
    summary: await trend.locator('.stats-chart-summary').textContent(), incomplete: await trend.locator('.stats-trend-incomplete').count(),
    distribution: await distribution() };

  await method.press('Enter');
  await dialog.getByText('尚未计入的执行时段', { exact: true }).waitFor();
  const timer = await dialog.locator('dt').filter({ hasText: '尚未计入的执行时段' }).locator('+ dd').textContent();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await method.and(page.locator(':focus')).waitFor();
  const returningFocus = await method.and(page.locator(':focus')).count();

  await page.getByRole('button', { name: '统计范围', exact: true }).click();
  await page.getByRole('button', { name: 'Java 后端', exact: true }).click();
  await page.getByRole('button', { name: '统计范围', exact: true }).getByText('Java 后端').waitFor();
  await method.press('Enter');
  const goalScope = dialog.getByText(/分类投入仍显示全部目标/);
  await goalScope.waitFor();
  const filtered = { scope: await goalScope.textContent(), distribution: await distribution(),
    kpi: await page.locator('.stats-kpis dd').first().textContent() };
  await page.keyboard.press('Escape');
  seedStatsShared(database);
  await page.reload();
  await breakdown.locator('.stats-overlap').waitFor();
  const shared = { text: await breakdown.locator('.stats-overlap').textContent(), distribution: await distribution() };

  await page.getByRole('button', { name: '按活动类别', exact: true }).click();
  await breakdown.getByText('学习', { exact: true }).waitFor();
  await page.getByRole('button', { name: '统计范围', exact: true }).click();
  await page.getByRole('button', { name: '学习', exact: true }).click();
  await page.getByRole('button', { name: '统计范围', exact: true }).getByText('学习').waitFor();
  await method.press('Enter');
  const activityScope = dialog.getByText(/分类投入仍显示全部活动类别/);
  await activityScope.waitFor();
  const activity = { scope: await activityScope.textContent(), distribution: await distribution(),
    composition: await breakdown.locator('.stats-composition small').textContent() };
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 1280, height: 900 });
  const date = page.getByRole('button', { name: '打开日期选择器' });
  await page.getByRole('button', { name: '周', exact: true }).click();
  await trend.getByRole('heading', { name: '近 8 周投入', exact: true }).waitFor();
  await method.press('Enter');
  const week = { date: await date.textContent(), average: await dialog.getByText(/每周从周一开始/).textContent() };
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '日', exact: true }).click();
  await trend.getByRole('heading', { name: '近 14 天投入', exact: true }).waitFor();
  const main = page.locator('.stats-main-plot');
  await main.getByText('04–08', { exact: true }).waitFor();
  await method.press('Enter');
  const day = {
    buckets: await main.getAttribute('data-bucket-count'),
    labels: await main.locator('text').filter({ hasText: /^\d{2}–\d{2}$/ }).allTextContents(),
    recorded: await dialog.getByText(/有记录 \d+ 个时段/).textContent(),
  };
  await page.goto(service.url + '/stats?period=MONTH&anchor=2026-10-01');
  await method.press('Enter');
  await dialog.getByText('预计时长', { exact: true }).waitFor();
  const previousPeriodTimerCount = await dialog.getByText('尚未计入的执行时段', { exact: true }).count();

  expect(JSON.stringify({ month, filtered, shared, activity, week, day, timer, returningFocus, previousPeriodTimerCount,
    overflow }, null, 2) + '\n').toMatchSnapshot('stats-analysis-browser.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(visual, null, 2) + '\n').toMatchSnapshot('stats-release-visual.json');
  }
});

test.describe('窄屏统计的键盘与触点', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });

  test('键盘和模拟触点可读取不同桶，缩窄容器后保留图表和可访问描述', async ({ page, service }, info) => {
    const { write, mcp } = await setupStats(page, service);
    seedStatsAnalysisBoard((await service.readWorkspace()).database.path);
    const longName = '历史类别' + 'Consistency09'.repeat(12);
    await readData(await write('POST', 'goals', { name: longName }, mcp));
    await page.goto(service.url + '/stats');
    const plot = page.locator('.stats-main-plot');
    const graph = plot.getByRole('application');
    await graph.waitFor();
    const scope = page.getByRole('button', { name: '统计范围' });
    const tooltip = plot.locator('.stats-tooltip');
    const observation = async () => ({
      values: await tooltip.locator('strong, span').allTextContents(),
      title: await graph.getAttribute('aria-label'),
      tooltipRole: await tooltip.getAttribute('role'),
      focusOnGraph: await graph.and(page.locator(':focus')).count(),
    });
    await page.getByRole('button', { name: '统计口径', exact: true }).focus();
    await page.keyboard.press('Tab');
    await tooltip.waitFor();
    const keyboard = await observation();
    await page.keyboard.press('ArrowRight');
    const nextBucket = await observation();
    await scope.focus();
    await tooltip.waitFor({ state: 'hidden' });
    await plot.locator('.recharts-bar-rectangle path').nth(1).tap();
    await tooltip.waitFor();
    const touch = await observation();
    await page.screenshot({ path: info.outputPath('stats-390-touch.png'), animations: 'disabled' });

    const sample = () => plot.evaluate(node => {
      const surface = node.querySelector('svg[role=application]')!;
      return { fitsContainer: Math.abs(surface.getBoundingClientRect().width - node.getBoundingClientRect().width) < 1,
        width: Math.round(surface.getBoundingClientRect().width),
        runningAnimations: node.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length,
        bucketCount: node.getAttribute('data-bucket-count'),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    const wide = await sample();
    await page.setViewportSize({ width: 375, height: 800 });
    await page.waitForFunction(previous => document.querySelector('svg[role=application]')!.getBoundingClientRect().width < previous, wide.width);
    const narrow = await sample();
    const unassigned = page.getByRole('region', { name: '分类投入' }).getByText('未归属', { exact: true });
    const hasUnassigned = await unassigned.count();
    const trend = page.locator('.stats-trend-plot');
    await trend.getByRole('application').focus();
    const trendTooltip = trend.locator('.stats-tooltip');
    await trendTooltip.waitFor();
    const firstTrend = await trendTooltip.locator('strong').textContent();
    await page.keyboard.press('ArrowRight');
    const nextTrend = await trendTooltip.locator('strong').textContent();
    const firstBars = await graph.locator('.recharts-bar').evaluateAll(groups =>
      groups.map(group => group.querySelector('path')!).map(path => ({
        name: path.getAttribute('name'),
        left: Number(path.getAttribute('x')),
        width: Number(path.getAttribute('width')),
        height: Number(path.getAttribute('height')),
        base: Number(path.getAttribute('y')) + Number(path.getAttribute('height')),
      })));
    const [expected, inside, outside] = firstBars;
    const comparison = {
      series: firstBars.map(({ name }) => name),
      baselineShared: firstBars.every(bar => Math.abs(bar.base - expected.base) < 0.01),
      sideBySide: expected.left + expected.width <= inside.left && inside.left + inside.width <= outside.left,
      relativeHeights: firstBars.map(({ height }) => Math.round(100 * height / expected.height)),
    };
    await page.setViewportSize({ width: 320, height: 844 });
    const detailTrigger = page.getByRole('button', { name: '逐日明细', exact: true });
    await detailTrigger.press('Enter');
    const detail = page.getByRole('dialog', { name: '逐日明细', exact: true });
    const detailRow = await detail.getByRole('row', { name: /^11\/1 / }).locator('th,td').allTextContents();
    const detailOverflow = await detail.evaluate(node => node.scrollWidth - node.clientWidth);
    await page.keyboard.press('Escape');
    await detail.waitFor({ state: 'hidden' });
    await detailTrigger.and(page.locator(':focus')).waitFor();
    const detailFocusRestored = await detailTrigger.evaluate(node => node === document.activeElement);
    const trendSeries = page.getByRole('group', { name: '趋势指标' });
    const readTrendSeries = () => trend.evaluate(node => Array.from(node.querySelectorAll('.recharts-line path'),
      line => line.getAttribute('name')));
    const trendActual = await readTrendSeries();
    await trendSeries.getByRole('button', { name: '预计' }).press('Enter');
    const trendExpected = await readTrendSeries();
    await page.setViewportSize({ width: 390, height: 844 });
    await scope.tap();
    await page.getByRole('button', { name: longName, exact: true }).tap();
    await scope.getByText(longName, { exact: true }).waitFor();
    const longScope = await scope.evaluate(node => ({
      describesFullRange: node.getAttribute('aria-description') === node.textContent,
      fitsFilter: node.getBoundingClientRect().right <= node.closest('.stats-filters')!.getBoundingClientRect().right,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    await page.goto(service.url + '/stats?period=MONTH&anchor=2020-01-01');
    const emptyState = page.getByText('所选范围本期没有正式计划或执行记录。', { exact: true });
    await emptyState.waitFor();
    const empty = { message: await emptyState.textContent(), charts: await page.locator('.stats-chart').count(),
      canMove: await page.getByRole('button', { name: '上一个周期' }).isEnabled() };
    expect(JSON.stringify({ keyboard, nextBucket, touch, wide, narrow, hasUnassigned, firstTrend, nextTrend, comparison,
      detailRow, detailOverflow, detailFocusRestored, trendActual, trendExpected, longScope, empty }, null, 2) + '\n')
      .toMatchSnapshot('stats-narrow-chart-input.json');
  });
});

test('容器刚从桌面缩到 360 时，旧图表尺寸留在绘图区内', async ({ page, service }) => {
  await setupStats(page, service);
  seedStatsAnalysisBoard((await service.readWorkspace()).database.path);
  await page.addInitScript(() => {
    const Native = window.ResizeObserver;
    let held: Array<() => void> | undefined;
    window.addEventListener('hold-chart-resize', () => { held = []; });
    window.addEventListener('release-chart-resize', () => {
      const callbacks = held;
      held = undefined;
      callbacks?.forEach(apply => apply());
    });
    window.ResizeObserver = class extends Native {
      constructor(callback: ResizeObserverCallback) {
        super((entries, observer) => {
          if (held && entries.some(entry => entry.target.classList.contains('recharts-responsive-container'))) {
            held.push(() => callback(entries, observer));
          } else {
            callback(entries, observer);
          }
        });
      }
    };
  });
  await page.goto(service.url + '/stats');
  const allPlotsFit = () => page.waitForFunction(() => {
    const plots = Array.from(document.querySelectorAll('.stats-main-plot, .stats-trend-plot'));
    return plots.length === 2 && plots.every(plot => Math.abs(plot.getBoundingClientRect().width
      - (plot.querySelector('svg[role=application]')?.getBoundingClientRect().width ?? 0)) < 1);
  });
  const sample = () => page.evaluate(() => ({
    viewport: innerWidth,
    plots: Array.from(document.querySelectorAll('.stats-main-plot, .stats-trend-plot')).map(plot =>
      (plot.querySelector('svg[role=application]')?.getBoundingClientRect().width ?? 0) - plot.getBoundingClientRect().width > 1),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  await allPlotsFit();
  const wide = await sample();
  await page.evaluate(() => window.dispatchEvent(new Event('hold-chart-resize')));
  await page.setViewportSize({ width: 360, height: 800 });
  const beforeRead = await sample();
  await page.evaluate(() => window.dispatchEvent(new Event('release-chart-resize')));
  await allPlotsFit();
  const afterRead = await sample();
  expect(JSON.stringify({ wide, beforeRead, afterRead }, null, 2) + '\n').toMatchSnapshot('stats-resize-before-read.json');
});
