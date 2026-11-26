import { ChartSpline, Clock3 } from 'lucide-react';
import { CartesianGrid, ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { StatsPeriod, StatsVO } from '../types/stats';
import { shortStatsDate, statsDuration } from './StatsDuration';

const trendLabels = {
  DAY: { span: '天', average: '完整日均', completed: '按天汇总；所选业务日已经结束。',
    incomplete: '按天汇总；今天尚未结束，标记为不完整；日均只计完整且有记录的业务日。' },
  WEEK: { span: '周', average: '周均', completed: '按周汇总；周从周一开始，均已结束。',
    incomplete: '按周汇总；周从周一开始，本周尚未结束，标记为不完整；周均只计完整且有记录的周。' },
  MONTH: { span: '个月', average: '完整月均', completed: '按月汇总；月均只计完整且有记录的月份。',
    incomplete: '月尚未结束，标记为不完整；月均只计完整月份。' },
};

function periodLabel(date: string, period: StatsPeriod) {
  return period === 'MONTH' ? `${Number(date.slice(5, 7))}月` : shortStatsDate(date);
}

export function StatsTrend({ data }: { data: StatsVO }) {
  const { period, range, trend } = data;
  const labels = trendLabels[period];
  const points = trend.points.map(point => ({
    ...point,
    label: periodLabel(point.startDate, period),
    expected: point.plannedMinutes == null ? null : point.plannedMinutes * 60,
  }));
  const incomplete = points.find(point => !point.complete);
  const peak = trend.peak;
  const empty = points.every(point => point.actualSeconds == null && point.plannedMinutes == null);
  const durationHours = Math.max(0, ...points.map(point => Math.max(point.actualSeconds ?? 0, point.expected ?? 0))) / 3600;
  const tickHours = [1, 2, 4, 6, 12, 24, 48, 96, 192].find(hours => hours * 4 >= durationHours)
    ?? Math.ceil(durationHours / 4);
  const ticks = Array.from({ length: 5 }, (_, index) => index * tickHours * 3600);
  const top = ticks[4];
  const heading = `近 ${points.length} ${labels.span}投入`;
  const note = range.complete ? labels.completed
    : (period === 'MONTH' ? `${Number(range.startDate.slice(5, 7))} ` : '') + labels.incomplete;

  return <section className="panel stats-chart stats-trend" aria-label="跨周期趋势">
    <header className="stats-chart-heading">
      <h2>{heading}</h2>
      {!empty && <div className="stats-legend"><span data-series="inside">实际</span><span data-series="expected">预计</span></div>}
    </header>
    {!empty && <div className="stats-chart-summary">
      <span title="完整且有记录的周期均值"><ChartSpline size={14} aria-hidden />{labels.average} {statsDuration(trend.completeAverageSeconds)}</span>
      {peak && <span><Clock3 size={14} aria-hidden />最高 {periodLabel(peak.startDate, period)} {statsDuration(peak.actualSeconds)}</span>}
    </div>}
    <div className="stats-trend-plot">
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 650, height: 204 }}>
        <ComposedChart data={points} margin={{ top: 2, right: 0, bottom: 0, left: 0 }} accessibilityLayer
          aria-label="跨周期趋势" desc="使用左右方向键查看各周期的实际投入与预计。">
          <CartesianGrid vertical={false} stroke="var(--color-divider)" />
          {incomplete && <ReferenceArea className="stats-trend-incomplete" x1={incomplete.label} x2={incomplete.label}
            y1={0} y2={top} fill="var(--color-secondary)" fillOpacity={1} strokeOpacity={0} />}
          <XAxis scale="band" dataKey="label" tickLine={false} tickMargin={2} height={24} stroke="var(--color-border-strong)"
            minTickGap={5} tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} />
          <YAxis width={56} ticks={ticks} domain={[0, top]} axisLine={false} tickLine={false}
            tickFormatter={value => value ? `${value / 3600} 小时` : '0'}
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} />
          {!empty && <Tooltip animationDuration={0} cursor={false} filterNull={false} content={({ active, payload }) => {
            const point = payload?.[0]?.payload as (typeof points)[number] | undefined;
            return active && point ? <div className="panel stats-tooltip" role="status">
              <strong>{point.label} · {point.complete ? '已结束' : '不完整'}</strong>
              <span>实际 {statsDuration(point.actualSeconds)}</span>
              <span>预计 {statsDuration(point.expected)}</span>
            </div> : null;
          }} />}
          <Line dataKey="actualSeconds" name="实际" stroke="var(--color-label-practice-accent)" strokeOpacity={0.7}
            strokeWidth={2.5} dot={{ fill: 'var(--color-label-practice-accent)', fillOpacity: 0.8, stroke: 'none', r: 3 }}
            isAnimationActive={false} />
          <Line dataKey="expected" name="预计" stroke="var(--color-label-free-accent)" strokeOpacity={0.65}
            strokeWidth={1.5} strokeDasharray="7 5" dot={{ fill: 'var(--color-card)', stroke: 'var(--color-label-free-accent)', r: 2.25 }}
            isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
      {empty && <div className="stats-chart-empty"><ChartSpline size={24} aria-hidden />还没有可比较的周期</div>}
    </div>
    <small>{note}</small>
  </section>;
}
