import { ChartSpline } from 'lucide-react';
import { useState } from 'react';
import { CartesianGrid, ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { StatsPeriod, StatsVO } from '../types/stats';
import { shortStatsDate, statsDuration } from './StatsDuration';

const trendLabels = {
  DAY: { span: '天', average: '完整日均' },
  WEEK: { span: '周', average: '周均' },
  MONTH: { span: '个月', average: '完整月均' },
};

function periodLabel(date: string, period: StatsPeriod) {
  return period === 'MONTH' ? `${Number(date.slice(5, 7))}月` : shortStatsDate(date);
}

export function StatsTrend({ data }: { data: StatsVO }) {
  const { period, trend } = data;
  const [requestedSeries, setRequestedSeries] = useState<'actual' | 'expected'>('actual');
  const labels = trendLabels[period];
  const points = trend.points.map(point => ({
    ...point,
    label: periodLabel(point.startDate, period),
    expected: point.plannedMinutes == null ? null : point.plannedMinutes * 60,
  }));
  const incomplete = points.find(point => !point.complete);
  const hasActual = points.some(point => point.actualSeconds != null);
  const hasExpected = points.some(point => point.expected != null);
  const compare = hasActual && hasExpected;
  const series = compare ? requestedSeries : hasActual ? 'actual' : 'expected';
  const actual = series === 'actual';
  const dataKey = actual ? 'actualSeconds' : 'expected';
  const seriesLabel = actual ? '总实际投入' : '预计时长';
  const durationHours = Math.max(0, ...points.map(point => point[dataKey] ?? 0)) / 3600;
  const tickHours = [1, 2, 4, 6, 12, 24, 48, 96, 192].find(hours => hours * 4 >= durationHours)
    ?? Math.ceil(durationHours / 4);
  const ticks = Array.from({ length: 5 }, (_, index) => index * tickHours * 3600);
  const top = ticks[4];
  const heading = `近 ${points.length} ${labels.span}投入`;

  return <section className="panel stats-chart stats-trend" aria-label="跨周期趋势">
    <header className="stats-chart-heading">
      <h2>{heading}</h2>
      {compare ? <div className="stats-segmented stats-trend-series" role="group" aria-label="趋势指标">
        <button type="button" aria-pressed={actual} onClick={() => setRequestedSeries('actual')}>总实际</button>
        <button type="button" aria-pressed={!actual} onClick={() => setRequestedSeries('expected')}>预计</button>
      </div> : <div className="stats-legend"><span data-series={series}>{seriesLabel}</span></div>}
    </header>
    {actual && <div className="stats-chart-summary">
      <span title="完整且有记录的周期均值"><ChartSpline size={14} aria-hidden />{labels.average} {statsDuration(trend.completeAverageSeconds)}</span>
    </div>}
    <div className="stats-trend-plot">
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 650, height: 204 }}>
        <ComposedChart data={points} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} accessibilityLayer
          aria-label="跨周期趋势" desc={`使用左右方向键查看各周期的${seriesLabel}。`}>
          <CartesianGrid vertical={false} stroke="var(--color-divider)" />
          {incomplete && <ReferenceArea className="stats-trend-incomplete" x1={incomplete.label} x2={incomplete.label}
            y1={0} y2={top * 1.04} fill="var(--color-secondary)" fillOpacity={1} strokeOpacity={0} />}
          <XAxis scale="band" dataKey="label" tickLine={false} tickMargin={2} height={24} stroke="var(--color-border-strong)"
            minTickGap={5} tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} />
          <YAxis width={56} ticks={ticks} domain={[0, top * 1.04]} axisLine={false} tickLine={false}
            tickFormatter={value => value ? `${value / 3600} 小时` : '0'}
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} />
          <Tooltip animationDuration={0} cursor={false} filterNull={false} content={({ active, payload }) => {
            const point = payload?.[0]?.payload as (typeof points)[number] | undefined;
            return active && point ? <div className="panel stats-tooltip" role="status">
              <strong>{point.label} · {point.complete ? '已结束' : '不完整'}</strong>
              <span data-series={series}>{seriesLabel} {statsDuration(point[dataKey])}</span>
            </div> : null;
          }} />
          <Line dataKey={dataKey} name={seriesLabel} stroke={`var(--stats-${series})`} strokeWidth={2}
            dot={{ fill: `var(--stats-${series})`, stroke: 'none', r: 3 }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  </section>;
}
