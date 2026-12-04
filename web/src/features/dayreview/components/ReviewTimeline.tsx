import type { CSSProperties } from 'react';
import { DaySidebar } from '../../dayplan/components/DaySidebar';
import { displayTime } from '../../../lib/business-time';
import type { ActivityTagRefVO } from '../../schedule/types/schedule';
import type { DayReviewVO } from '../types/dayreview';
import type { ExecutionSegmentVO } from '../../execution/types/execution';

export type ReviewSelection = { kind: ExecutionSegmentVO['ownerType']; id: string };

export function ReviewTimeline({ data, selection, select, now }: {
  data: DayReviewVO; selection?: ReviewSelection; select: (selection: ReviewSelection) => void; now: number;
}) {
  const { day, items, unplannedActivities } = data;
  const origin = Date.parse(day.startAt);
  const end = Date.parse(day.endAt);
  const hour = 3_600_000;
  const hours = (end - origin) / hour;
  const pixelsPerHour = 608 / 24;
  const at = (instant: number) => (instant - origin) / (end - origin) * 100;
  const tickOffsets = Array.from({ length: Math.ceil(hours / 4) }, (_, index) => index * 4);
  const midnight = (24 - Number(displayTime(day.startAt, day.zoneId).slice(0, 2))) % 24;
  const hasMidnight = hours === 24 && displayTime(day.startAt, day.zoneId).endsWith(':00') && midnight !== 0;
  if (hasMidnight && !tickOffsets.includes(midnight)) tickOffsets.push(midnight);
  tickOffsets.push(hours);

  function block(key: string, line: 'planned' | 'actual', owner: ReviewSelection, name: string,
    startAt: string, endAt: string | null, tag: ActivityTagRefVO) {
    const start = Date.parse(startAt);
    const finish = endAt == null ? now : Date.parse(endAt);
    const startPercent = at(Math.max(origin, Math.min(end, start)));
    const endPercent = at(Math.min(end, finish));
    const selected = selection?.kind === owner.kind && selection.id === owner.id;
    return <button type="button" key={key} className="review-track-block" data-line={line}
      data-unplanned={owner.kind === 'UNPLANNED_ACTIVITY'}
      data-tone={(tag.colorKey ?? tag.builtinCode)?.toLowerCase()} aria-pressed={selected}
      style={{ '--track-start': `${startPercent}%`, '--track-span': `${Math.max(0, endPercent - startPercent)}%` } as CSSProperties}
      aria-label={`${line === 'planned' ? '计划' : '实际'}：${name}`}
      title={`${displayTime(startAt, day.zoneId)}–${endAt ? displayTime(endAt, day.zoneId) : '计时中'} ${name}`}
      onClick={() => select(owner)} />;
  }

  return <DaySidebar className="panel day-timeline review-timeline" label="复盘时间轴">
    <div className="review-track-heading day-track-label muted"><span>时间</span><span>计划</span><span>实际</span></div>
    <div className="review-lane-labels muted" aria-hidden="true"><span>计划</span><span>实际</span></div>
    <div className="day-track" style={{ '--track-height': `${hours * pixelsPerHour}px` } as CSSProperties}>
      {tickOffsets.map(offset => <span className="day-hour muted" key={offset} data-compact-hidden={(hasMidnight && offset === midnight) || (offset < hours && hours - offset < 3)}
        data-end={offset === hours} data-dense-hidden={offset % 8 !== 0 && offset < hours}
        style={{ '--track-start': `${at(origin + offset * hour)}%` } as CSSProperties}>
        {displayTime(new Date(origin + offset * hour).toISOString(), day.zoneId)}
        {hasMidnight && offset === midnight && <span>次日</span>}
      </span>)}
      <div className="review-track-lane" data-line="planned" />
      <div className="review-track-lane" data-line="actual" />
      {items.map(({ item }) => {
        const owner = { kind: 'PLAN_ITEM', id: item.planItemId } as const;
        return block(item.planItemId, 'planned', owner, item.title, item.timeRange.startAt, item.timeRange.endAt, item.activityTag);
      })}
      {items.flatMap(({ item }) => item.execution.segments
        .filter(segment => !segment.voided && segment.businessDate === day.businessDate).map(segment =>
        block(segment.segmentId, 'actual', { kind: 'PLAN_ITEM', id: item.planItemId }, item.title,
          segment.startedAt, segment.endedAt, item.activityTag)))}
      {unplannedActivities.filter(activity => !activity.voided).flatMap(activity =>
        activity.segments.filter(segment => !segment.voided && segment.businessDate === day.businessDate).map(segment =>
          block(segment.segmentId, 'actual', { kind: 'UNPLANNED_ACTIVITY', id: activity.unplannedActivityId }, activity.name,
            segment.startedAt, segment.endedAt, activity.activityTag)))}
      {day.relation === 'TODAY' && now >= origin && now < end && <>
        <span className="day-hour review-track-now" style={{ '--track-start': `${at(now)}%` } as CSSProperties}>{displayTime(new Date(now).toISOString(), day.zoneId)}</span>
        <span className="review-track-now-line" style={{ '--track-start': `${at(now)}%` } as CSSProperties} />
      </>}
    </div>
  </DaySidebar>;
}
