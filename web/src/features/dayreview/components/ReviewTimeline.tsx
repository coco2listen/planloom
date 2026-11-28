import { DaySidebar } from '../../dayplan/components/DaySidebar';
import { displayTime } from '../../dayplan/components/DayFrame';
import type { ActivityTagRefVO } from '../../schedule/types/schedule';
import type { DayReviewVO, PendingCheckVO } from '../types/dayreview';

export type ReviewSelection = { kind: PendingCheckVO['ownerType']; id: string };

export function ReviewTimeline({ data, selection, select, now }: {
  data: DayReviewVO; selection?: ReviewSelection; select: (selection: ReviewSelection) => void; now: number;
}) {
  const { day, items, unplannedActivities } = data;
  const origin = Date.parse(day.startAt);
  const end = Date.parse(day.endAt);
  const hour = 3_600_000;
  const hours = (end - origin) / hour;
  const pixelsPerHour = 608 / 24;
  const at = (instant: number) => Math.round((instant - origin) / hour * pixelsPerHour);
  const tickOffsets = Array.from({ length: Math.ceil(hours / 4) }, (_, index) => index * 4);
  const midnight = (24 - Number(displayTime(day.startAt, day.zoneId).slice(0, 2))) % 24;
  const hasMidnight = hours === 24 && displayTime(day.startAt, day.zoneId).endsWith(':00') && midnight !== 0;
  if (hasMidnight && !tickOffsets.includes(midnight)) tickOffsets.push(midnight);
  tickOffsets.push(hours);

  function block(key: string, line: 'planned' | 'actual', owner: ReviewSelection, name: string,
    startAt: string, endAt: string | null, tag: ActivityTagRefVO) {
    const start = Date.parse(startAt);
    const finish = endAt == null ? now : Date.parse(endAt);
    const startPixel = at(Math.max(origin, start));
    const endPixel = at(Math.min(end, finish));
    const selected = selection?.kind === owner.kind && selection.id === owner.id;
    return <button type="button" key={key} className="review-track-block" data-line={line}
      data-unplanned={owner.kind === 'UNPLANNED_ACTIVITY'}
      data-tone={(tag.colorKey ?? tag.builtinCode)?.toLowerCase()} aria-pressed={selected}
      style={{ top: startPixel + 1, height: Math.max(4, endPixel - startPixel - 2) }}
      aria-label={`${line === 'planned' ? '计划' : '实际'}：${name}`}
      title={`${displayTime(startAt, day.zoneId)}–${endAt ? displayTime(endAt, day.zoneId) : '计时中'} ${name}`}
      onClick={() => select(owner)} />;
  }

  return <DaySidebar className="panel day-timeline review-timeline" label="复盘时间轴">
    <div className="day-track-label muted"><span>时间</span><span>计划</span><span>实际</span></div>
    <div className="day-track" style={{ height: hours * pixelsPerHour }}>
      {tickOffsets.map(offset => <span className="day-hour muted" key={offset} style={{ top: at(origin + offset * hour) }}>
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
        <span className="day-hour review-track-now" style={{ top: at(now) }}>{displayTime(new Date(now).toISOString(), day.zoneId)}</span>
        <span className="review-track-now-line" style={{ top: at(now) }} />
      </>}
    </div>
  </DaySidebar>;
}
