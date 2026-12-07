import type { CSSProperties } from 'react';
import { displayTime } from '../../../lib/business-time';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import type { ActivityTagRefVO } from '../../schedule/types/schedule';
import type { DayReviewVO } from '../types/dayreview';
import type { ExecutionSegmentVO } from '../../execution/types/execution';

export type ReviewSelection = { kind: ExecutionSegmentVO['ownerType']; id: string };

export function ReviewTimeline({ data, selection, select, now }: {
  data: DayReviewVO; selection?: ReviewSelection; select: (selection: ReviewSelection) => void; now: number;
}) {
  const { day, items, unplannedActivities } = data;
  const isNarrow = useMediaQuery('(max-width: 767px)');
  const origin = Date.parse(day.startAt), end = Date.parse(day.endAt), hour = 3_600_000;
  const hours = Math.max(1, (end - origin) / hour);
  const at = (instant: number) => Math.max(0, Math.min(100, ((instant - origin) / (end - origin)) * 100));

  const step = isNarrow ? 6 : 4;
  const baseTicks: number[] = [];
  for (let h = 0; h < hours; h += step) baseTicks.push(h);
  if (hours - (baseTicks.at(-1) ?? 0) >= step * 0.5) baseTicks.push(hours);

  const midnight = (24 - Number(displayTime(day.startAt, day.zoneId).slice(0, 2))) % 24;
  const hasMidnight = hours === 24 && displayTime(day.startAt, day.zoneId).endsWith(':00') && midnight !== 0;
  const ticks = baseTicks.map(offset => ({
    offset, percent: at(origin + offset * hour),
    label: displayTime(new Date(origin + offset * hour).toISOString(), day.zoneId),
    nextDayBadge: !isNarrow && hasMidnight && offset >= midnight && baseTicks.find(t => t >= midnight) === offset,
    isEnd: offset === hours, isStart: offset === 0,
  }));
  const showNow = day.relation === 'TODAY' && now >= origin && now < end;
  const nowLine = showNow && <span className="rt1-now-line" style={{ left: `${at(now)}%` }} aria-hidden="true" />;

  function renderBlock(key: string, line: 'planned' | 'actual', owner: ReviewSelection, name: string, startAt: string, endAt: string | null, tag: ActivityTagRefVO) {
    const startPercent = at(Math.max(origin, Math.min(end, Date.parse(startAt))));
    const endPercent = at(Math.min(end, endAt == null ? now : Date.parse(endAt)));
    const timeRangeLabel = `${displayTime(startAt, day.zoneId)}–${endAt ? displayTime(endAt, day.zoneId) : '计时中'}`;
    return <button type="button" key={key} className="rt1-hit-block" data-line={line}
      data-unplanned={owner.kind === 'UNPLANNED_ACTIVITY' || undefined}
      data-tone={(tag.colorKey ?? tag.builtinCode)?.toLowerCase()}
      aria-pressed={selection?.kind === owner.kind && selection.id === owner.id}
      style={{ '--rt1-start': `${startPercent}%`, '--rt1-span': `${Math.max(0.6, endPercent - startPercent)}%` } as CSSProperties}
      aria-label={`${line === 'planned' ? '计划' : '实际'}：${name}（${timeRangeLabel}）`}
      title={`${timeRangeLabel} ${name}`} onClick={() => select(owner)}>
      <span className="rt1-bar-visual" aria-hidden="true" />
    </button>;
  }

  return <section className="panel rt1-compare-timeline" aria-label="计划与实际对照时间轴">
    <div className="rt1-header"><div className="rt1-legend">
      <span className="rt1-legend-item"><i className="rt1-dot rt1-dot-planned" aria-hidden="true" />计划</span>
      <span className="rt1-legend-item"><i className="rt1-dot rt1-dot-actual" aria-hidden="true" />实际</span>
      <span className="rt1-legend-item"><i className="rt1-dot rt1-dot-unplanned" aria-hidden="true" />计划外</span>
    </div></div>
    <div className="rt1-grid">
      <div className="rt1-ticks-spacer" aria-hidden="true" />
      <div className="rt1-ticks" aria-hidden="true">
        {ticks.map(t => <span key={t.offset} className="rt1-tick" data-start={t.isStart || undefined} data-end={t.isEnd || undefined}
          style={{ left: `${t.percent}%` }}>{t.nextDayBadge ? `次日 ${t.label}` : t.label}</span>)}
      </div>
      <span className="rt1-lane-label">计划</span>
      <div className="rt1-lane" data-line="planned">
        {items.map(({ item }) => renderBlock(item.planItemId, 'planned', { kind: 'PLAN_ITEM', id: item.planItemId }, item.title, item.timeRange.startAt, item.timeRange.endAt, item.activityTag))}
        {nowLine}
      </div>
      <span className="rt1-lane-label">实际</span>
      <div className="rt1-lane" data-line="actual">
        {items.flatMap(({ item }) => item.execution.segments.filter(s => !s.voided && s.businessDate === day.businessDate)
          .map(s => renderBlock(s.segmentId, 'actual', { kind: 'PLAN_ITEM', id: item.planItemId }, item.title, s.startedAt, s.endedAt, item.activityTag)))}
        {unplannedActivities.filter(a => !a.voided).flatMap(a => a.segments.filter(s => !s.voided && s.businessDate === day.businessDate)
          .map(s => renderBlock(s.segmentId, 'actual', { kind: 'UNPLANNED_ACTIVITY', id: a.unplannedActivityId }, a.name, s.startedAt, s.endedAt, a.activityTag)))}
        {nowLine}
      </div>
    </div>
  </section>;
}
