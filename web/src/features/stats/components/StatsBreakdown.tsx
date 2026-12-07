import { tagColor } from '../../schedule/components/schedulePresentation';
import type { StatsVO } from '../types/stats';
import { statsDuration } from './StatsDuration';

const categoryColors = ['study', 'practice', 'review', 'work', 'planning', 'meal', 'exercise'] as const;
const percentage = (bp: number | null) => (bp == null ? '—' : (Math.round(bp / 10) / 10).toFixed(1) + '%');

export function StatsBreakdown({ data }: { data: StatsVO }) {
  const { breakdown: { totalActualSeconds, plannedActualSeconds, items }, dimension } = data;
  const planned = totalActualSeconds ? (plannedActualSeconds / totalActualSeconds) * 100 : 0;
  const plannedPercent = Math.round(planned);
  let idx = 0;
  const rows = items.map(({ category, actualSeconds, shareBasisPoints }) => ({
    id: category.ref?.id ?? 'unassigned',
    name: category.ref?.name ?? '未归属',
    actualSeconds,
    shareBasisPoints,
    fill: tagColor({
      colorKey: dimension === 'ACTIVITY_TAG' ? category.colorKey : category.kind === 'UNASSIGNED' ? 'free' : categoryColors[idx++ % categoryColors.length],
      builtinCode: null,
    }, true),
  }));
  const maxSeconds = rows.reduce((max, row) => Math.max(max, row.actualSeconds ?? 0), 0);
  const ceiling = Math.max(3600, Math.ceil(maxSeconds / 7200) * 7200);

  return (
    <section className="panel stats-chart" aria-label="分类投入">
      <header className="stats-chart-heading"><h2>分类投入</h2></header>
      <div className="grid min-w-0 gap-2.5 tabular-nums">
        <ul className="m-0 grid list-none gap-[15px] p-0" role="list">
          {rows.map(row => (
            <li key={row.id} className="grid gap-1.5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(44px,max-content)] items-baseline gap-[9px] text-sm">
                <span className="break-anywhere">{row.name}</span>
                <strong className="whitespace-nowrap font-semibold">{statsDuration(row.actualSeconds)}</strong>
                <span className="text-end whitespace-nowrap">{percentage(row.shareBasisPoints)}</span>
              </div>
              <div className="relative h-[18px] before:absolute before:inset-x-0 before:inset-y-[5px] before:rounded-full before:bg-[var(--color-divider)]" aria-hidden="true">
                {row.actualSeconds != null && (
                  <i className="absolute top-1/2 start-0 h-2 min-w-[2px] -translate-y-1/2 rounded-full"
                    style={{ width: `${(100 * row.actualSeconds) / ceiling}%`, backgroundColor: `color-mix(in srgb, ${row.fill} 68%, var(--color-foreground))` }} />
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-3 items-start px-0.5 text-xs text-[var(--color-foreground-soft)]" aria-hidden="true">
          <span>0</span><span className="text-center">{ceiling / 7200} 小时</span><span className="text-end">{ceiling / 3600} 小时</span>
        </div>
      </div>
      <div className="stats-composition">
        <div className="stats-composition-track" aria-hidden><span style={{ width: planned + '%' }} /><span /></div>
        <div className="stats-legend">
          <span data-series="inside">计划内</span><span data-series="outside">计划外</span>
          <small>{plannedPercent}% / {100 - plannedPercent}%</small>
        </div>
      </div>
    </section>
  );
}
