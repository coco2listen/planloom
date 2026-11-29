import { useLayoutEffect, useRef, useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import {
  Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { displayTime } from '../../dayplan/components/DayFrame';
import type { StatsBucket, StatsVO } from '../types/stats';
import { shortStatsDate, statsDuration } from './StatsDuration';

export function statsBucketLabel(bucket: StatsBucket, zone: string) {
  const start = displayTime(bucket.startAt, zone);
  const end = displayTime(bucket.endAt, zone);
  if (!start.endsWith(':00') || !end.endsWith(':00')) return `${start}–${end}`;
  return `${start.slice(0, 2)}–${end === '00:00' ? '24' : end.slice(0, 2)}`;
}

function groupByWeek<T extends { startAt: string; businessDate: string; label: string; expected: number | null; plannedActualSeconds: number | null; unplannedActualSeconds: number | null }>(buckets: T[]) {
  const groups: (T & { rangeLabel?: string })[] = [];
  for (let index = 0; index < buckets.length; index += 7) {
    const slice = buckets.slice(index, index + 7);
    const first = slice[0];
    const last = slice[slice.length - 1];
    const sum = (read: (bucket: T) => number | null) => {
      const values = slice.map(read).filter((value): value is number => value != null);
      return values.length ? values.reduce((total, value) => total + value, 0) : null;
    };
    groups.push({
      ...first,
      expected: sum(bucket => bucket.expected),
      plannedActualSeconds: sum(bucket => bucket.plannedActualSeconds),
      unplannedActualSeconds: sum(bucket => bucket.unplannedActualSeconds),
      rangeLabel: first.businessDate === last.businessDate ? first.label
        : shortStatsDate(first.businessDate) + '–' + shortStatsDate(last.businessDate),
    });
  }
  return groups;
}

export function StatsMainChart({ data, zone }: { data: StatsVO; zone?: string }) {
  const day = data.period === 'DAY';
  const { measures } = data;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const plot = useRef<HTMLDivElement>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const buckets = data.buckets.map(bucket => ({
    ...bucket,
    label: day && zone ? statsBucketLabel(bucket, zone) : shortStatsDate(bucket.businessDate),
    expected: bucket.plannedMinutes == null ? null : bucket.plannedMinutes * 60,
  }));
  useLayoutEffect(() => {
    const node = plot.current;
    if (!node) return;
    const observer = new ResizeObserver(entries => setPlotWidth(entries[0].contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const chartBuckets: (typeof buckets[number] & { rangeLabel?: string })[] = !day && buckets.length > 14 && plotWidth > 0 && plotWidth < 560 ? groupByWeek(buckets) : buckets;
  const durationMax = Math.max(0, ...chartBuckets.map(bucket => Math.max(bucket.plannedActualSeconds ?? 0, bucket.unplannedActualSeconds ?? 0, bucket.expected ?? 0)));
  const step = durationMax > 4 * 3600 ? Math.ceil(durationMax / (4 * 3600)) * 3600 : 3600;
  const top = Math.max(step, Math.ceil(durationMax / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, index) => index * step);

  return <section className="panel stats-chart stats-main" aria-label="投入与预计">
    <header className="stats-chart-heading">
      <h2>投入与预计</h2>
      <div className="stats-main-legend stats-legend" aria-label="图例">
        <span data-series="expected">预计</span><span data-series="inside">计划内</span><span data-series="outside">计划外</span>
      </div>
    </header>
    {!measures.recordedSegmentCount && <p className="stats-chart-summary">筛选范围内尚无执行记录。</p>}
    <div className="stats-main-plot" ref={plot} data-segment-count={measures.recordedSegmentCount} data-bucket-count={buckets.length} data-grouped={chartBuckets !== buckets || undefined}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 800, height: 204 }}>
        <ComposedChart data={chartBuckets} barGap={1} barCategoryGap="18%" margin={{ top: 8, left: 0, bottom: 0, right: 0 }} accessibilityLayer
          aria-label="投入与预计" desc="使用左右方向键查看各时段或日期的投入与预计。">
          <CartesianGrid vertical={false} stroke="var(--color-divider)" />
          <XAxis dataKey="label" tickLine={false} tickMargin={2} minTickGap={5} stroke="var(--color-border-strong)"
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} height={24} />
          <YAxis width={56} ticks={ticks} domain={[0, top * 1.04]} axisLine={false} tickLine={false}
            tickFormatter={value => value ? `${value / 3600} 小时` : '0'}
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} />
          <Tooltip animationDuration={0} filterNull={false} cursor={{ fill: 'var(--stats-inside)', opacity: 0.25 }}
            content={({ active, payload }) => {
              const bucket = payload?.[0]?.payload as (typeof chartBuckets)[number] | undefined;
              return active && bucket && !bucket.beyondAsOf ? <div className="panel stats-tooltip" role="status">
                <strong>{bucket.rangeLabel ?? bucket.label}</strong>
                <span data-series="expected">预计 {statsDuration(bucket.expected)}</span>
                <span data-series="inside">计划内 {statsDuration(bucket.plannedActualSeconds)}</span>
                <span data-series="outside">计划外 {statsDuration(bucket.unplannedActualSeconds)}</span>
                <span>合计 {statsDuration(bucket.actualSeconds)}</span>
              </div> : null;
            }} />
          <Bar dataKey="expected" name="预计" fill="var(--stats-expected)"
            maxBarSize={16} isAnimationActive={false} />
          <Bar dataKey="plannedActualSeconds" name="计划内" fill="var(--stats-inside)"
            stroke="var(--stats-inside-edge)" maxBarSize={16} isAnimationActive={false} />
          <Bar dataKey="unplannedActualSeconds" name="计划外" fill="var(--stats-outside)"
            stroke="var(--stats-outside-edge)" maxBarSize={16} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
    <footer className="stats-main-footer">
      {!day && measures.recordedDailyAverageSeconds != null && <small>记录日均 {statsDuration(measures.recordedDailyAverageSeconds)}</small>}
      <button type="button" className="button-secondary stats-bucket-trigger" onClick={() => setDetailsOpen(true)}>
        {day ? '分时明细' : '逐日明细'}
      </button>
    </footer>
    <Dialog title={day ? '分时明细' : '逐日明细'} open={detailsOpen} close={() => setDetailsOpen(false)} design
      className="stats-bucket-dialog">
      <table className="stats-bucket-table">
        <thead><tr><th scope="col">{day ? '时段' : '日期'}</th><th scope="col">预计</th>
          <th scope="col">计划内</th><th scope="col">计划外</th><th scope="col">合计</th></tr></thead>
        <tbody>{buckets.filter(bucket => !bucket.beyondAsOf).map(bucket => <tr key={bucket.startAt}>
          <th scope="row">{bucket.label}</th>
          <td>{statsDuration(bucket.expected, true)}</td>
          <td>{statsDuration(bucket.plannedActualSeconds, true)}</td>
          <td>{statsDuration(bucket.unplannedActualSeconds, true)}</td>
          <td>{statsDuration(bucket.actualSeconds, true)}</td>
        </tr>)}</tbody>
      </table>
    </Dialog>
  </section>;
}
