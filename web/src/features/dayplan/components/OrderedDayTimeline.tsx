import { ChevronDown, Plus } from 'lucide-react';
import { useState, type KeyboardEventHandler, type ReactNode } from 'react';
import type { TimeRange } from '../../../types/business-time';
import type { UnplannedActivityVO } from '../../execution/types/execution';
import type { DayPlanItemVO, FreeSlotVO, ScheduleTrackSegmentVO } from '../types/dayplan';
import { displayDuration, displayTimelineRange } from '../../../lib/business-time';
import './ordered-day.css';

export type ScheduleEntry = {
  kind: 'fixed';
  range: TimeRange;
  slot: ScheduleTrackSegmentVO;
  continuedUntil: string | null;
  activity?: UnplannedActivityVO;
  previousSchedule?: boolean;
};

type TimelineEntry =
  | { kind: 'task'; range: TimeRange; item: DayPlanItemVO }
  | ScheduleEntry
  | { kind: 'free'; range: TimeRange; slots: FreeSlotVO[] };

function coversRange(outer: TimeRange, inner: TimeRange) {
  return Date.parse(outer.startAt) <= Date.parse(inner.startAt) && Date.parse(outer.endAt) >= Date.parse(inner.endAt);
}

export function isFixedPlanItem(item: DayPlanItemVO, schedule: ScheduleTrackSegmentVO[]) {
  return item.kind === 'LIFE' && !item.allowedActions.includes('EDIT_TIME_RANGE')
    && !item.blockedActions.some(action => action.reason === 'PLAN_ITEM_TIME_RANGE_LOCKED')
    && schedule.some(slot => slot.fixedOccupation
      && slot.activityTag.activityTagId === item.activityTag.activityTagId && coversRange(slot.timeRange, item.timeRange));
}

export function isScheduleCard(entry: ScheduleEntry) {
  return entry.slot.activityTag.builtinCode !== 'SLEEP';
}

export function scheduleEntryKey(tagId: string, range: TimeRange) {
  return [tagId, Date.parse(range.startAt), Date.parse(range.endAt)].join(':');
}

function uncoveredSchedule(slot: ScheduleTrackSegmentVO, lifeItems: DayPlanItemVO[]): ScheduleEntry[] {
  const { startAt, endAt } = slot.timeRange;
  const first = Date.parse(startAt);
  const end = Date.parse(endAt);
  const covered = lifeItems.filter(item => item.activityTag.activityTagId === slot.activityTag.activityTagId
    && Date.parse(item.timeRange.startAt) < end && Date.parse(item.timeRange.endAt) > first);
  const remaining: ScheduleEntry[] = [];
  let start = startAt;
  function add(until: string, continuedUntil: string | null) {
    remaining.push({ kind: 'fixed', range: { startAt: start, endAt: until }, continuedUntil,
      slot: start === startAt ? slot : { ...slot, continuedFrom: null } });
  }
  for (const { timeRange } of covered) {
    if (Date.parse(timeRange.endAt) <= Date.parse(start)) continue;
    if (Date.parse(timeRange.startAt) > Date.parse(start)) add(timeRange.startAt, null);
    if (Date.parse(timeRange.endAt) >= end) return remaining;
    start = timeRange.endAt;
  }
  add(endAt, slot.continuesUntil);
  return remaining;
}

export function dayTimelineEntries(items: DayPlanItemVO[], schedule: ScheduleTrackSegmentVO[], free: FreeSlotVO[],
  scheduleActivities: UnplannedActivityVO[] = []) {
  const entries: TimelineEntry[] = items.map(item => ({ kind: 'task', range: item.timeRange, item }));
  const lifeItems = items.filter(item => item.kind === 'LIFE')
    .sort((a, b) => Date.parse(a.timeRange.startAt) - Date.parse(b.timeRange.startAt));
  for (const slot of schedule) {
    if (!slot.fixedOccupation && slot.activityTag.category === 'TASK') continue;
    entries.push(...uncoveredSchedule(slot, lifeItems));
  }
  for (const slot of free) entries.push({ kind: 'free', range: slot, slots: [slot] });
  entries.sort((first, second) => Date.parse(first.range.startAt) - Date.parse(second.range.startAt));
  const groups: TimelineEntry[] = [];
  for (const entry of entries) {
    const previous = groups.at(-1);
    const adjacent = previous && Date.parse(previous.range.endAt) === Date.parse(entry.range.startAt);
    if (adjacent && entry.kind === 'free' && previous.kind === 'free') {
      previous.range = { ...previous.range, endAt: entry.range.endAt };
      previous.slots.push(...entry.slots);
    } else if (adjacent && entry.kind === 'fixed' && previous.kind === 'fixed'
      && previous.slot.activityTag.activityTagId === entry.slot.activityTag.activityTagId
      && previous.slot.fixedOccupation === entry.slot.fixedOccupation) {
      previous.range = { ...previous.range, endAt: entry.range.endAt };
      previous.continuedUntil = entry.continuedUntil;
    } else {
      groups.push(entry);
    }
  }
  const byRange = new Map<string, ScheduleEntry>();
  for (const entry of groups) {
    if (entry.kind === 'fixed') byRange.set(scheduleEntryKey(entry.slot.activityTag.activityTagId, entry.range), entry);
  }
  for (const activity of scheduleActivities) {
    const range = activity.scheduleTimeRange;
    if (!range) continue;
    const current = byRange.get(scheduleEntryKey(activity.activityTag.activityTagId, range));
    if (current) current.activity = activity;
    else groups.push({
      kind: 'fixed', activity, range, previousSchedule: true, continuedUntil: null,
      slot: { activityTag: activity.activityTag, timeRange: range, fixedOccupation: false, continuedFrom: null, continuesUntil: null },
    });
  }
  return groups.sort((first, second) => Date.parse(first.range.startAt) - Date.parse(second.range.startAt));
}

function FreeSlotAggregateBand({ range, slots, zone, createInSlot }: {
  range: TimeRange;
  slots: FreeSlotVO[];
  zone: string;
  createInSlot?: (slot: FreeSlotVO) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const totalSeconds = Math.max(0, Math.floor((Date.parse(range.endAt) - Date.parse(range.startAt)) / 1000));
  const durationLabel = displayDuration(totalSeconds).replace(/(小时 \d+)分钟$/, '$1分');
  const rangeLabel = displayTimelineRange(range, zone);
  const firstSlot = slots[0];
  const mergedSlot: FreeSlotVO = {
    startAt: new Date(Math.ceil(Date.parse(range.startAt) / 60_000) * 60_000).toISOString(),
    endAt: new Date(Math.floor(Date.parse(range.endAt) / 60_000) * 60_000).toISOString(),
    activityTag: firstSlot?.activityTag ?? null,
  };
  const creatable = !!createInSlot && Date.parse(mergedSlot.startAt) < Date.parse(mergedSlot.endAt);

  return <div className="fs1-free-band">
    <div className="fs1-free-summary">
      <div className="fs1-free-meta">
        <time dateTime={range.startAt} className="fs1-free-range">{rangeLabel}</time>
        <span className="fs1-free-capacity">空闲 {durationLabel}</span>
      </div>
      <div className="fs1-free-actions">
        {slots.length > 1 && (
          <button
            type="button"
            className="fs1-expand-btn"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? '收起' : `展开 ${slots.length} 段`}
            <ChevronDown size={13} aria-hidden className={expanded ? 'rotate-180 transition-transform' : 'transition-transform'} />
          </button>
        )}
        {creatable && (
          <button
            type="button"
            className="fs1-arrange-btn"
            aria-label={`在 ${rangeLabel} 空档安排计划`}
            onClick={() => createInSlot?.(mergedSlot)}
          >
            <Plus size={13} aria-hidden />安排
          </button>
        )}
      </div>
    </div>
    {slots.length > 1 && (
      <div className="md1-disclosure" data-open={expanded}>
        <div className="md1-disclosure-inner">
          <div className="fs1-subslots">
            {slots.map((slot) => {
              const start = Math.ceil(Date.parse(slot.startAt) / 60_000) * 60_000;
              const end = Math.floor(Date.parse(slot.endAt) / 60_000) * 60_000;
              const subRange = displayTimelineRange(slot, zone);
              const subCreatable = !!createInSlot && start < end;
              return (
                <button
                  type="button"
                  key={slot.startAt}
                  className="fs1-subslot-chip"
                  disabled={!subCreatable}
                  aria-label={`空时段 ${subRange}`}
                  onClick={() => createInSlot?.({ ...slot, startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString() })}
                >
                  {subCreatable && <Plus size={12} aria-hidden />}
                  <time dateTime={slot.startAt}>{subRange}</time>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    )}
  </div>;
}

export function OrderedDayTimeline({ entries, zone, selectedId, selectedScheduleId, runningOwnerId, createInSlot, select, selectSchedule, renderItem, renderSchedule, onKeyDown }: {
  entries: TimelineEntry[];
  zone: string;
  selectedId?: string;
  selectedScheduleId?: string;
  runningOwnerId?: string;
  createInSlot?: (slot: FreeSlotVO) => void;
  select: (id: string) => void;
  selectSchedule?: (id: string, trigger: HTMLButtonElement) => void;
  renderItem?: (item: DayPlanItemVO) => ReactNode;
  renderSchedule?: (entry: ScheduleEntry) => ReactNode;
  onKeyDown?: KeyboardEventHandler<HTMLElement>;
}) {
  return <aside aria-label="业务日期时间轴" onKeyDown={onKeyDown}>
    <ol className="day-ordered-timeline" data-slot="timeline" role="list">
      {entries.map(entry => {
        const item = entry.kind === 'task' ? entry.item : undefined;
        const tag = entry.kind === 'fixed' ? entry.slot.activityTag : item?.activityTag;
        const scheduleId = entry.kind === 'fixed' ? scheduleEntryKey(entry.slot.activityTag.activityTagId, entry.range) : undefined;
        const selected = Boolean((item && item.planItemId === selectedId) || (scheduleId && scheduleId === selectedScheduleId));
        const completed = item?.execution.status === 'COMPLETED';
        const isRunning = Boolean(
          runningOwnerId && (
            (item && item.planItemId === runningOwnerId) ||
            (entry.kind === 'fixed' && entry.activity?.unplannedActivityId === runningOwnerId)
          )
        );
        return <li key={item?.planItemId ?? scheduleId ?? `${entry.kind}-${entry.range.startAt}`}
          data-slot="timeline-item" data-kind={entry.kind} data-current={selected || isRunning || undefined}
          data-running={isRunning || undefined}
          data-task-completed={completed || undefined} data-tone={(tag?.colorKey ?? tag?.builtinCode)?.toLowerCase()}>
          <span data-slot="timeline-separator" aria-hidden="true" />
          <span data-slot="timeline-indicator" aria-hidden="true" />
          {item && (renderItem ? renderItem(item) :
            <div className="day-timeline-entry"><button type="button" id={`day-track-item-${item.planItemId}`} className="day-timeline-activity"
              aria-pressed={selected} onClick={() => select(item.planItemId)}>
              <time dateTime={item.timeRange.startAt}>{displayTimelineRange(item.timeRange, zone)}</time>
              <span className="day-timeline-title">{item.title}</span>
              {isRunning && <span className="day-timeline-running-pill">计时中</span>}
              {completed && <span className="day-timeline-status">已完成</span>}
            </button></div>)}
          {entry.kind === 'fixed' && (renderSchedule && isScheduleCard(entry) ? renderSchedule(entry) :
            <div className="day-timeline-entry">{selectSchedule && scheduleId && isScheduleCard(entry)
              ? <button type="button" className="day-timeline-activity day-timeline-fixed" aria-pressed={selected}
                onClick={event => selectSchedule(scheduleId, event.currentTarget)}>
                <time dateTime={entry.range.startAt}>{displayTimelineRange(entry.range, zone)}</time>
                <span className="day-timeline-fixed-title">{entry.previousSchedule ? entry.activity?.name : entry.slot.activityTag.name}</span>
                {isRunning && <span className="day-timeline-running-pill">计时中</span>}
                {entry.previousSchedule && <span className="day-timeline-continuation">原作息时段</span>}
                {entry.slot.continuedFrom && <span className="day-timeline-continuation">自前一天 {entry.slot.continuedFrom}</span>}
                {entry.continuedUntil && <span className="day-timeline-continuation">延续至次日 {entry.continuedUntil}</span>}
              </button> : <div className="day-timeline-activity day-timeline-fixed"
            title={`${displayTimelineRange(entry.range, zone)} ${entry.slot.activityTag.name}${entry.slot.fixedOccupation ? ' · 固定占用' : ''}`}>
            <time dateTime={entry.range.startAt}>{displayTimelineRange(entry.range, zone)}</time>
            <span className="day-timeline-fixed-title">{entry.slot.activityTag.name}</span>
            {entry.slot.continuedFrom && <span className="day-timeline-continuation">自前一天 {entry.slot.continuedFrom}</span>}
            {entry.continuedUntil && <span className="day-timeline-continuation">延续至次日 {entry.continuedUntil}</span>}
          </div>}</div>)}
          {entry.kind === 'free' && <div className="day-timeline-entry day-timeline-free-wrap">
            <FreeSlotAggregateBand range={entry.range} slots={entry.slots} zone={zone} createInSlot={createInSlot} />
          </div>}
        </li>;
      })}
    </ol>
  </aside>;
}
