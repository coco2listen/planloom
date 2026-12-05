import { tagColor } from '../../schedule/components/schedulePresentation';
import type { StatsVO } from '../types/stats';
import { statsDuration } from './StatsDuration';
import './stats-breakdown.css';

const categoryColors = ['study', 'practice', 'review', 'work', 'planning', 'meal', 'exercise'] as const;

function percentage(basisPoints: number | null) {
  return basisPoints == null ? '—' : (Math.round(basisPoints / 10) / 10).toFixed(1) + '%';
}

export function StatsBreakdown({ data }: { data: StatsVO }) {
  const { breakdown, dimension } = data;
  const { totalActualSeconds, plannedActualSeconds, items } = breakdown;
  const planned = totalActualSeconds ? plannedActualSeconds / totalActualSeconds * 100 : 0;
  const plannedPercent = Math.round(planned);
  let categoryIndex = 0;
  const rows = items.map(({ category, actualSeconds, shareBasisPoints }) => ({
    id: category.ref?.id ?? 'unassigned',
    name: category.ref?.name ?? '未归属',
    actualSeconds,
    shareBasisPoints,
    fill: tagColor({
      colorKey: dimension === 'ACTIVITY_TAG' ? category.colorKey
        : category.kind === 'UNASSIGNED' ? 'free' : categoryColors[categoryIndex++ % categoryColors.length],
      builtinCode: null,
    }, true),
  }));

  const maxSeconds = rows.reduce((max, row) => Math.max(max, row.actualSeconds ?? 0), 0);
  const ceiling = Math.max(3600, Math.ceil(maxSeconds / 7200) * 7200);
  const middleLabel = `${ceiling / 7200} 小时`;
  const ceilingLabel = `${ceiling / 3600} 小时`;

  return <section className="panel stats-chart stats-breakdown" aria-label="分类投入">
    <header className="stats-chart-heading"><h2>分类投入</h2></header>
    <div className="stats-category-plot">
      <ul className="stats-category-rows" role="list">
        {rows.map(row => <li key={row.id}>
          <div className="stats-category-caption">
            <span>{row.name}</span>
            <strong>{statsDuration(row.actualSeconds)}</strong>
            <span>{percentage(row.shareBasisPoints)}</span>
          </div>
          <div className="stats-category-track" aria-hidden="true">
            {row.actualSeconds != null && <i
              style={{ width: `${100 * row.actualSeconds / ceiling}%`, backgroundColor: `color-mix(in srgb, ${row.fill} 68%, var(--color-foreground))` }} />}
          </div>
        </li>)}
      </ul>
      <div className="stats-category-axis" aria-hidden="true">
        <span>0</span><span>{middleLabel}</span><span>{ceilingLabel}</span>
      </div>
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
  </section>;
}
