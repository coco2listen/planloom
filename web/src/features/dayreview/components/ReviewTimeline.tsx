import { useEffect, useState, type CSSProperties } from 'react';
import { displayTime } from '../../../lib/business-time';
import type { ActivityTagRefVO } from '../../schedule/types/schedule';
import type { DayReviewVO } from '../types/dayreview';
import type { ExecutionSegmentVO } from '../../execution/types/execution';

export type ReviewSelection = { kind: ExecutionSegmentVO['ownerType']; id: string };

function useNarrowTimeline() {
  const [narrow, setNarrow] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false));
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return narrow;
}

export function ReviewTimeline({ data, selection, select, now }: {
  data: DayReviewVO;
  selection?: ReviewSelection;
  select: (selection: ReviewSelection) => void;
  now: number;
}) {
  const { day, items, unplannedActivities } = data;
  const isNarrow = useNarrowTimeline();
  const origin = Date.parse(day.startAt);
  const end = Date.parse(day.endAt);
  const hour = 3_600_000;
  const hours = Math.max(1, (end - origin) / hour);
  const at = (instant: number) => Math.max(0, Math.min(100, ((instant - origin) / (end - origin)) * 100));

  const step = isNarrow ? 6 : 4;
  const baseTicks: number[] = [];
  for (let h = 0; h < hours; h += step) baseTicks.push(h);
  if (hours - (baseTicks.at(-1) ?? 0) >= step * 0.5) baseTicks.push(hours);

  const midnight = (24 - Number(displayTime(day.startAt, day.zoneId).slice(0, 2))) % 24;
  const hasMidnight = hours === 24 && displayTime(day.startAt, day.zoneId).endsWith(':00') && midnight !== 0;

  const ticks = baseTicks.map((offset) => {
    const isNextDay = hasMidnight && offset >= midnight;
    const isFirstNextDay = hasMidnight && offset >= midnight && (baseTicks.find((t) => t >= midnight) === offset);
    return {
      offset,
      percent: at(origin + offset * hour),
      label: displayTime(new Date(origin + offset * hour).toISOString(), day.zoneId),
      nextDayBadge: !isNarrow && isFirstNextDay && isNextDay,
      isEnd: offset === hours,
      isStart: offset === 0,
    };
  });

  function renderBlock(
    key: string,
    line: 'planned' | 'actual',
    owner: ReviewSelection,
    name: string,
    startAt: string,
    endAt: string | null,
    tag: ActivityTagRefVO,
  ) {
    const start = Date.parse(startAt);
    const finish = endAt == null ? now : Date.parse(endAt);
    const startPercent = at(Math.max(origin, Math.min(end, start)));
    const endPercent = at(Math.min(end, finish));
    const spanPercent = Math.max(0.6, endPercent - startPercent);
    const selected = selection?.kind === owner.kind && selection.id === owner.id;
    const timeRangeLabel = `${displayTime(startAt, day.zoneId)}–${endAt ? displayTime(endAt, day.zoneId) : '计时中'}`;
    return (
      <button
        type="button"
        key={key}
        className="rt1-hit-block"
        data-line={line}
        data-unplanned={owner.kind === 'UNPLANNED_ACTIVITY' || undefined}
        data-tone={(tag.colorKey ?? tag.builtinCode)?.toLowerCase()}
        aria-pressed={selected}
        style={{
          '--rt1-start': `${startPercent}%`,
          '--rt1-span': `${spanPercent}%`,
        } as CSSProperties}
        aria-label={`${line === 'planned' ? '计划' : '实际'}：${name}（${timeRangeLabel}）`}
        title={`${timeRangeLabel} ${name}`}
        onClick={() => select(owner)}
      >
        <span className="rt1-bar-visual" aria-hidden="true" />
      </button>
    );
  }

  return (
    <section className="panel rt1-compare-timeline" aria-label="计划与实际对照时间轴">
      <div className="rt1-header">
        <div className="rt1-legend">
          <span className="rt1-legend-item"><i className="rt1-dot rt1-dot-planned" aria-hidden="true" />计划</span>
          <span className="rt1-legend-item"><i className="rt1-dot rt1-dot-actual" aria-hidden="true" />实际</span>
          <span className="rt1-legend-item"><i className="rt1-dot rt1-dot-unplanned" aria-hidden="true" />计划外</span>
        </div>
      </div>
      <div className="rt1-grid">
        <div className="rt1-ticks-spacer" aria-hidden="true" />
        <div className="rt1-ticks" aria-hidden="true">
          {ticks.map((tick) => (
            <span
              key={tick.offset}
              className="rt1-tick"
              data-start={tick.isStart || undefined}
              data-end={tick.isEnd || undefined}
              style={{ left: `${tick.percent}%` }}
            >
              {tick.nextDayBadge ? `次日 ${tick.label}` : tick.label}
            </span>
          ))}
        </div>

        <span className="rt1-lane-label">计划</span>
        <div className="rt1-lane" data-line="planned">
          {items.map(({ item }) =>
            renderBlock(item.planItemId, 'planned', { kind: 'PLAN_ITEM', id: item.planItemId }, item.title, item.timeRange.startAt, item.timeRange.endAt, item.activityTag),
          )}
          {day.relation === 'TODAY' && now >= origin && now < end && (
            <span className="rt1-now-line" style={{ left: `${at(now)}%` }} aria-hidden="true" />
          )}
        </div>

        <span className="rt1-lane-label">实际</span>
        <div className="rt1-lane" data-line="actual">
          {items.flatMap(({ item }) =>
            item.execution.segments
              .filter((segment) => !segment.voided && segment.businessDate === day.businessDate)
              .map((segment) =>
                renderBlock(segment.segmentId, 'actual', { kind: 'PLAN_ITEM', id: item.planItemId }, item.title, segment.startedAt, segment.endedAt, item.activityTag),
              ),
          )}
          {unplannedActivities
            .filter((activity) => !activity.voided)
            .flatMap((activity) =>
              activity.segments
                .filter((segment) => !segment.voided && segment.businessDate === day.businessDate)
                .map((segment) =>
                  renderBlock(segment.segmentId, 'actual', { kind: 'UNPLANNED_ACTIVITY', id: activity.unplannedActivityId }, activity.name, segment.startedAt, segment.endedAt, activity.activityTag),
                ),
            )}
          {day.relation === 'TODAY' && now >= origin && now < end && (
            <span className="rt1-now-line" style={{ left: `${at(now)}%` }} aria-hidden="true" />
          )}
        </div>
      </div>
    </section>
  );
}
