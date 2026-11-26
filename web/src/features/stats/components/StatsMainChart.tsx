import { ChartSpline, Clock3, FlagTriangleRight } from 'lucide-react';
import {
  Bar, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { displayTime } from '../../dayplan/components/DayFrame';
import type { StatsBucket, StatsVO } from '../types/stats';
import { shortStatsDate, statsDuration } from './StatsDuration';

function bucketLabel(bucket: StatsBucket, zone: string) {
  const start = displayTime(bucket.startAt, zone);
  const end = displayTime(bucket.endAt, zone);
  if (!start.endsWith(':00') || !end.endsWith(':00')) return `${start}–${end}`;
  return `${start.slice(0, 2)}–${end === '00:00' ? '24' : end.slice(0, 2)}`;
}

export function StatsMainChart({ data, zone }: { data: StatsVO; zone?: string }) {
  const day = data.period === 'DAY';
  const { measures, peakBucket } = data;
  const empty = !measures.recordedSegmentCount && measures.plannedMinutes == null;
  const buckets = data.buckets.map(bucket => ({
    ...bucket,
    label: day && zone ? bucketLabel(bucket, zone) : shortStatsDate(bucket.businessDate),
    expected: bucket.plannedMinutes == null ? null : bucket.plannedMinutes * 60,
    weekend: !day && [0, 6].includes(new Date(bucket.businessDate + 'T12:00:00Z').getUTCDay()),
  }));
  const durationMax = Math.max(0, ...buckets.map(bucket => Math.max(bucket.actualSeconds ?? 0, bucket.expected ?? 0)));
  const step = durationMax > 4 * 3600 ? Math.ceil(durationMax / (4 * 3600)) * 3600 : 3600;
  const top = Math.max(step, Math.ceil(durationMax / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, index) => index * step);

  return <section className="panel stats-chart" aria-label="投入与预计" data-empty={empty}>
    <header className="stats-chart-heading">
      <h2>投入与预计</h2><small>{empty ? '本期还没有记录' : day ? '按 4 小时时段汇总' : '按天汇总'}</small>
      {!empty && <div className="stats-legend" aria-label="图例">
        <span data-series="inside">计划内</span><span data-series="outside">计划外</span><span data-series="expected">预计</span>
        {!day && <span data-series="average">日均</span>}
      </div>}
    </header>
    {measures.recordedSegmentCount > 0 ? <div className="stats-chart-summary">
      <span><ChartSpline size={14} aria-hidden />{day
        ? `有记录 ${data.recordedBucketCount} 个时段` : `有记录 ${measures.recordedDateCount} 天`}</span>
      {peakBucket && <span><Clock3 size={14} aria-hidden />最高 {day ? buckets.find(bucket => bucket.startAt === peakBucket.startAt)?.label
        : shortStatsDate(peakBucket.startDate)} {statsDuration(peakBucket.actualSeconds)}</span>}
      {measures.plannedActualShareBasisPoints != null && <span><FlagTriangleRight size={14} aria-hidden />
        计划内占比 {Math.round(measures.plannedActualShareBasisPoints / 100)}%</span>}
    </div> : !empty && <div className="stats-chart-summary">筛选范围内尚无执行记录。</div>}
    <div className="stats-main-plot" data-segment-count={measures.recordedSegmentCount} data-bucket-count={buckets.length}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 800, height: 204 }}>
        <ComposedChart data={buckets} margin={{ top: 1, left: 0, bottom: 0, right: 0 }} accessibilityLayer
          aria-label="投入与预计" desc="使用左右方向键查看各时段或日期的投入与预计。">
          <CartesianGrid vertical={false} stroke="var(--color-divider)" />
          {buckets.filter(bucket => bucket.weekend).map(bucket => <ReferenceArea key={bucket.startAt} x1={bucket.label}
            x2={bucket.label} y1={0} y2={top} fill="var(--color-secondary)" fillOpacity={1} strokeOpacity={0} />)}
          <XAxis dataKey="label" tickLine={false} tickMargin={2} minTickGap={5} stroke="var(--color-border-strong)"
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} height={24} />
          <YAxis width={56} ticks={ticks} domain={[0, top]} axisLine={false} tickLine={false}
            tickFormatter={value => value ? `${value / 3600} 小时` : '0'}
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} />
          <Tooltip animationDuration={0} filterNull={false} cursor={{ fill: 'var(--color-accent)', opacity: 0.25 }}
            content={({ active, payload }) => {
              const bucket = payload?.[0]?.payload as (typeof buckets)[number] | undefined;
              return active && bucket && !bucket.beyondAsOf ? <div className="panel stats-tooltip" role="status">
                <strong>{bucket.label}</strong>
                <span>预计 {statsDuration(bucket.expected)}</span>
                <span>计划内 {statsDuration(bucket.plannedActualSeconds)}</span>
                <span>计划外 {statsDuration(bucket.unplannedActualSeconds)}</span>
                <span>合计 {statsDuration(bucket.actualSeconds)}</span>
              </div> : null;
            }} />
          <Bar dataKey="plannedActualSeconds" name="计划内" stackId="actual" fill="var(--color-label-practice-accent)"
            fillOpacity={0.55} stroke="var(--color-border-strong)" strokeOpacity={0.6} maxBarSize={16} isAnimationActive={false} />
          <Bar dataKey="unplannedActualSeconds" name="计划外" stackId="actual" fill="var(--color-label-study-accent)"
            fillOpacity={0.55} stroke="var(--color-border-strong)" strokeOpacity={0.6} maxBarSize={16} isAnimationActive={false} />
          <Line dataKey="expected" name="预计" stroke="var(--color-label-free-accent)" strokeOpacity={0.7} strokeDasharray="7 5" strokeWidth={1.5}
            dot={{ fill: 'var(--color-card)', stroke: 'var(--color-label-free-accent)', r: 2.25 }} connectNulls={false}
            isAnimationActive={false} />
          {!day && measures.recordedDailyAverageSeconds != null && <ReferenceLine y={measures.recordedDailyAverageSeconds}
            stroke="var(--color-label-exercise-accent)" strokeOpacity={0.7}
            label={{ value: `记录日均 ${statsDuration(measures.recordedDailyAverageSeconds)}`, position: 'insideBottomRight', offset: 8,
              fill: 'var(--color-muted-foreground)', fontSize: 12 }} />}
        </ComposedChart>
      </ResponsiveContainer>
      {empty && <div className="stats-chart-empty"><ChartSpline size={24} aria-hidden />本期还没有执行记录</div>}
    </div>
    <small>预计取各业务日最后有效正式版本，仅与计划内投入比较。</small>
  </section>;
}
