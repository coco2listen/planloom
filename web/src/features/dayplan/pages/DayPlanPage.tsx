import { Tabs } from 'radix-ui';
import { DayNotesSection } from '../../dayreview/components/DayNotesSection';
import { useServiceUnavailable } from '../../../app/service-health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Hourglass, Lock, TimerOff, TriangleAlert, X } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { TimeRange } from '../../../types/business-time';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '../../../components/ui/dialog';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import * as api from '../api/dayplan';
import { reviewRoundAnchor } from '../../repetition/components/ReviewRoundDetails';
import type { DayPlanItemVO, FreeSlotVO } from '../types/dayplan';
import type { ExecutionSegmentVO } from '../../execution/types/execution';
import { ExecutionDetails, ScheduleActivityDetails, stopTimerAction, TimerButtons } from '../../execution/components/ExecutionDetails';
import { DayDialog, errorMessage, RangeFields, readRange } from '../components/DayDialog';
import { ExceptionEditor } from '../components/ExceptionEditor';
import { BreakTimer } from '../components/BreakTimer';
import { DateBar } from '../components/DayFrame';
import { displayDuration, displayRange, formatLocal } from '../../../lib/business-time';
import { dayTimelineEntries, isFixedPlanItem, isScheduleCard, OrderedDayTimeline, scheduleEntryKey, type ScheduleEntry } from '../components/OrderedDayTimeline';
import { PlanItemFields } from '../components/PlanItemFields';
import { SchedulingConflicts } from '../components/SchedulingConflicts';
import { useDay } from '../hooks/useDay';
import { useDayReturn } from '../hooks/useDayTaskReturn';
import { useExecutionCommands } from '../../execution/hooks/useExecutionCommands';
import './day-plan.css';

declare module '@tanstack/react-router' { interface HistoryState { focusDayHeading?: boolean } }

type Selection = { kind: 'PLAN_ITEM' | 'SCHEDULE_ACTIVITY' | 'UNPLANNED_ACTIVITY'; id: string };
type PlanView = { itemId: string; scroll: number; neighborIds?: string[] };

const itemBtn = (prefix: string, id: string) => document.getElementById(`${prefix}-${id}`)?.querySelector<HTMLButtonElement>('.day-item-title');
const scheduleOwner = ({ slot, range, activity, previousSchedule }: ScheduleEntry) => ({
  activityTagId: slot.activityTag.activityTagId, name: previousSchedule && activity ? activity.name : slot.activityTag.name, range,
});
const neighborsOf = (items: DayPlanItemVO[], item: DayPlanItemVO) => {
  const i = items.indexOf(item);
  return [items[i + 1], items[i - 1]].flatMap(c => (c ? [c.planItemId] : []));
};
const focusable = (el: HTMLElement | null | undefined): el is HTMLElement =>
  !!el?.isConnected && el !== document.body && !el.matches(':disabled') && el.getClientRects().length > 0;
const elapsedSecs = (segs: ExecutionSegmentVO[], now: number) => {
  const valid = segs.filter(s => !s.voided);
  return valid.length ? Math.floor(valid.reduce((sum, s) => sum + Math.max(0, (s.endedAt ? Date.parse(s.endedAt) : now) - Date.parse(s.startedAt)), 0) / 1000) : null;
};

function PlanCardTime({ range, zone, minutes }: { range: TimeRange; zone: string; minutes: number }) {
  const start = formatLocal(range.startAt, zone), end = formatLocal(range.endAt, zone);
  const overnight = start.slice(0, 10) !== end.slice(0, 10);
  const endClock = <time dateTime={range.endAt}>{end.slice(11)}</time>;
  return (
    <div className="day-plan-time">
      <span data-overnight={overnight || undefined} className={overnight ? 'inline whitespace-normal' : undefined}>
        <time dateTime={range.startAt}>{start.slice(11)}</time>–{overnight ? <><wbr /><span className="whitespace-nowrap">次日 {endClock}</span></> : endClock}
      </span>
      <span className="day-plan-minutes">{displayDuration(minutes * 60)}</span>
    </div>
  );
}

function LiveReading({ seconds, active, timeUsed, timePassed, completed }: {
  seconds: number | null; active?: boolean; timeUsed?: boolean; timePassed?: boolean; completed?: boolean;
}) {
  const elapsed = !active && seconds != null && seconds > 0;
  const overrun = !completed && (timeUsed || timePassed);
  if (!elapsed && !overrun) return null;
  const label = timeUsed ? '本项时长已用完' : '计划时段已过';
  const OverrunIcon = timeUsed ? Hourglass : TimerOff;
  return <span className="day-live-reading">
    {elapsed && <span title="累计投入" className="day-logged-time">{displayDuration(seconds)}</span>}
    {overrun && <OverrunIcon size={14} role="img" aria-label={label}><title>{label}</title></OverrunIcon>}
  </span>;
}

export function DayPlanPage({ date }: { date: string }) {
  const disconnected = useServiceUnavailable();
  const router = useRouter();
  const focusHeading = useLocation({ select: l => l.state.focusDayHeading });
  const heading = useRef<HTMLHeadingElement>(null), planItemsHeading = useRef<HTMLHeadingElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null), taskLink = useRef<HTMLAnchorElement>(null);
  const drawerReturn = useRef<HTMLElement | null>(null), drawerTitle = useRef<HTMLHeadingElement>(null), drawerContent = useRef<HTMLDivElement>(null);

  const { plan, tags, refresh } = useDay(date);
  const timerDate = plan.data?.runningTimer?.businessDate ?? date;
  const timerOrigin = api.useGetDayPlan(timerDate, { enabled: timerDate !== date });
  const { returned: returnView, remember: rememberPlan, pending: restorePending } = useDayReturn<PlanView>(
    `planloom:day:view:${date}`, Boolean(plan.data), (): HTMLElement | null | undefined => {
      if (!returnItem) showDrawer();
      if (document.activeElement !== document.body && document.activeElement !== taskLink.current) return;
      return (returnItem ? taskLink.current : nearbyItem && itemBtn('plan-item', nearbyItem.planItemId)) ?? heading.current;
    },
  );

  const [selection, setSelection] = useState<Selection | undefined>(() => returnView ? { kind: 'PLAN_ITEM', id: returnView.itemId } : undefined);
  const [inspectorTab, setInspectorTab] = useState<'detail' | 'notes'>('detail');
  const [tabDir, setTabDir] = useState<'forward' | 'backward' | 'none'>('none');
  const [drawer, setDrawer] = useState(Boolean(returnView));
  const currentDrawer = useRef(drawer);
  const isDesktop = useMediaQuery('(min-width: 960px)');
  const [adjustSchedule, setAdjustSchedule] = useState<{ id: string; phase: 'open' | 'closing' | 'saved' }>();
  const { forms, pending: commandPending, openForm, closeForm, run, correctTimer, correctReminder, timerReadPending, timerReadError } =
    useExecutionCommands(refresh, async () => (await plan.refetch({ throwOnError: true })).data);

  const data = plan.data;
  const ticking = Boolean(data?.runningTimer);
  const [timerTickAt, setTimerTickAt] = useState(0);
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setTimerTickAt(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);

  const focusDecisionHeading = useEffectEvent(() => {
    heading.current?.focus({ preventScroll: true });
    router.history.replace(router.state.location.href, { ...router.state.location.state, focusDayHeading: undefined });
  });
  useEffect(() => { if (data && focusHeading) focusDecisionHeading(); }, [data, focusHeading]);

  const returnItem = returnView && data?.items.find(i => i.planItemId === returnView.itemId);
  const nearbyItem = returnView?.neighborIds?.map(id => data?.items.find(i => i.planItemId === id)).find(Boolean);

  function showDrawer(next = false) { currentDrawer.current = next; setDrawer(next); }
  useEffect(() => { if (isDesktop && drawer) showDrawer(); }, [drawer, isDesktop]);

  function focusDrawer() {
    const t = restorePending.current && taskLink.current ? taskLink.current : drawerTitle.current;
    (t ?? drawerContent.current)?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (drawer && drawerContent.current && (document.activeElement === drawerContent.current || !drawerContent.current.contains(document.activeElement))) focusDrawer();
  }, [drawer]);

  if (!data) {
    return (
      <main className="day-page day-formal-page page-frame">
        <ConnectionReadStatus time={plan.dataUpdatedAt} />
        {plan.error ? <div role="alert" className="day-alert">{errorMessage(plan.error)}<button type="button" onClick={() => void plan.refetch()}>重新读取</button></div> : <p role="status">正在读取日计划…</p>}
      </main>
    );
  }

  const { day, items, formalPlan, runningTimer, scheduleTrack, freeSlots, scheduleActivities, unplannedActivities } = data;
  const zone = day.zoneId;
  const timerDelta = ticking ? Math.max(0, timerTickAt - plan.dataUpdatedAt) : 0;
  const now = Date.parse(data.businessNow ?? day.startAt) + timerDelta;
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;
  const runningOwnerDate = runningTimer?.ownerBusinessDate ?? runningTimer?.businessDate;
  const enabledTags = (tags.data ?? []).filter(t => !t.disabledAt);
  const planTags = enabledTags.filter(t => t.category === 'TASK' || t.includeInPlan);
  const commandsUnavailable = disconnected || plan.isError;
  const commandsDisabled = commandsUnavailable || commandPending;

  const timeline = dayTimelineEntries(items, scheduleTrack, freeSlots, scheduleActivities);
  const sameDayRunning = runningTimer && (!runningOwnerDate || runningOwnerDate === date) ? runningTimer : undefined;
  const activeEntries = timeline.filter(entry => Date.parse(entry.range.startAt) <= now && now < Date.parse(entry.range.endAt));
  const activeEntry = activeEntries.find(entry => entry.kind === 'task') ?? activeEntries[0];
  const runningEntry = sameDayRunning && timeline.find(entry => {
    if (entry.kind === 'task') return sameDayRunning.ownerType === 'PLAN_ITEM' && entry.item.planItemId === sameDayRunning.ownerId;
    return entry.kind === 'fixed' && isScheduleCard(entry) && sameDayRunning.ownerType === 'UNPLANNED_ACTIVITY'
      && entry.activity?.unplannedActivityId === sameDayRunning.ownerId;
  });
  const runningSchedule = runningEntry?.kind === 'fixed' ? runningEntry : undefined;
  const focusEntry = runningEntry ?? activeEntry;
  const firstScheduleCard = timeline.find((e): e is ScheduleEntry => e.kind === 'fixed' && isScheduleCard(e));

  let resolved: Selection | undefined = selection;
  if (!resolved) {
    if (focusEntry?.kind === 'task') resolved = { kind: 'PLAN_ITEM', id: focusEntry.item.planItemId };
    else if (focusEntry?.kind === 'fixed' && isScheduleCard(focusEntry)) {
      resolved = { kind: 'SCHEDULE_ACTIVITY', id: scheduleEntryKey(focusEntry.slot.activityTag.activityTagId, focusEntry.range) };
    } else if (items[0]) resolved = { kind: 'PLAN_ITEM', id: items[0].planItemId };
    else if (firstScheduleCard) {
      resolved = { kind: 'SCHEDULE_ACTIVITY', id: scheduleEntryKey(firstScheduleCard.slot.activityTag.activityTagId, firstScheduleCard.range) };
    } else if (unplannedActivities[0]) {
      resolved = { kind: 'UNPLANNED_ACTIVITY', id: unplannedActivities[0].unplannedActivityId };
    }
  }

  const selectedActivity = resolved?.kind === 'UNPLANNED_ACTIVITY'
    ? unplannedActivities.find(activity => activity.unplannedActivityId === resolved.id) : undefined;
  const selectedItem = resolved?.kind === 'PLAN_ITEM'
    ? items.find(i => i.planItemId === resolved.id) ?? (resolved.id === returnView?.itemId ? nearbyItem : undefined) ?? items[0] : undefined;
  const selectedScheduleId = resolved?.kind === 'SCHEDULE_ACTIVITY' ? resolved.id : undefined;
  const selectedSchedule = selectedScheduleId
    ? timeline.find((e): e is ScheduleEntry => e.kind === 'fixed' && isScheduleCard(e) && scheduleEntryKey(e.slot.activityTag.activityTagId, e.range) === selectedScheduleId) : undefined;

  const switchTab = (next: 'detail' | 'notes') => { if (next !== inspectorTab) { setTabDir(next === 'notes' ? 'forward' : 'backward'); setInspectorTab(next); } };
  function revealDetails(trigger?: HTMLElement | null) {
    if (isDesktop) {
      switchTab('detail');
    } else {
      drawerReturn.current = trigger ?? null;
      showDrawer(true);
    }
  }
  const chooseEntry = (next: Selection) => {
    const indexOf = (entry: Selection | undefined) => timeline.findIndex(e => e.kind === 'task'
      ? entry?.kind === 'PLAN_ITEM' && e.item.planItemId === entry.id
      : e.kind === 'fixed' && entry?.kind === 'SCHEDULE_ACTIVITY' && scheduleEntryKey(e.slot.activityTag.activityTagId, e.range) === entry.id);
    setTabDir(indexOf(next) < indexOf(resolved) ? 'backward' : 'forward');
    setSelection(next);
  };
  const selectItem = (id: string) => {
    chooseEntry({ kind: 'PLAN_ITEM', id });
    document.getElementById(`plan-item-${id}`)?.scrollIntoView({ block: 'nearest' });
    revealDetails(itemBtn('plan-item', id));
  };
  const selectSchedule = (id: string, trigger?: HTMLButtonElement) => {
    chooseEntry({ kind: 'SCHEDULE_ACTIVITY', id });
    revealDetails(trigger ?? itemBtn('schedule-item', id));
  };
  const selectUnplannedActivity = (id: string, trigger: HTMLButtonElement) => {
    chooseEntry({ kind: 'UNPLANNED_ACTIVITY', id });
    revealDetails(trigger);
  };
  const closeDrawer = () => showDrawer();
  const restoreDrawerFocus = (e: Event) => {
    e.preventDefault();
    if (currentDrawer.current) return;
    [drawerReturn.current, selectedScheduleId ? itemBtn('schedule-item', selectedScheduleId) : undefined,
      selectedItem && itemBtn('plan-item', selectedItem.planItemId), planItemsHeading.current].find(focusable)?.focus({ preventScroll: true });
    drawerReturn.current = null;
  };
  const selectAdjacent = (neighbors: string[]) => {
    if (!planItemsHeading.current) return undefined;
    const adj = neighbors.find(id => focusable(itemBtn('plan-item', id)));
    setSelection(adj ? { kind: 'PLAN_ITEM', id: adj } : undefined);
    return adj;
  };

  function planEdit(item?: DayPlanItemVO, freeSlot?: FreeSlotVO) {
    if (commandsDisabled || (!formalPlan && day.relation === 'PAST')) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const init = item?.timeRange ?? freeSlot, neighbors = item ? neighborsOf(items, item) : [];
    let savedId: string | undefined, committed = false;
    openForm({
      title: item ? '修改计划时段' : formalPlan ? '新增计划项' : '创建正式计划', submitLabel: item ? '保存' : formalPlan ? '新增' : '创建', refreshAfterConflict: true,
      content: item ? <RangeFields businessDate={date} /> : undefined,
      defaultValues: {
        kind: item ? undefined : !formalPlan && !planTags.length ? 'EMPTY' : planTags.some(t => t.category === 'TASK') ? 'TASK' : 'LIFE',
        start: init ? formatLocal(init.startAt, zone) : '', end: init ? formatLocal(init.endAt, zone) : '',
      },
      planItemContent: item ? undefined : taskDetail => <PlanItemFields date={date} allowEmpty={!formalPlan} activeTasksOnly={Boolean(formalPlan)} freeSlot={freeSlot} tags={planTags} taskDetail={taskDetail} />,
      submit: async input => {
        if (!formalPlan && input.kind === 'EMPTY') {
          await api.createDayPlan(date);
          return;
        }
        const timeRange = readRange(input, item?.timeRange ?? freeSlot, zone);
        if (item) {
          const res = await api.updatePlanItem(item.planItemId, { timeRange });
          savedId = res.data.data.planItemId;
          return;
        }
        const [reviewSequenceId, round] = (input.reviewSequenceId ?? '').split(':');
        const newItem = {
          timeRange, activityTagId: input.activityTagId!, kind: input.kind as 'TASK' | 'REVIEW' | 'LIFE',
          ...(input.kind === 'REVIEW' ? { review: { reviewSequenceId, round: Number(round) } } : {}),
          ...(input.kind === 'TASK' ? { taskId: input.taskId } : {}),
        };
        savedId = formalPlan
          ? (await api.createPlanItem(date, newItem)).data.data.planItemId
          : (await api.createDayPlan(date, [newItem])).data.data.items[0]?.planItemId;
      },
      afterSave: () => { committed = true; },
      restoreFocus: () => {
        const adjId = committed && item && !itemBtn('plan-item', item.planItemId) ? selectAdjacent(neighbors) : undefined;
        const rep = savedId ? itemBtn('plan-item', savedId) : null;
        const target = [trigger, freeSlot ? rep : null, adjId ? itemBtn('plan-item', adjId) : undefined, planItemsHeading.current].find(focusable);
        if (target && document.activeElement === document.body) target.focus();
      },
    });
  }

  function planRemove(item: DayPlanItemVO) {
    if (commandsDisabled) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const neighbors = neighborsOf(items, item);
    let committed = false;
    openForm({
      title: '删除计划项', submitLabel: '确认删除', danger: true, refreshAfterConflict: true,
      content: <p>从正式计划移除「{item.title}」 · {displayRange(item.timeRange, zone)}。</p>,
      submit: () => api.deletePlanItem(item.planItemId),
      afterSave: () => { committed = true; },
      restoreFocus: () => {
        const adj = committed ? selectAdjacent(neighbors) : undefined;
        const adjBtn = adj ? itemBtn('plan-item', adj) : undefined;
        if (committed && drawer) { drawerReturn.current = adjBtn ?? planItemsHeading.current; closeDrawer(); return; }
        const target = [adjBtn, trigger, planItemsHeading.current].find(focusable);
        if (target && document.activeElement === document.body) target.focus();
      },
    });
  }

  const canAdjustSchedule = day.allowedActions.includes('ADJUST_SCHEDULE');
  const canAddPlanItem = day.allowedActions.includes('CREATE_PLAN_ITEM');
  const selectedId = selectedItem?.planItemId;
  const createInSlot = (canAddPlanItem || (!formalPlan && day.relation !== 'PAST')) && !commandsDisabled && planTags.length > 0 ? (slot: FreeSlotVO) => planEdit(undefined, slot) : undefined;

  const detail = selectedItem ? (
    <ExecutionDetails key={selectedItem.planItemId} dayPlan item={selectedItem} tags={enabledTags} zone={zone} running={runningTimer} runningZone={timerZone}
      elapsedSeconds={elapsedSecs(selectedItem.execution.segments, now)} commandsDisabled={commandsDisabled} openForm={openForm} run={run} refresh={refresh}
      future={day.relation === 'FUTURE'} dayRelation={day.relation} headingRef={detailHeading}
      openTask={selectedItem.task ? () => taskLink.current?.click() : undefined}
      planActions={{ editTime: () => planEdit(selectedItem), remove: () => planRemove(selectedItem), disabled: commandsDisabled }}
      taskTitle={selectedItem.task && (
        <Link ref={taskLink} to="/tasks/$taskId" params={{ taskId: selectedItem.task.taskId }} hash={selectedItem.review && reviewRoundAnchor(selectedItem.review)}
          className="day-task-link" title="打开任务详情。返回后恢复本日的选中项。" state={{ fromDayPlan: date }}
          onClick={e => rememberPlan(e, { itemId: selectedItem.planItemId, neighborIds: neighborsOf(items, selectedItem) })}>
          {selectedItem.title}
        </Link>
      )} />
  ) : selectedSchedule && selectedScheduleId ? (
    <ScheduleActivityDetails dayPlan key={selectedScheduleId} draftId={selectedScheduleId} schedule={scheduleOwner(selectedSchedule)}
      activity={selectedSchedule.activity} date={date} zone={zone} dayRelation={day.relation} running={runningTimer} runningZone={timerZone}
      elapsedSeconds={elapsedSecs(selectedSchedule.activity?.segments ?? [], now)} headingRef={detailHeading} commandsDisabled={commandsDisabled}
      timerDisabled={commandsDisabled} openForm={openForm} run={run} />
  ) : selectedActivity ? (
    <ExecutionDetails key={selectedActivity.unplannedActivityId} activity={selectedActivity} showActivityTimer tags={enabledTags}
      zone={zone} running={runningTimer} runningZone={timerZone} dayRelation={day.relation} headingRef={detailHeading}
      commandsDisabled={commandsDisabled} openForm={openForm} run={run} refresh={refresh} />
  ) : <p className="day-inspector-empty">选择左侧时段查看详情</p>;

  function movePlanSelection(e: KeyboardEvent<HTMLElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-day-select]')];
    const idx = buttons.findIndex(b => b === e.target);
    const next = idx === -1 ? undefined : buttons[idx + (e.key === 'ArrowDown' ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    next.focus();
    const itemId = next.closest<HTMLElement>('[data-plan-item]')?.dataset.planItem;
    const schedId = next.closest<HTMLElement>('[data-schedule-item]')?.dataset.scheduleItem;
    if (itemId) chooseEntry({ kind: 'PLAN_ITEM', id: itemId });
    else if (schedId) chooseEntry({ kind: 'SCHEDULE_ACTIVITY', id: schedId });
  }

  function renderCard(o: {
    key: string; id: string; attrs: Record<string, string | boolean | undefined>;
    range: TimeRange; minutes: number; title: string; selected: boolean; current: boolean; lockLabel?: string;
    extra?: ReactNode; liveReading: ReactNode; leadingTimer: ReactNode; trailingTimer: ReactNode; onSelect: (t?: HTMLButtonElement) => void;
  }) {
    return (
      <article key={o.key} id={o.id} className="day-formal-plan-item" data-selected={o.selected} data-current={o.current} {...o.attrs}
        onClick={e => { if (e.target instanceof Element && !e.target.closest('button, a, input, textarea, select, summary, .day-timer-control')) o.onSelect(); }}>
        <PlanCardTime range={o.range} zone={zone} minutes={o.minutes} />
        {o.leadingTimer}
        <div className="day-card-content">
          <button type="button" className="day-item-title day-card-title"
            aria-pressed={o.selected} data-day-select aria-haspopup={!isDesktop ? 'dialog' : undefined} onClick={e => o.onSelect(e.currentTarget)}>
            {o.current && <span className="day-current-dot" aria-label="当前时段" role="img" />}
            <span>{o.title}</span>
            {o.lockLabel && <span className="day-card-lock" role="img" aria-label={o.lockLabel} title={o.lockLabel}><Lock size={13} aria-hidden /></span>}
          </button>
          {o.extra}
        </div>
        <div className="day-plan-timing">{o.liveReading}{o.trailingTimer}</div>
      </article>
    );
  }

  const sharedTimer = { date, dayRelation: day.relation, zone, running: runningTimer, runningZone: timerZone, commandsDisabled, commandsUnavailable, openForm, run };

  const renderPlanItem = (item: DayPlanItemVO) => {
    const active = runningTimer?.ownerType === 'PLAN_ITEM' && runningTimer.ownerId === item.planItemId;
    const secs = elapsedSecs(item.execution.segments, now), rangeSecs = (Date.parse(item.timeRange.endAt) - Date.parse(item.timeRange.startAt)) / 1000;
    const started = item.execution.segments.length > 0 || item.execution.status === 'IN_PROGRESS' || item.blockedActions.some(a => a.reason === 'PLAN_ITEM_TIME_RANGE_LOCKED');
    return renderCard({
      key: item.planItemId, id: `plan-item-${item.planItemId}`,
      attrs: { 'data-plan-item': item.planItemId, 'data-kind': item.kind, 'data-status': item.execution.status, 'data-tone': (item.activityTag.colorKey ?? item.activityTag.builtinCode)?.toLowerCase() },
      range: item.timeRange, minutes: item.plannedMinutes, title: item.title, selected: item.planItemId === selectedId,
      current: focusEntry?.kind === 'task' && focusEntry.item.planItemId === item.planItemId,
      lockLabel: isFixedPlanItem(item, scheduleTrack) ? '固定安排' : undefined,
      extra: <SchedulingConflicts conflicts={item.schedulingConflicts} zone={zone} />,
      liveReading: <LiveReading seconds={secs} active={active || item.execution.timerPaused} completed={item.execution.status === 'COMPLETED'}
        timePassed={started && now >= Date.parse(item.timeRange.endAt)} timeUsed={secs != null && secs >= rangeSecs} />,
      leadingTimer: <TimerButtons placement="leading" item={item} {...sharedTimer} />,
      trailingTimer: <TimerButtons placement="trailing" item={item} elapsedSeconds={secs ?? 0} {...sharedTimer} />,
      onSelect: () => selectItem(item.planItemId),
    });
  };

  const renderScheduleCard = (entry: ScheduleEntry) => {
    const { slot, range, continuedUntil, activity, previousSchedule } = entry;
    const tag = slot.activityTag, schedule = scheduleOwner(entry), id = scheduleEntryKey(tag.activityTagId, range);
    const active = runningTimer?.ownerType === 'UNPLANNED_ACTIVITY' && runningTimer.ownerId === activity?.unplannedActivityId;
    const rangeSecs = (Date.parse(range.endAt) - Date.parse(range.startAt)) / 1000, secs = elapsedSecs(activity?.segments ?? [], now);
    const started = !!activity?.segments.length;
    const chipCls = 'day-plan-fixed inline-block text-[#47524f] text-xs leading-[1.4] [overflow-wrap:anywhere]';
    return renderCard({
      key: id, id: `schedule-item-${id}`,
      attrs: { 'data-schedule-item': id, 'data-running': active || undefined, 'data-tone': (tag.colorKey ?? tag.builtinCode)?.toLowerCase() },
      range, minutes: Math.floor(rangeSecs / 60), title: schedule.name, selected: selectedScheduleId === id,
      current: focusEntry === entry,
      lockLabel: !previousSchedule && slot.fixedOccupation ? '固定占用' : undefined,
      extra: (previousSchedule || slot.continuedFrom || continuedUntil) && (
        <div className="flex flex-wrap gap-1.5">
          {previousSchedule && <span className={chipCls}>原作息时段</span>}
          {slot.continuedFrom && <span className={chipCls}>自前一天 {slot.continuedFrom}</span>}
          {continuedUntil && <span className={chipCls}>延续至次日 {continuedUntil}</span>}
        </div>
      ),
      liveReading: (!activity?.executionResult || started) && <LiveReading seconds={secs} active={active || activity?.timerPaused}
        completed={activity?.executionResult === 'COMPLETED'}
        timePassed={started && now >= Date.parse(range.endAt)} timeUsed={secs != null && secs >= rangeSecs} />,
      leadingTimer: <TimerButtons placement="leading" activity={activity} schedule={schedule} {...sharedTimer} />,
      trailingTimer: <TimerButtons placement="trailing" activity={activity} schedule={schedule} elapsedSeconds={secs ?? 0} {...sharedTimer} />,
      onSelect: t => selectSchedule(id, t),
    });
  };

  return (
    <main className="day-page day-formal-page page-frame">
      <DayNotesSection businessDate={date} future={day.relation === 'FUTURE'} displayMode="toolbar"
        renderHeader={(_, notesAction) => (
          <BreakTimer date={date} zone={zone} disabled={commandsDisabled} openForm={openForm} renderAction={breakAction => (
            <DateBar day={day} headingRef={heading} planActions={{
              schedule: canAdjustSchedule ? { disabled: commandsDisabled, onClick: () => setAdjustSchedule(c => ({ id: c && c.phase !== 'saved' ? c.id : crypto.randomUUID(), phase: 'open' })) } : undefined,
              review: day.relation !== 'FUTURE',
              browseNotes: { onClick: notesAction.browse },
              notes: { ...notesAction, disabled: notesAction.disabled || commandsDisabled },
              breakAction,
              create: formalPlan ? (canAddPlanItem ? { label: '新增计划项', opensDialog: true, disabled: commandsDisabled || !planTags.length, onClick: () => planEdit() } : undefined)
                : day.relation !== 'PAST' ? { label: '创建正式计划', opensDialog: true, disabled: commandsDisabled, onClick: () => planEdit() } : undefined,
            }} />
          )} />
        )} />

      <ConnectionReadStatus time={plan.dataUpdatedAt} />
      {plan.error && <div className="day-alert" role="alert">{errorMessage(plan.error)} 当前显示上次读取的数据。<button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>}
      {!day.scheduleConfigured && (
        <div className="day-schedule-notice">
          <p className="day-alert"><TriangleAlert size={16} aria-hidden />作息未配置。</p>
          <Link to="/schedule" className="button-secondary">前往作息配置</Link>
        </div>
      )}
      {runningTimer && runningOwnerDate && runningOwnerDate !== date && (
        <section className="day-alert flex flex-wrap items-center justify-between gap-x-3 gap-y-2" aria-label="未结束计时">
          <span className="text-[13px] tabular-nums text-[#1f2124]">「{runningTimer.ownerName}」仍在计时 · {runningTimer.businessDate} {timerZone ? formatLocal(runningTimer.startedAt, timerZone).slice(11) : ''}</span>
          <div className="flex flex-wrap gap-1.5">
            <Link to="/day/$date" params={{ date: runningOwnerDate }} className="button-secondary !min-h-7 !px-2.5 text-xs no-underline">查看原日期</Link>
            <button type="button" className="button-secondary !min-h-7 !px-2.5 text-xs" disabled={commandsDisabled} onClick={() => void run(stopTimerAction(runningTimer))}>现在停止</button>
            <button type="button" className="button-secondary !min-h-7 !px-2.5 text-xs" disabled={commandsDisabled || timerReadPending} onClick={() => void correctReminder(runningTimer.segmentId)}>修正结束时刻</button>
          </div>
        </section>
      )}
      {sameDayRunning?.ownerType === 'UNPLANNED_ACTIVITY' && !runningSchedule && (
        <section className="day-row" aria-label="计划外活动计时">
          <span>{sameDayRunning.ownerName} · 计时中</span>
          <button type="button" className="button-secondary" disabled={commandsDisabled}
            onClick={() => void run(stopTimerAction(sameDayRunning, true))}>暂停计时</button>
        </section>
      )}
      {timerReadError && <div role="status" className="day-alert">{timerReadError}</div>}

      <div className="day-workspace">
        <div className="day-main">
          <section className="min-w-0" aria-labelledby="day-plan-items-heading">
            <h2 id="day-plan-items-heading" className="sr-only" ref={planItemsHeading} tabIndex={-1}>计划项</h2>
            {timeline.length > 0 && <OrderedDayTimeline entries={timeline} zone={zone} createInSlot={createInSlot}
              renderItem={renderPlanItem} renderSchedule={renderScheduleCard} onKeyDown={movePlanSelection} />}
          </section>
          {unplannedActivities.length > 0 && (
            <section className="panel grid min-w-0 gap-3 p-4" aria-labelledby="day-unplanned-activities-heading">
              <h2 id="day-unplanned-activities-heading" className="font-semibold">计划外活动</h2>
              <ul className="grid gap-2">
                {unplannedActivities.map(activity => (
                  <li key={activity.unplannedActivityId}>
                    <button type="button" className="button-secondary max-w-full wrap-anywhere" aria-pressed={selectedActivity === activity}
                      aria-haspopup={!isDesktop ? 'dialog' : undefined}
                      onClick={event => selectUnplannedActivity(activity.unplannedActivityId, event.currentTarget)}>
                      {activity.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {isDesktop && (
          <aside className="day-inspector" aria-label="详情检视栏">
            <Tabs.Root value={inspectorTab} onValueChange={tab => switchTab(tab === 'notes' ? 'notes' : 'detail')}>
              <Tabs.List className="day-inspector-tabs" aria-label="工作栏视图切换">
                <Tabs.Trigger value="detail">选中项</Tabs.Trigger>
                <Tabs.Trigger value="notes">当日备注</Tabs.Trigger>
              </Tabs.List>
              <div className="day-inspector-stage">
                <Tabs.Content value="detail">
                  {inspectorTab === 'detail' && (
                    <div key={selectedId ?? selectedScheduleId ?? selectedActivity?.unplannedActivityId ?? 'none'} className="day-inspector-pane" data-direction={tabDir}>
                      {detail}
                    </div>
                  )}
                </Tabs.Content>
                <Tabs.Content value="notes">
                  {inspectorTab === 'notes' && (
                    <div className="day-inspector-pane day-inspector-notes" data-direction={tabDir}>
                      <DayNotesSection businessDate={date} future={day.relation === 'FUTURE'} displayMode="inspector" />
                    </div>
                  )}
                </Tabs.Content>
              </div>
            </Tabs.Root>
          </aside>
        )}
      </div>

      {!isDesktop && (
        <Dialog open={drawer && Boolean(selectedItem || selectedSchedule || selectedActivity) && (!restorePending.current || Boolean(returnItem))}
          onOpenChange={open => { if (!open) closeDrawer(); }}>
          <DialogContent ref={drawerContent} className="day-details-sheet" overlayClassName="day-sheet-overlay"
            aria-describedby={undefined} showCloseButton={false} onPointerDownOutside={ignoreTriggerPointerOutside(drawerReturn)}
            onCloseAutoFocus={restoreDrawerFocus} onOpenAutoFocus={e => { e.preventDefault(); focusDrawer(); }}>
            <div className="day-sheet-handle" aria-hidden="true" />
            <header className="day-sheet-heading">
              <DialogTitle ref={drawerTitle} tabIndex={-1}>时段详情</DialogTitle>
              <DialogClose asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭详情"><X aria-hidden /></Button>
              </DialogClose>
            </header>
            <div className="day-sheet-body">{detail}</div>
            <footer className="day-sheet-footer">
              <DialogClose asChild><Button type="button" variant="outline">关闭</Button></DialogClose>
            </footer>
          </DialogContent>
        </Dialog>
      )}

      {adjustSchedule && (
        <ExceptionEditor key={adjustSchedule.id} day={day} tags={enabledTags} existing={data.scheduleException} open={adjustSchedule.phase === 'open'}
          suspended={commandsDisabled || !canAdjustSchedule}
          close={saved => setAdjustSchedule(c => (c?.id === adjustSchedule.id ? { ...c, phase: saved ? 'saved' : 'closing' } : c))}
          onClosed={() => setAdjustSchedule(c => (c?.id === adjustSchedule.id && c.phase !== 'open' ? undefined : c))}
          reload={() => refresh(false, true)} />
      )}

      {forms.map((form, i) => (
        <DayDialog key={form.dialogId} action={form} close={() => closeForm(form.dialogId)} refresh={refresh} zone={zone} correctTimer={i === 0 ? correctTimer : undefined} />
      ))}
    </main>
  );
}
