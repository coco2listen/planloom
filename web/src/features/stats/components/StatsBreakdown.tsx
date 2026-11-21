import { ChartSpline, Info } from 'lucide-react';
import { Pie, PieChart } from 'recharts';
import { tagColor } from '../../schedule/components/schedulePresentation';
import type { StatsVO } from '../types/stats';
import { statsDuration } from './StatsDuration';

const goalColors = ['study', 'practice', 'review', 'work', 'planning', 'meal', 'exercise'] as const;

function percentage(basisPoints: number | null) {
  return basisPoints == null ? '—' : (Math.round(basisPoints / 10) / 10).toFixed(1) + '%';
}

export function StatsBreakdown({ data }: { data: StatsVO }) {
  const { breakdown, dimension, filter } = data;
  const { totalActualSeconds, plannedActualSeconds, overlapSeconds, items } = breakdown;
  const goal = dimension === 'GOAL';
  const label = filter.kind === 'ALL' ? (goal ? '按目标' : '按活动类别')
    : goal ? '全部目标 · 不受范围筛选影响' : '全部类别 · 不受范围筛选影响';
  const planned = totalActualSeconds ? plannedActualSeconds / totalActualSeconds * 100 : 0;
  const plannedPercent = Math.round(planned);
  let goalIndex = 0;
  const rows = items.map(({ category, actualSeconds, shareBasisPoints }) => ({
    id: category.ref?.id ?? 'unassigned',
    name: category.ref?.name ?? '未归属',
    actualSeconds,
    shareBasisPoints,
    fill: tagColor({
      colorKey: goal ? category.kind === 'UNASSIGNED' ? 'free' : goalColors[goalIndex++ % goalColors.length]
        : category.colorKey,
      builtinCode: null,
    }, true),
  }));
  const overlapShare = rows.reduce((sum, row) => sum + Math.round((row.shareBasisPoints ?? 0) / 10), 0) / 10;

  return <section className="panel stats-chart stats-breakdown" aria-label="分类投入">
    <header className="stats-chart-heading"><h2>分类投入</h2><small>{label}</small></header>
    {items.length > 0 ? <>
      <div className="stats-breakdown-body">
        <div className="stats-donut" aria-label="各分类实际投入构成">
          <PieChart width={168} height={168} accessibilityLayer={false} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <Pie data={rows} dataKey="actualSeconds" nameKey="name" cx={84} cy={84} innerRadius={48} outerRadius={72}
              startAngle={90} endAngle={-270} paddingAngle={1.4} stroke="none" opacity={0.55} isAnimationActive={false} />
          </PieChart>
          <div className="stats-donut-center"><strong>{statsDuration(totalActualSeconds)}</strong><small>总实际投入</small></div>
        </div>
        <ul className="stats-breakdown-list">
          {rows.map(row => <li key={row.id}>
            <i style={{ backgroundColor: row.fill }} aria-hidden />
            <span>{row.name}</span><strong>{statsDuration(row.actualSeconds)}</strong>
            <small>{percentage(row.shareBasisPoints)}</small>
          </li>)}
        </ul>
      </div>
      <div className="stats-composition">
        <div className="stats-composition-track" aria-hidden>
          <span style={{ width: planned + '%' }} /><span />
        </div>
        <div className="stats-legend">
          <span data-series="inside">计划内</span><span data-series="outside">计划外</span>
          <small>{plannedPercent}% / {100 - plannedPercent}%</small>
        </div>
      </div>
      {overlapSeconds > 0 && <p className="stats-overlap"><Info size={16} aria-hidden />
        <span>共享投入 {statsDuration(overlapSeconds)}。部分执行时段同时计入多个目标，各目标合计占比 {overlapShare.toFixed(1)}%。</span></p>}
    </> : <p className="stats-breakdown-empty"><ChartSpline size={24} aria-hidden />本期还没有分类投入</p>}
    <small>{goal
      ? '按执行时段发生时的目标归属统计。环形图按各目标投入之和显示构成；占比是占总实际投入的比例，共享任务同时计入多个目标时合计可超过 100%。'
      : '按计划项与计划外活动的活动标签统计；每段投入只属于一个类别，环形图构成与占比一致。'}</small>
  </section>;
}
