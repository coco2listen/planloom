import { DayNotesSection } from '../../dayreview/components/DayNotesSection';
import { useServiceUnavailable } from '../../../app/service-health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Calendar, FileText, Hourglass, Lock, Pause, Play, SlidersHorizontal, TimerOff, TriangleAlert, X } from 'lucide-react';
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

type Selection = { kind: 'PLAN_ITEM' | 'SCHEDULE_ACTIVITY'; id: string };
type DayDrawer = 'timeline' | 'details';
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
    <div className="day-plan-time grid gap-0.5 justify-self-start self-center min-w-0 text-[13px] max-md:text-xs font-normal tabular-nums leading-[1.4] whitespace-nowrap">
      <span data-overnight={overnight || undefined} className={overnight ? 'inline whitespace-normal' : undefined}>
        <time dateTime={range.startAt}>{start.slice(11)}</time>–{overnight ? <><wbr /><span className="whitespace-nowrap">次日 {endClock}</span></> : endClock}
      </span>
      <span className="day-plan-minutes text-[#47524f] text-xs">{minutes} 分钟</span>
    </div>
  );
}

function LiveReading({ seconds, running, paused, timeUsed, timePassed, completed, isScheduleRunning }: {
  seconds: number | null; running?: boolean; paused?: boolean; timeUsed?: boolean; timePassed?: boolean; completed?: boolean; isScheduleRunning?: boolean;
}) {
  const rem = seconds != null && seconds >= 60 ? seconds % 60 : 0;
  const ic = 'inline-flex items-center justify-center w-[22px] h-[22px] rounded-full';
  const elapsed = seconds != null && (
    <span className="inline-flex items-center justify-center gap-1 whitespace-nowrap" title={`已用 ${displayDuration(seconds)}${rem ? ` ${rem} 秒` : ''}`}>
      {displayDuration(seconds)}{!!rem && ` ${rem} 秒`}
    </span>
  );
  const state = running ? (
    <span className={`${ic} text-[#4e3b65] font-semibold`} role="img"
      aria-label={isScheduleRunning ? '计时中 · 计入计划外投入' : '计时中'} title={isScheduleRunning ? '计时中 · 计入计划外投入' : '计时中'}><Play aria-hidden size={13} /></span>
  ) : !completed && timePassed ? (
    <span className={`${ic} text-[#9a3412] font-medium`} role="img" aria-label="计划时段已过" title="计划时段已过"><TimerOff aria-hidden size={13} /></span>
  ) : paused ? (
    <span className={ic} role="img" aria-label="已暂停" title="已暂停"><Pause aria-hidden size={13} /></span>
  ) : null;
  const extra = !completed && timeUsed && <span className={ic} role="img" aria-label="本项时长已用完" title="本项时长已用完"><Hourglass aria-hidden size={13} /></span>;
  if (!elapsed && !state && !extra) return null;
  return (
    <div className="day-live-reading inline-flex max-md:flex max-md:flex-wrap max-md:justify-start items-center justify-end gap-1.5 max-md:gap-x-2.5 max-md:gap-y-1 text-[#47524f] text-xs tabular-nums leading-[1.4]">
      {elapsed && <span className="inline-flex items-center justify-center min-h-5 text-center">{elapsed}</span>}
      {state && <span className="inline-flex items-center justify-center min-h-5 text-center">{state}</span>}
      {extra && <span className="inline-flex items-center justify-center min-h-5 text-center">{extra}</span>}
    </div>
  );
}

export function DayPlanPage({ date }: { date: string }) {
  const disconnected = useServiceUnavailable();
  const router = useRouter();
  const focusHeading = useLocation({ select: l => l.state.focusDayHeading });
  const heading = useRef<HTMLHeadingElement>(null), planItemsHeading = useRef<HTMLHeadingElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null), taskLink = useRef<HTMLAnchorElement>(null);
  const timelineTrigger = useRef<HTMLButtonElement>(null), timelineHeading = useRef<HTMLHeadingElement>(null);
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
  const [drawer, setDrawer] = useState<DayDrawer | undefined>(returnView ? 'details' : undefined);
  const currentDrawer = useRef(drawer), lastDrawer = useRef(drawer);
  const isDesktop = useMediaQuery('(min-width: 960px)');
  const [adjustSchedule, setAdjustSchedule] = useState<{ id: string; phase: 'open' | 'closing' | 'saved' }>();
  const { forms, pending: commandPending, openForm, closeForm, run, correctTimer, correctReminder, timerReadPending, timerReadError } =
    useExecutionCommands(refresh, async () => (await plan.refetch({ throwOnError: true })).data);

  const data = plan.data;
  const focusDecisionHeading = useEffectEvent(() => {
    heading.current?.focus({ preventScroll: true });
    router.history.replace(router.state.location.href, { ...router.state.location.state, focusDayHeading: undefined });
  });
  useEffect(() => { if (data && focusHeading) focusDecisionHeading(); }, [data, focusHeading]);

  const returnItem = returnView && data?.items.find(i => i.planItemId === returnView.itemId);
  const nearbyItem = returnView?.neighborIds?.map(id => data?.items.find(i => i.planItemId === id)).find(Boolean);

  function showDrawer(next?: DayDrawer) { currentDrawer.current = next; if (next) lastDrawer.current = next; setDrawer(next); }
  useEffect(() => { if (isDesktop && drawer) showDrawer(); }, [drawer, isDesktop]);

  function focusDrawer() {
    const t = drawer === 'timeline' ? timelineHeading.current
      : drawer === 'details' ? (restorePending.current && taskLink.current ? taskLink.current : detailHeading.current) : drawerTitle.current;
    (t ?? drawerContent.current)?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (drawer && drawerContent.current && (document.activeElement === drawerContent.current || !drawerContent.current.contains(document.activeElement))) focusDrawer();
  }, [drawer]);

  if (!data) {
    return (
      <main className="day-page day-formal-page page-frame mx-auto grid max-w-[1184px] gap-[18px] px-8 max-xl:px-6 pt-5 pb-14 max-md:px-4">
        <ConnectionReadStatus time={plan.dataUpdatedAt} />
        {plan.error ? <div role="alert" className="day-alert">{errorMessage(plan.error)}<button type="button" onClick={() => void plan.refetch()}>重新读取</button></div> : <p role="status">正在读取日计划…</p>}
      </main>
    );
  }

  const { day, items, formalPlan, runningTimer, scheduleTrack, freeSlots, scheduleActivities } = data;
  const zone = day.zoneId, now = Date.parse(data.businessNow ?? day.startAt);
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;
  const runningOwnerDate = runningTimer?.ownerBusinessDate ?? runningTimer?.businessDate;
  const enabledTags = (tags.data ?? []).filter(t => !t.disabledAt);
  const planTags = enabledTags.filter(t => t.category === 'TASK' || t.includeInPlan);
  const commandsDisabled = disconnected || commandPending || plan.isError;

  const timeline = dayTimelineEntries(items, scheduleTrack, freeSlots, scheduleActivities);
  const sameDayRunning = runningTimer && (!runningOwnerDate || runningOwnerDate === date) ? runningTimer : undefined;
  const activeEntry = timeline.find(e => Date.parse(e.range.startAt) <= now && now < Date.parse(e.range.endAt));
  const firstScheduleCard = timeline.find((e): e is ScheduleEntry => e.kind === 'fixed' && isScheduleCard(e));
  const activeScheduleCard = activeEntry?.kind === 'fixed' && isScheduleCard(activeEntry) ? activeEntry : undefined;

  let resolved: Selection | undefined = selection;
  if (!resolved) {
    if (sameDayRunning?.ownerType === 'PLAN_ITEM' && items.some(i => i.planItemId === sameDayRunning.ownerId)) resolved = { kind: 'PLAN_ITEM', id: sameDayRunning.ownerId };
    else if (activeEntry?.kind === 'task') resolved = { kind: 'PLAN_ITEM', id: activeEntry.item.planItemId };
    else if (items[0]) resolved = { kind: 'PLAN_ITEM', id: items[0].planItemId };
    else if (activeScheduleCard || firstScheduleCard) {
      const card = activeScheduleCard ?? firstScheduleCard!;
      resolved = { kind: 'SCHEDULE_ACTIVITY', id: scheduleEntryKey(card.slot.activityTag.activityTagId, card.range) };
    }
  }

  const selectedItem = resolved?.kind === 'PLAN_ITEM'
    ? items.find(i => i.planItemId === resolved.id) ?? (resolved.id === returnView?.itemId ? nearbyItem : undefined) ?? items[0] : undefined;
  const selectedScheduleId = resolved?.kind === 'SCHEDULE_ACTIVITY' ? resolved.id : undefined;
  const selectedSchedule = selectedScheduleId
    ? timeline.find((e): e is ScheduleEntry => e.kind === 'fixed' && isScheduleCard(e) && scheduleEntryKey(e.slot.activityTag.activityTagId, e.range) === selectedScheduleId) : undefined;

  const switchTab = (next: 'detail' | 'notes') => { if (next !== inspectorTab) { setTabDir(next === 'notes' ? 'forward' : 'backward'); setInspectorTab(next); } };
  const revealDetails = (trigger?: HTMLElement | null) => isDesktop ? (inspectorTab !== 'detail' && switchTab('detail')) : (drawerReturn.current = trigger ?? null, showDrawer('details'));
  const selectItem = (id: string) => {
    if (inspectorTab === 'detail') setTabDir('none');
    setSelection({ kind: 'PLAN_ITEM', id });
    document.getElementById(`plan-item-${id}`)?.scrollIntoView({ block: 'nearest' });
    revealDetails(itemBtn('plan-item', id));
  };
  const selectSchedule = (id: string, trigger?: HTMLButtonElement) => {
    if (inspectorTab === 'detail') setTabDir('none');
    setSelection({ kind: 'SCHEDULE_ACTIVITY', id });
    revealDetails(trigger ?? itemBtn('schedule-item', id));
  };
  const closeDrawer = () => { if (currentDrawer.current === 'timeline') drawerReturn.current = timelineTrigger.current; showDrawer(); };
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
    if (!formalPlan || commandsDisabled) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const init = item?.timeRange ?? freeSlot, neighbors = item ? neighborsOf(items, item) : [];
    let savedId: string | undefined, committed = false;
    openForm({
      title: item ? '修改计划时段' : '新增计划项', submitLabel: item ? '保存' : '新增', refreshAfterConflict: true,
      content: item ? <RangeFields businessDate={date} /> : undefined,
      defaultValues: {
        kind: item ? undefined : planTags.some(t => t.category === 'TASK') ? 'TASK' : 'LIFE',
        start: init ? formatLocal(init.startAt, zone) : '', end: init ? formatLocal(init.endAt, zone) : '',
      },
      planItemContent: item ? undefined : taskDetail => <PlanItemFields date={date} freeSlot={freeSlot} tags={planTags} taskDetail={taskDetail} />,
      submit: async input => {
        const timeRange = readRange(input, item?.timeRange ?? freeSlot, zone);
        const [reviewSequenceId, round] = (input.reviewSequenceId ?? '').split(':');
        const res = item
          ? await api.updatePlanItem(item.planItemId, { timeRange })
          : await api.createPlanItem(date, {
            timeRange, activityTagId: input.activityTagId!, kind: input.kind as 'TASK' | 'REVIEW' | 'LIFE',
            ...(input.kind === 'REVIEW' ? { review: { reviewSequenceId, round: Number(round) } } : {}),
            ...(input.kind === 'TASK' ? { taskId: input.taskId } : {}),
          });
        savedId = res.data.data.planItemId;
      },
      afterSave: () => { committed = true; },
      restoreFocus: () => {
        const adjId = committed && item && !itemBtn('plan-item', item.planItemId) ? selectAdjacent(neighbors) : undefined;
        const rep = savedId ? document.getElementById(`day-track-item-${savedId}`) ?? itemBtn('plan-item', savedId) : null;
        const target = [trigger, freeSlot ? rep : null, adjId ? itemBtn('plan-item', adjId) : undefined, planItemsHeading.current].find(focusable);
        if (target && (document.activeElement === document.body || document.activeElement?.matches('.day-timeline-drawer'))) target.focus();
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
        if (committed && drawer === 'details') { drawerReturn.current = adjBtn ?? planItemsHeading.current; closeDrawer(); return; }
        const target = [adjBtn, trigger, planItemsHeading.current].find(focusable);
        if (target && document.activeElement === document.body) target.focus();
      },
    });
  }

  const canAdjustSchedule = day.allowedActions.includes('ADJUST_SCHEDULE');
  const canAddPlanItem = day.allowedActions.includes('CREATE_PLAN_ITEM');
  const selectedId = selectedItem?.planItemId;
  const createInSlot = canAddPlanItem && !commandsDisabled && planTags.length > 0 ? (slot: FreeSlotVO) => planEdit(undefined, slot) : undefined;

  const detail = selectedItem ? (
    <ExecutionDetails key={selectedItem.planItemId} dayPlan item={selectedItem} tags={enabledTags} zone={zone} running={runningTimer}
      commandsDisabled={commandsDisabled} openForm={openForm} run={a => void run(a)} refresh={refresh}
      future={day.relation === 'FUTURE'} headingRef={detailHeading} close={isDesktop ? undefined : closeDrawer}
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
    <ScheduleActivityDetails key={selectedScheduleId} draftId={selectedScheduleId} schedule={scheduleOwner(selectedSchedule)}
      activity={selectedSchedule.activity} date={date} zone={zone} dayRelation={day.relation} running={runningTimer} runningZone={timerZone}
      showProgress={false} headingRef={detailHeading} close={isDesktop ? undefined : closeDrawer} commandsDisabled={commandsDisabled}
      timerDisabled={commandsDisabled} openForm={openForm} run={a => void run(a)} />
  ) : <div className="px-[18px] py-6 text-[13.5px] leading-[1.6] text-[#5e6e6a]"><p>选择计划项或作息时段查看详情。</p></div>;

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
    if (itemId) setSelection({ kind: 'PLAN_ITEM', id: itemId });
    else if (schedId) setSelection({ kind: 'SCHEDULE_ACTIVITY', id: schedId });
  }

  function renderCard(o: {
    key: string; id: string; className: string; attrs: Record<string, string | boolean | undefined>;
    range: TimeRange; minutes: number; title: string; titleClass?: string; selected: boolean; lockLabel?: string;
    extra?: ReactNode; liveReading: ReactNode; leadingTimer: ReactNode; trailingTimer: ReactNode; onSelect: (t?: HTMLButtonElement) => void;
  }) {
    return (
      <article key={o.key} id={o.id} className={`day-item day-formal-plan-item ${o.className}`} data-selected={o.selected} {...o.attrs}
        onClick={e => { if (e.target instanceof Element && !e.target.closest('button, a, input, textarea, select, summary, .day-timer-control')) o.onSelect(); }}>
        <PlanCardTime range={o.range} zone={zone} minutes={o.minutes} />
        <div className="flex flex-col gap-[3px] min-w-0">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
            {o.leadingTimer}
            <button type="button" className={`day-item-title inline-flex items-center w-full min-h-[26px] rounded text-[15px] max-md:text-sm font-semibold leading-[1.35] [overflow-wrap:anywhere] text-left no-underline cursor-pointer ${o.titleClass ?? ''}`}
              aria-pressed={o.selected} data-day-select aria-haspopup={!isDesktop ? 'dialog' : undefined} onClick={e => o.onSelect(e.currentTarget)}>
              <span>{o.title}</span>
              {o.lockLabel && <span className="inline-flex items-center ml-1.5 text-[#6b7280] flex-none" role="img" aria-label={o.lockLabel} title={o.lockLabel}><Lock size={13} aria-hidden /></span>}
            </button>
          </div>
          {o.extra}
        </div>
        <div className="day-plan-trailing-meta flex items-center justify-end self-center min-w-0 max-md:col-start-2 max-md:row-start-2 max-md:justify-start max-md:pl-10 empty:hidden">{o.liveReading}</div>
        <div className="day-plan-timing flex items-center justify-end self-center shrink-0 max-md:col-start-3 max-md:row-start-1">{o.trailingTimer}</div>
      </article>
    );
  }

  const sharedTimer = { date, dayRelation: day.relation, zone, running: runningTimer, runningZone: timerZone, commandsDisabled, openForm, run: (a: Parameters<typeof run>[0]) => void run(a) };

  const renderPlanItem = (item: DayPlanItemVO) => {
    const active = runningTimer?.ownerType === 'PLAN_ITEM' && runningTimer.ownerId === item.planItemId;
    const secs = elapsedSecs(item.execution.segments, now), rangeSecs = (Date.parse(item.timeRange.endAt) - Date.parse(item.timeRange.startAt)) / 1000;
    const started = item.execution.segments.length > 0 || item.execution.status === 'IN_PROGRESS' || item.blockedActions.some(a => a.reason === 'PLAN_ITEM_TIME_RANGE_LOCKED');
    return renderCard({
      key: item.planItemId, id: `plan-item-${item.planItemId}`, className: '',
      attrs: { 'data-plan-item': item.planItemId, 'data-kind': item.kind, 'data-status': item.execution.status, 'data-tone': (item.activityTag.colorKey ?? item.activityTag.builtinCode)?.toLowerCase() },
      range: item.timeRange, minutes: item.plannedMinutes, title: item.title, selected: item.planItemId === selectedId,
      lockLabel: isFixedPlanItem(item, scheduleTrack) ? '固定安排' : undefined,
      extra: <SchedulingConflicts conflicts={item.schedulingConflicts} zone={zone} />,
      liveReading: <LiveReading seconds={secs} running={active} paused={item.execution.timerPaused} completed={item.execution.status === 'COMPLETED'}
        timePassed={started && now >= Date.parse(item.timeRange.endAt)} timeUsed={secs != null && secs >= rangeSecs} />,
      leadingTimer: <TimerButtons placement="leading" item={item} {...sharedTimer} />,
      trailingTimer: <TimerButtons placement="trailing" item={item} {...sharedTimer} />,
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
      key: id, id: `schedule-item-${id}`, className: 'day-schedule-card', titleClass: 'day-timeline-fixed-title',
      attrs: { 'data-schedule-item': id, 'data-running': active || undefined, 'data-tone': (tag.colorKey ?? tag.builtinCode)?.toLowerCase() },
      range, minutes: Math.floor(rangeSecs / 60), title: schedule.name, selected: selectedScheduleId === id,
      lockLabel: !previousSchedule && slot.fixedOccupation ? '固定占用' : undefined,
      extra: (previousSchedule || slot.continuedFrom || continuedUntil) && (
        <div className="flex flex-wrap gap-1.5">
          {previousSchedule && <span className={chipCls}>原作息时段</span>}
          {slot.continuedFrom && <span className={chipCls}>自前一天 {slot.continuedFrom}</span>}
          {continuedUntil && <span className={chipCls}>延续至次日 {continuedUntil}</span>}
        </div>
      ),
      liveReading: (!activity?.executionResult || started) && <LiveReading seconds={secs} running={active} isScheduleRunning={active}
        completed={activity?.executionResult === 'COMPLETED'} paused={activity?.timerPaused}
        timePassed={started && now >= Date.parse(range.endAt)} timeUsed={secs != null && secs >= rangeSecs} />,
      leadingTimer: <TimerButtons placement="leading" activity={activity} schedule={schedule} {...sharedTimer} />,
      trailingTimer: <TimerButtons placement="trailing" activity={activity} schedule={schedule} {...sharedTimer} />,
      onSelect: t => selectSchedule(id, t),
    });
  };

  const renderTimeline = (withItems = false) => (
    <OrderedDayTimeline entries={timeline} zone={zone} selectedId={selectedId} selectedScheduleId={selectedScheduleId}
      runningOwnerId={runningTimer?.ownerId} createInSlot={createInSlot} select={selectItem} selectSchedule={selectSchedule}
      renderItem={withItems ? renderPlanItem : undefined} renderSchedule={withItems ? renderScheduleCard : undefined}
      onKeyDown={withItems ? movePlanSelection : undefined} />
  );

  const drawerView = drawer ?? lastDrawer.current;
  const stageName = sameDayRunning?.ownerName ?? (activeEntry?.kind === 'task' ? activeEntry.item.title
    : activeEntry?.kind === 'fixed' ? activeEntry.slot.activityTag.name : activeEntry?.kind === 'free' ? '当前空闲时段' : undefined);
  const stageRange = activeEntry ? displayRange(activeEntry.range, zone) : undefined;
  const runningSecs = sameDayRunning ? Math.max(0, Math.floor((now - Date.parse(sameDayRunning.startedAt)) / 1000)) : null;

  const focusContent = (
    <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={`size-2 flex-none rounded-full bg-[#6f5a8c] ${sameDayRunning ? 'shadow-[0_0_0_4px_rgba(111,90,140,0.22)]' : ''}`} aria-hidden="true" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
            <strong>{stageName ?? (items.length > 0 ? `共 ${items.length} 项计划` : '当前无进行中的时段')}</strong>
            {sameDayRunning && <span className="inline-flex items-center rounded-full bg-[#ece5fa] px-2 py-px text-[11.5px] font-semibold text-[#4e3b65]">{sameDayRunning.ownerType === 'UNPLANNED_ACTIVITY' ? '计时中 · 计入计划外投入' : '计时中'}</span>}
            {!sameDayRunning && stageRange && <span className="text-xs tabular-nums text-[#4e5a57]">当前时段 {stageRange}</span>}
          </div>
          {sameDayRunning && runningSecs != null && <span className="text-xs tabular-nums text-[#4e5a57]">已用 {displayDuration(runningSecs)}</span>}
        </div>
      </div>
      {sameDayRunning && (
        <div className="flex items-center gap-1.5">
          <button type="button" className="button-secondary !min-h-7 !px-2.5 text-xs" disabled={commandsDisabled} onClick={() => void run(stopTimerAction(sameDayRunning, true))}>暂停计时</button>
          {sameDayRunning.ownerType === 'PLAN_ITEM' && <button type="button" className="button-secondary !min-h-7 !px-2.5 text-xs" onClick={() => selectItem(sameDayRunning.ownerId)}>定位</button>}
        </div>
      )}
    </div>
  );

  return (
    <main className="day-page day-formal-page page-frame mx-auto grid max-w-[1184px] gap-[18px] px-8 max-xl:px-6 pt-5 pb-14 max-md:gap-3.5 max-md:px-4 max-md:pt-3.5 max-md:pb-[calc(84px+env(safe-area-inset-bottom,0px))]">
      <DayNotesSection businessDate={date} future={day.relation === 'FUTURE'} displayMode="compact-strip"
        renderHeader={(_, notesAction) => (
          <BreakTimer date={date} zone={zone} disabled={commandsDisabled} openForm={openForm} renderAction={breakAction => (
            <DateBar day={day} headingRef={heading} planActions={{
              schedule: canAdjustSchedule ? { disabled: commandsDisabled, onClick: () => setAdjustSchedule(c => ({ id: c && c.phase !== 'saved' ? c.id : crypto.randomUUID(), phase: 'open' })) } : undefined,
              review: day.relation !== 'FUTURE',
              notes: isDesktop ? { disabled: commandsDisabled, onClick: () => switchTab('notes') } : { ...notesAction, disabled: notesAction.disabled || commandsDisabled },
              breakAction,
              timeline: !isDesktop && timeline.length > 0 ? { expanded: drawer === 'timeline', triggerRef: timelineTrigger, onClick: () => showDrawer('timeline') } : undefined,
              create: formalPlan ? (canAddPlanItem ? { label: '新增计划项', opensDialog: true, disabled: commandsDisabled || !planTags.length, onClick: () => planEdit() } : undefined)
                : day.relation !== 'PAST' ? { label: '创建正式计划', opensDialog: false, disabled: commandsDisabled, onClick: () => run({ title: '创建正式计划', submitLabel: '创建', submit: () => api.createDayPlan(date) }) } : undefined,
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
      {!isDesktop && (sameDayRunning || stageName) && (
        <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[12px] border border-[#d7cbe9] bg-[#f6f1fd] px-3.5 py-2.5 text-[#1f2124]" aria-label="当前进行中阶段">{focusContent}</section>
      )}
      {timerReadError && <div role="status" className="day-alert">{timerReadError}</div>}

      <div className={`grid min-w-0 items-start gap-5 ${isDesktop ? 'grid-cols-[minmax(0,1.62fr)_minmax(320px,1fr)] max-[1120px]:gap-x-4' : 'grid-cols-1'}`}>
        <div className="day-main">
          <section className="min-w-0" aria-labelledby="day-plan-items-heading">
            <h2 id="day-plan-items-heading" className="sr-only" ref={planItemsHeading} tabIndex={-1}>计划项</h2>
            {(!formalPlan || !items.length) && (
              <div className="mb-3 flex items-center gap-2 rounded-[10px] border border-dashed border-[#d8d3c9] bg-[#fdfcf9] px-3 py-2 text-[13px] text-[#47524f]" role="status">
                <Calendar size={15} aria-hidden />
                <span>{formalPlan ? '今日尚未安排正式计划项，可在下方空档点击「+ 安排」或顶栏新增。' : `${day.relation === 'TODAY' ? '今天没有正式计划' : '此业务日期没有正式计划'}，可先创建正式计划再排程。`}</span>
              </div>
            )}
            {timeline.length > 0 && renderTimeline(true)}
          </section>
        </div>

        {isDesktop && (
          <aside className="dic2-rail sticky top-[72px] min-w-0 self-start" aria-label="当日工作栏">
            <div className="flex max-h-[calc(100dvh-88px)] flex-col overflow-hidden rounded-[16px] border border-[#e5e8e7] bg-white shadow-[0_2px_10px_rgba(31,33,36,0.04)]">
              <section className="flex-none border-b border-[#e3daf2] bg-[#f6f1fd] px-4 py-[13px] text-[#1f2124]" aria-label="当前进行中阶段">{focusContent}</section>
              <div className="flex-none border-b border-[#eef0f0] bg-white px-3.5 pt-2.5 pb-2">
                <div className="grid w-full grid-cols-2 rounded-full border border-[#e5e8e7] bg-[#f1efea] p-[3px]" role="tablist" aria-label="工作栏视图切换">
                  {([['detail', SlidersHorizontal, '选中项详情'], ['notes', FileText, '当日备注']] as const).map(([tab, Icon, label]) => (
                    <button key={tab} type="button" role="tab" id={`dic2-tab-${tab}`} aria-selected={inspectorTab === tab} aria-controls={`dic2-panel-${tab}`}
                      className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-full text-[13px] transition-colors ${inspectorTab === tab ? 'bg-white font-semibold text-[#4e3b65] shadow-xs' : 'font-medium text-[#5e6e6a] hover:text-[#1f2124]'}`}
                      onClick={() => switchTab(tab)}><Icon size={13.5} aria-hidden="true" /><span>{label}</span></button>
                  ))}
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {inspectorTab === 'detail' ? (
                  <div key={`detail-${selectedId ?? selectedScheduleId ?? 'none'}`} id="dic2-panel-detail" role="tabpanel" aria-labelledby="dic2-tab-detail"
                    className="dic2-detail-slot" data-dir={tabDir !== 'none' ? tabDir : undefined}>{detail}</div>
                ) : (
                  <div key="notes-panel" id="dic2-panel-notes" role="tabpanel" aria-labelledby="dic2-tab-notes" className="dic2-notes-slot px-4 py-3.5">
                    <DayNotesSection businessDate={date} future={day.relation === 'FUTURE'} displayMode="default" />
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {!isDesktop && (
        <Dialog open={drawer === 'timeline' || (drawer === 'details' && Boolean(selectedItem || selectedSchedule) && (!restorePending.current || Boolean(returnItem)))}
          onOpenChange={open => { if (!open) closeDrawer(); }}>
          <DialogContent ref={drawerContent} className={`day-plan-drawer day-${drawerView ?? 'timeline'}-drawer`} overlayClassName="day-drawer-overlay"
            aria-describedby={undefined} showCloseButton={false} onPointerDownOutside={ignoreTriggerPointerOutside(timelineTrigger, drawerReturn)}
            onCloseAutoFocus={restoreDrawerFocus} onOpenAutoFocus={e => { e.preventDefault(); focusDrawer(); }}>
            {drawerView === 'timeline' ? <>
              <header className="flex items-center justify-between px-4 py-3">
                <DialogTitle ref={timelineHeading} tabIndex={-1}>时间轴</DialogTitle>
                <DialogClose asChild><Button type="button" variant="ghost" size="icon-sm" aria-label="关闭时间轴"><X aria-hidden /></Button></DialogClose>
              </header>
              <div className="min-h-0 overflow-auto overscroll-contain px-4 pb-4">{renderTimeline()}</div>
            </> : <>
              <DialogTitle ref={drawerTitle} tabIndex={-1} className="sr-only">{selectedSchedule ? '作息活动详情' : '计划详情'}</DialogTitle>
              {detail}
            </>}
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
