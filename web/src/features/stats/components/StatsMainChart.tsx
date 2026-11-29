import { ChartSpline } from 'lucide-react';
import {
  Bar, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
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

export function StatsMainChart({ data, zone }: { data: StatsVO; zone?: string }) {
  const day = data.period === 'DAY';
  const { measures } = data;
  const empty = !measures.recordedSegmentCount && measures.plannedMinutes == null;
  const buckets = data.buckets.map(bucket => ({
    ...bucket,
    label: day && zone ? statsBucketLabel(bucket, zone) : shortStatsDate(bucket.businessDate),
    expected: bucket.plannedMinutes == null ? null : bucket.plannedMinutes * 60,
    weekend: !day && [0, 6].includes(new Date(bucket.businessDate + 'T12:00:00Z').getUTCDay()),
  }));
  const durationMax = Math.max(0, ...buckets.map(bucket => Math.max(bucket.actualSeconds ?? 0, bucket.expected ?? 0)));
  const step = durationMax > 4 * 3600 ? Math.ceil(durationMax / (4 * 3600)) * 3600 : 3600;
  const top = Math.max(step, Math.ceil(durationMax / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, index) => index * step);

  return <section className="panel stats-chart stats-main" aria-label="投入与预计" data-empty={empty}>
    <header className="stats-chart-heading">
      <h2>投入与预计</h2>
      {!empty && <div className="stats-legend" aria-label="图例">
        <span data-series="inside">计划内</span><span data-series="outside">计划外</span><span data-series="expected">预计</span>
        {!day && measures.recordedDailyAverageSeconds != null && <span data-series="average">日均 {statsDuration(measures.recordedDailyAverageSeconds)}</span>}
      </div>}
    </header>
    {!empty && !measures.recordedSegmentCount && <p className="stats-chart-summary">筛选范围内尚无执行记录。</p>}
    <div className="stats-main-plot" data-segment-count={measures.recordedSegmentCount} data-bucket-count={buckets.length}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 800, height: 204 }}>
        <ComposedChart data={buckets} margin={{ top: 8, left: 0, bottom: 0, right: 0 }} accessibilityLayer
          aria-label="投入与预计" desc="使用左右方向键查看各时段或日期的投入与预计。">
          <CartesianGrid vertical={false} stroke="var(--color-divider)" />
          {buckets.filter(bucket => bucket.weekend).map(bucket => <ReferenceArea key={bucket.startAt} x1={bucket.label}
            x2={bucket.label} y1={0} y2={top * 1.04} fill="var(--color-secondary)" fillOpacity={1} strokeOpacity={0} />)}
          <XAxis dataKey="label" tickLine={false} tickMargin={2} minTickGap={5} stroke="var(--color-border-strong)"
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} height={24} />
          <YAxis width={56} ticks={ticks} domain={[0, top * 1.04]} axisLine={false} tickLine={false}
            tickFormatter={value => value ? `${value / 3600} 小时` : '0'}
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} />
          <Tooltip animationDuration={0} filterNull={false} cursor={{ fill: 'var(--stats-inside)', opacity: 0.25 }}
            content={({ active, payload }) => {
              const bucket = payload?.[0]?.payload as (typeof buckets)[number] | undefined;
              return active && bucket && !bucket.beyondAsOf ? <div className="panel stats-tooltip" role="status">
                <strong>{bucket.label}</strong>
                <span data-series="expected">预计 {statsDuration(bucket.expected)}</span>
                <span data-series="inside">计划内 {statsDuration(bucket.plannedActualSeconds)}</span>
                <span data-series="outside">计划外 {statsDuration(bucket.unplannedActualSeconds)}</span>
                <span>合计 {statsDuration(bucket.actualSeconds)}</span>
              </div> : null;
            }} />
          <Bar dataKey="plannedActualSeconds" name="计划内" stackId="actual" fill="var(--stats-inside)"
            stroke="var(--stats-inside-edge)" maxBarSize={16} isAnimationActive={false} />
          <Bar dataKey="unplannedActualSeconds" name="计划外" stackId="actual" fill="var(--stats-outside)"
            stroke="var(--stats-outside-edge)" maxBarSize={16} isAnimationActive={false} />
          <Line dataKey="expected" name="预计" stroke="var(--stats-expected)" strokeOpacity={1} strokeDasharray="7 5" strokeWidth={1.5}
            dot={{ strokeDasharray: 'none', fill: 'var(--color-card)', stroke: 'var(--stats-expected)', r: 2.25 }} connectNulls={false}
            isAnimationActive={false} />
          {!day && measures.recordedDailyAverageSeconds != null && <ReferenceLine y={measures.recordedDailyAverageSeconds}
            stroke="var(--stats-average)" />}
        </ComposedChart>
      </ResponsiveContainer>
      {empty && <div className="stats-chart-empty"><ChartSpline size={24} aria-hidden />本期还没有执行记录</div>}
    </div>
  </section>;
}
