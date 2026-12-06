import { DayNotesSection } from '../../dayreview/components/DayNotesSection';
import { useServiceUnavailable } from '../../../app/service-health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Calendar, FileText, Hourglass, Lock, Pause, Play, SlidersHorizontal, TimerOff, TriangleAlert, X } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { TimeRange } from '../../../types/business-time';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '../../../components/ui/dialog';
import * as api from '../api/dayplan';
import { createPlanItemSchema, updatePlanItemSchema } from '../api/validation';
import { reviewRoundAnchor } from '../../repetition/components/ReviewRoundDetails';
import type { CreatePlanItemDTO, DayPlanItemVO, FreeSlotVO, UpdatePlanItemDTO } from '../types/dayplan';
import type { ExecutionSegmentVO } from '../../execution/types/execution';
import { ExecutionDetails, ScheduleActivityDetails, stopTimerAction, TimerButtons } from '../../execution/components/ExecutionDetails';
import { DayDialog, errorMessage, RangeFields, readRange, type DayFields } from '../components/DayDialog';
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

declare module '@tanstack/react-router' {
  interface HistoryState {
    focusDayHeading?: boolean;
  }
}

type Selection = { kind: 'PLAN_ITEM' | 'SCHEDULE_ACTIVITY'; id: string };
type DayDrawer = 'timeline' | 'details';
type InspectorTab = 'detail' | 'notes';
type PlanView = { itemId: string; scroll: number; neighborIds?: string[] };
type PlanItemWrite = { itemId: string; body: UpdatePlanItemDTO } | { itemId?: undefined; body: CreatePlanItemDTO };

const viewKey = (date: string) => 'planloom:day:view:' + date;

function planItemButton(id: string) {
  return document.getElementById(`plan-item-${id}`)?.querySelector<HTMLButtonElement>('.day-item-title');
}

function scheduleItemButton(id: string) {
  return document.getElementById(`schedule-item-${id}`)?.querySelector<HTMLButtonElement>('.day-item-title');
}

function scheduleOwner({ slot, range, activity, previousSchedule }: ScheduleEntry) {
  return { activityTagId: slot.activityTag.activityTagId, name: previousSchedule && activity ? activity.name : slot.activityTag.name, range };
}

function neighboringItemIds(items: DayPlanItemVO[], item: DayPlanItemVO) {
  const index = items.indexOf(item);
  return [items[index + 1], items[index - 1]].flatMap(candidate => candidate ? [candidate.planItemId] : []);
}

function canRestoreFocus(target: HTMLElement | null | undefined): target is HTMLElement {
  return !!target?.isConnected && target !== document.body && !target.matches(':disabled') && target.getClientRects().length > 0;
}

function PlanCardTime({ range, zone, minutes }: { range: TimeRange; zone: string; minutes: number }) {
  const start = formatLocal(range.startAt, zone);
  const end = formatLocal(range.endAt, zone);
  const overnight = start.slice(0, 10) !== end.slice(0, 10);
  const endClock = <time dateTime={range.endAt}>{end.slice(11)}</time>;
  return <div className="day-plan-time">
    <span data-overnight={overnight || undefined}>
      <time dateTime={range.startAt}>{start.slice(11)}</time>–
      {overnight ? <><wbr /><span className="day-plan-overnight-end">次日 {endClock}</span></> : endClock}
    </span>
    <span className="day-plan-minutes">{minutes} 分钟</span>
  </div>;
}

function useViewportAtLeast(width: number) {
  const query = `(min-width: ${width}px)`;
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

function elapsedSeconds(segments: ExecutionSegmentVO[], now: number) {
  const valid = segments.filter(segment => !segment.voided);
  if (!valid.length) return null;
  const milliseconds = valid.reduce((sum, segment) => sum + Math.max(0,
    (segment.endedAt ? Date.parse(segment.endedAt) : now) - Date.parse(segment.startedAt)), 0);
  return Math.floor(milliseconds / 1000);
}

function LiveReading({ seconds, running, paused, timeUsed, timePassed, completed, isScheduleRunning }: {
  seconds: number | null;
  running?: boolean;
  paused?: boolean;
  notStarted?: boolean;
  timeUsed?: boolean;
  timePassed?: boolean;
  completed?: boolean;
  isScheduleRunning?: boolean;
}) {
  const remainder = seconds != null && seconds >= 60 ? seconds % 60 : 0;
  const elapsedNode = seconds != null ? (
    <span className="day-meta-chip" title={`已用 ${displayDuration(seconds)}${remainder ? ` ${remainder} 秒` : ''}`}>
      {displayDuration(seconds)}{!!remainder && ' ' + remainder + ' 秒'}
    </span>
  ) : null;
  const stateNode = running ? (
    <span
      className="day-meta-icon day-meta-running"
      role="img"
      aria-label={isScheduleRunning ? '计时中 · 计入计划外投入' : '计时中'}
      title={isScheduleRunning ? '计时中 · 计入计划外投入' : '计时中'}
    >
      <Play aria-hidden size={13} />
    </span>
  ) : !completed && timePassed ? (
    <span className="day-meta-icon day-meta-warn" role="img" aria-label="计划时段已过" title="计划时段已过">
      <TimerOff aria-hidden size={13} />
    </span>
  ) : paused ? (
    <span className="day-meta-icon" role="img" aria-label="已暂停" title="已暂停">
      <Pause aria-hidden size={13} />
    </span>
  ) : null;
  const extraNode = !completed && timeUsed ? (
    <span className="day-meta-icon" role="img" aria-label="本项时长已用完" title="本项时长已用完">
      <Hourglass aria-hidden size={13} />
    </span>
  ) : null;

  if (!elapsedNode && !stateNode && !extraNode) return null;

  return <div className="day-live-reading">
    {elapsedNode && <span className="day-meta-slot day-meta-slot-elapsed">{elapsedNode}</span>}
    {stateNode && <span className="day-meta-slot day-meta-slot-state">{stateNode}</span>}
    {extraNode && <span className="day-meta-slot day-meta-slot-extra">{extraNode}</span>}
  </div>;
}

export function DayPlanPage({ date }: { date: string }) {
  const disconnected = useServiceUnavailable();
  const router = useRouter();
  const focusHeading = useLocation({ select: location => location.state.focusDayHeading });
  const heading = useRef<HTMLHeadingElement>(null);
  const planItemsHeading = useRef<HTMLHeadingElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const taskLink = useRef<HTMLAnchorElement>(null);
  const timelineTrigger = useRef<HTMLButtonElement>(null);
  const timelineHeading = useRef<HTMLHeadingElement>(null);
  const drawerReturn = useRef<HTMLElement | null>(null);
  const drawerTitle = useRef<HTMLHeadingElement>(null);
  const drawerContent = useRef<HTMLDivElement>(null);

  const { plan, tags, refresh } = useDay(date);
  const timerDate = plan.data?.runningTimer?.businessDate ?? date;
  const timerOrigin = api.useGetDayPlan(timerDate, { enabled: timerDate !== date });
  const { returned: returnView, remember: rememberPlan, pending: restorePending } = useDayReturn<PlanView>(
    viewKey(date), Boolean(plan.data), (): HTMLElement | null | undefined => {
      if (!returnItem) showDrawer();
      if (document.activeElement !== document.body && document.activeElement !== taskLink.current) return;
      const adjacent = nearbyItem && planItemButton(nearbyItem.planItemId);
      return (returnItem ? taskLink.current : adjacent) ?? heading.current;
    },
  );

  const [selection, setSelection] = useState<Selection | undefined>(() => returnView
    ? { kind: 'PLAN_ITEM', id: returnView.itemId } : undefined);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('detail');
  const [tabDir, setTabDir] = useState<'forward' | 'backward' | 'none'>('none');
  const [drawer, setDrawer] = useState<DayDrawer | undefined>(returnView ? 'details' : undefined);
  const currentDrawer = useRef(drawer);
  const lastDrawer = useRef(drawer);

  const isDesktopWorkbench = useViewportAtLeast(960);
  const [adjustSchedule, setAdjustSchedule] = useState<{ id: string; phase: 'open' | 'closing' | 'saved' }>();
  const { forms, pending: commandPending, openForm, closeForm, run, correctTimer,
    correctReminder, timerReadPending, timerReadError } = useExecutionCommands(
      refresh, async () => (await plan.refetch({ throwOnError: true })).data,
    );

  const tabRefs = useRef<Record<InspectorTab, HTMLButtonElement | null>>({ detail: null, notes: null });
  const [indicatorStyle, setIndicatorStyle] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const btn = tabRefs.current[inspectorTab];
    if (!btn) return;
    setIndicatorStyle({ left: btn.offsetLeft - 3, width: btn.offsetWidth });
  }, [inspectorTab, isDesktopWorkbench, plan.data?.day.businessDate]);

  useEffect(() => {
    const onResize = () => {
      const btn = tabRefs.current[inspectorTab];
      if (btn) setIndicatorStyle({ left: btn.offsetLeft - 3, width: btn.offsetWidth });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [inspectorTab]);

  function switchInspectorTab(next: InspectorTab) {
    if (next === inspectorTab) return;
    setTabDir(next === 'notes' ? 'forward' : 'backward');
    setInspectorTab(next);
  }

  const data = plan.data;
  const focusDecisionHeading = useEffectEvent(() => {
    heading.current?.focus({ preventScroll: true });
    const location = router.state.location;
    router.history.replace(location.href, { ...location.state, focusDayHeading: undefined });
  });
  useEffect(() => {
    if (data && focusHeading) focusDecisionHeading();
  }, [data, focusHeading]);

  const returnItem = returnView && data?.items.find(item => item.planItemId === returnView.itemId);
  const nearbyItem = returnView?.neighborIds?.map(id => data?.items.find(item => item.planItemId === id)).find(Boolean);

  function showDrawer(next?: DayDrawer) {
    currentDrawer.current = next;
    if (next) lastDrawer.current = next;
    setDrawer(next);
  }

  useEffect(() => {
    if (isDesktopWorkbench && drawer) {
      showDrawer();
    }
  }, [drawer, isDesktopWorkbench]);

  function focusDrawer() {
    const target = drawer === 'timeline' ? timelineHeading.current
      : drawer === 'details' ? (restorePending.current && taskLink.current ? taskLink.current : detailHeading.current)
      : drawerTitle.current;
    (target ?? drawerContent.current)?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (drawer && drawerContent.current && (document.activeElement === drawerContent.current
      || !drawerContent.current.contains(document.activeElement))) focusDrawer();
  }, [drawer]);

  if (!data) return <main className="day-page day-formal-page page-frame">
    <ConnectionReadStatus time={plan.dataUpdatedAt} />
    {plan.error ? <div role="alert" className="day-alert">{errorMessage(plan.error)}
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>
      : <p role="status">正在读取日计划…</p>}
  </main>;

  const { day, items, formalPlan, runningTimer, scheduleTrack, freeSlots, scheduleActivities } = data;
  const zone = day.zoneId;
  const now = Date.parse(data.businessNow ?? day.startAt);
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;
  const runningOwnerDate = runningTimer?.ownerBusinessDate ?? runningTimer?.businessDate;
  const enabledTags = (tags.data ?? []).filter((tag) => !tag.disabledAt);
  const planTags = enabledTags.filter(tag => tag.category === 'TASK' || tag.includeInPlan);
  const commandsDisabled = disconnected || commandPending || plan.isError;
  const planCommandsDisabled = commandsDisabled;
  const timerCommandsDisabled = commandsDisabled;

  const timeline = dayTimelineEntries(items, scheduleTrack, freeSlots, scheduleActivities);
  const sameDayRunning = runningTimer && (!runningOwnerDate || runningOwnerDate === date) ? runningTimer : undefined;
  const activeEntry = timeline.find((entry) => Date.parse(entry.range.startAt) <= now && now < Date.parse(entry.range.endAt));

  const firstScheduleCard = timeline.find((entry): entry is ScheduleEntry => entry.kind === 'fixed' && isScheduleCard(entry));
  const activeScheduleCard = activeEntry && activeEntry.kind === 'fixed' && isScheduleCard(activeEntry) ? activeEntry : undefined;

  let resolvedSelection: Selection | undefined = selection;
  if (!resolvedSelection) {
    if (sameDayRunning?.ownerType === 'PLAN_ITEM' && items.some(i => i.planItemId === sameDayRunning.ownerId)) {
      resolvedSelection = { kind: 'PLAN_ITEM', id: sameDayRunning.ownerId };
    } else if (activeEntry?.kind === 'task') {
      resolvedSelection = { kind: 'PLAN_ITEM', id: activeEntry.item.planItemId };
    } else if (items[0]) {
      resolvedSelection = { kind: 'PLAN_ITEM', id: items[0].planItemId };
    } else if (activeScheduleCard) {
      resolvedSelection = {
        kind: 'SCHEDULE_ACTIVITY',
        id: scheduleEntryKey(activeScheduleCard.slot.activityTag.activityTagId, activeScheduleCard.range),
      };
    } else if (firstScheduleCard) {
      resolvedSelection = {
        kind: 'SCHEDULE_ACTIVITY',
        id: scheduleEntryKey(firstScheduleCard.slot.activityTag.activityTagId, firstScheduleCard.range),
      };
    }
  }

  const selectedItem = resolvedSelection?.kind === 'PLAN_ITEM'
    ? items.find((item) => item.planItemId === resolvedSelection.id)
      ?? (resolvedSelection.id === returnView?.itemId ? nearbyItem : undefined) ?? items[0]
    : undefined;
  const selectedScheduleId = resolvedSelection?.kind === 'SCHEDULE_ACTIVITY' ? resolvedSelection.id : undefined;
  const selectedSchedule = selectedScheduleId
    ? timeline.find((entry): entry is ScheduleEntry => entry.kind === 'fixed' && isScheduleCard(entry)
        && scheduleEntryKey(entry.slot.activityTag.activityTagId, entry.range) === selectedScheduleId)
    : undefined;

  function revealDetails(trigger?: HTMLElement | null) {
    if (isDesktopWorkbench) {
      if (inspectorTab !== 'detail') {
        switchInspectorTab('detail');
      }
    } else {
      drawerReturn.current = trigger ?? null;
      showDrawer('details');
    }
  }

  function selectItem(id: string) {
    if (inspectorTab === 'detail') setTabDir('none');
    setSelection({ kind: 'PLAN_ITEM', id });
    document.getElementById(`plan-item-${id}`)?.scrollIntoView({ block: 'nearest' });
    revealDetails(planItemButton(id));
  }

  function selectSchedule(id: string, trigger?: HTMLButtonElement) {
    if (inspectorTab === 'detail') setTabDir('none');
    setSelection({ kind: 'SCHEDULE_ACTIVITY', id });
    revealDetails(trigger ?? scheduleItemButton(id));
  }

  function closeDrawer() {
    if (currentDrawer.current === 'timeline') drawerReturn.current = timelineTrigger.current;
    showDrawer();
  }

  function restoreDrawerFocus(event: Event) {
    event.preventDefault();
    if (currentDrawer.current) return;
    const target = [drawerReturn.current, selectedScheduleId ? scheduleItemButton(selectedScheduleId) : undefined,
      selectedItem && planItemButton(selectedItem.planItemId), planItemsHeading.current]
      .find(canRestoreFocus);
    target?.focus({ preventScroll: true });
    drawerReturn.current = null;
  }

  function selectAdjacent(neighbors: string[]) {
    if (!planItemsHeading.current) return undefined;
    const adjacent = neighbors.find(id => canRestoreFocus(planItemButton(id)));
    setSelection(adjacent ? { kind: 'PLAN_ITEM', id: adjacent } : undefined);
    return adjacent;
  }

  function planEdit(item?: DayPlanItemVO, freeSlot?: FreeSlotVO) {
    if (!formalPlan || planCommandsDisabled) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const initialRange = item?.timeRange ?? freeSlot;
    const neighbors = item ? neighboringItemIds(items, item) : [];
    let savedItemId: string | undefined;
    let committed = false;
    let prepared: { attempt: symbol; write: PlanItemWrite } | undefined;
    function prepare(input: DayFields, attempt: symbol) {
      const timeRange = readRange(input, item?.timeRange ?? freeSlot, zone);
      if (item) {
        prepared = { attempt, write: { itemId: item.planItemId, body: updatePlanItemSchema.parse({ timeRange }) } };
        return;
      }
      const [reviewSequenceId, round] = (input.reviewSequenceId ?? '').split(':');
      const review = input.kind === 'REVIEW' ? { reviewSequenceId, round: Number(round) } : undefined;
      prepared = { attempt, write: { body: createPlanItemSchema.parse({
        timeRange, activityTagId: input.activityTagId, review,
        kind: input.kind, taskId: input.kind === 'TASK' ? input.taskId : undefined,
      }) } };
    }
    function writeFor(attempt: symbol) {
      if (prepared?.attempt !== attempt) throw new Error('缺少本次提交的数据，请重新保存。');
      return prepared.write;
    }

    async function send(attempt: symbol) {
      const write = writeFor(attempt);
      const response = write.itemId !== undefined
        ? await api.updatePlanItem(write.itemId, write.body)
        : await api.createPlanItem(date, write.body);
      savedItemId = response.data.data.planItemId;
    }

    openForm({
      title: item ? '修改计划时段' : '新增计划项', submitLabel: item ? '保存' : '新增',
      content: item ? <RangeFields businessDate={date} /> : undefined,
      defaultValues: {
        kind: item ? undefined : planTags.some(tag => tag.category === 'TASK') ? 'TASK' : 'LIFE',
        start: initialRange ? formatLocal(initialRange.startAt, zone) : '',
        end: initialRange ? formatLocal(initialRange.endAt, zone) : '',
      },
      planItemContent: item ? undefined : taskDetail =>
        <PlanItemFields date={date} freeSlot={freeSlot} tags={planTags} taskDetail={taskDetail} />,
      prepare,
      submit: (_, attempt) => send(attempt),
      afterSave: () => { committed = true; },
      restoreFocus: () => {
        const adjacentId = committed && item && !planItemButton(item.planItemId) ? selectAdjacent(neighbors) : undefined;
        const replacement = savedItemId
          ? document.getElementById(`day-track-item-${savedItemId}`) ?? planItemButton(savedItemId) : null;
        const adjacent = adjacentId ? planItemButton(adjacentId) : undefined;
        const target = [trigger, freeSlot ? replacement : null, adjacent, planItemsHeading.current].find(canRestoreFocus);
        if (target && (document.activeElement === document.body || document.activeElement?.matches('.day-timeline-drawer'))) {
          target.focus();
        }
      },
      refreshAfterConflict: true,
    });
  }

  function planRemove(item: DayPlanItemVO) {
    if (planCommandsDisabled) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const neighbors = neighboringItemIds(items, item);
    let committed = false;
    openForm({
      title: '删除计划项', submitLabel: '确认删除', danger: true,
      content: <p>从正式计划移除「{item.title}」 · {displayRange(item.timeRange, zone)}。</p>,
      submit: () => api.deletePlanItem(item.planItemId),
      refreshAfterConflict: true,
      afterSave: () => { committed = true; },
      restoreFocus: () => {
        const adjacentId = committed ? selectAdjacent(neighbors) : undefined;
        const adjacent = adjacentId ? planItemButton(adjacentId) : undefined;
        const target = [adjacent, trigger, planItemsHeading.current].find(canRestoreFocus);
        if (committed && drawer === 'details') {
          drawerReturn.current = adjacent ?? planItemsHeading.current;
          closeDrawer();
          return;
        }
        if (target && document.activeElement === document.body) target.focus();
      },
    });
  }

  const canAdjustSchedule = day.allowedActions.includes('ADJUST_SCHEDULE');
  const canAddPlanItem = day.allowedActions.includes('CREATE_PLAN_ITEM');
  const empty = !formalPlan || !items.length;
  const emptyLabel = day.relation === 'TODAY' ? '今天没有正式计划' : '此业务日期没有正式计划';
  const selectedId = selectedItem?.planItemId;
  const createInSlot = canAddPlanItem && !planCommandsDisabled && planTags.length > 0
    ? (slot: FreeSlotVO) => planEdit(undefined, slot) : undefined;
  const hasTimeline = timeline.length > 0;
  const detailTitle = selectedSchedule ? '作息活动详情' : '计划详情';

  const detail = selectedItem ? <ExecutionDetails key={selectedItem.planItemId} dayPlan
    item={selectedItem} tags={enabledTags} zone={zone} running={runningTimer}
    commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} refresh={refresh}
    future={day.relation === 'FUTURE'} headingRef={detailHeading}
    close={isDesktopWorkbench ? undefined : closeDrawer}
    openTask={selectedItem.task ? () => taskLink.current?.click() : undefined}
    planActions={{ editTime: () => planEdit(selectedItem), remove: () => planRemove(selectedItem), disabled: planCommandsDisabled }}
    taskTitle={selectedItem.task && <Link ref={taskLink} to="/tasks/$taskId" params={{ taskId: selectedItem.task.taskId }}
      hash={selectedItem.review && reviewRoundAnchor(selectedItem.review)}
      className="day-task-link" title="打开任务详情。返回后恢复本日的选中项。"
      state={{ fromDayPlan: date }} onClick={event => rememberPlan(event, {
        itemId: selectedItem.planItemId, neighborIds: neighboringItemIds(items, selectedItem),
      })}>{selectedItem.title}</Link>}
  /> : selectedSchedule && selectedScheduleId ? <ScheduleActivityDetails key={selectedScheduleId} draftId={selectedScheduleId}
    schedule={scheduleOwner(selectedSchedule)} activity={selectedSchedule.activity} date={date} zone={zone} dayRelation={day.relation}
    running={runningTimer} runningZone={timerZone} showProgress={false}
    headingRef={detailHeading} close={isDesktopWorkbench ? undefined : closeDrawer}
    commandsDisabled={commandsDisabled} timerDisabled={timerCommandsDisabled} openForm={openForm} run={(action) => void run(action)} />
    : <div className="dic2-empty-detail">
      <p>选择计划项或作息时段查看详情。</p>
    </div>;

  function movePlanSelection(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-day-select]')];
    const current = buttons.findIndex(button => button === event.target);
    if (current === -1) return;
    event.preventDefault();
    const next = buttons[current + (event.key === 'ArrowDown' ? 1 : -1)];
    if (!next) return;
    const nextItemId = next.closest<HTMLElement>('[data-plan-item]')?.dataset.planItem;
    const nextScheduleId = next.closest<HTMLElement>('[data-schedule-item]')?.dataset.scheduleItem;
    next.focus();
    if (nextItemId) setSelection({ kind: 'PLAN_ITEM', id: nextItemId });
    else if (nextScheduleId) setSelection({ kind: 'SCHEDULE_ACTIVITY', id: nextScheduleId });
  }

  function renderPlanItem(item: DayPlanItemVO) {
    const selected = item.planItemId === selectedId;
    const activeTimer = runningTimer?.ownerType === 'PLAN_ITEM' && runningTimer.ownerId === item.planItemId ? runningTimer : undefined;
    const seconds = elapsedSeconds(item.execution.segments, now);
    const rangeSeconds = (Date.parse(item.timeRange.endAt) - Date.parse(item.timeRange.startAt)) / 1000;
    const started = item.execution.segments.length > 0 || item.execution.status === 'IN_PROGRESS'
      || item.blockedActions.some(action => action.reason === 'PLAN_ITEM_TIME_RANGE_LOCKED');
    return <article key={item.planItemId} className="day-item day-formal-plan-item"
      id={`plan-item-${item.planItemId}`} data-plan-item={item.planItemId} data-kind={item.kind} data-status={item.execution.status}
      data-tone={(item.activityTag.colorKey ?? item.activityTag.builtinCode)?.toLowerCase()} data-selected={selected}
      onClick={event => {
        if (!(event.target instanceof Element) || event.target.closest('button, a, input, textarea, select, summary, .day-timer-control')) return;
        selectItem(item.planItemId);
      }}>
      <PlanCardTime range={item.timeRange} zone={zone} minutes={item.plannedMinutes} />
      <div className="day-plan-copy">
        <div className="day-result-title">
          <TimerButtons placement="leading" date={date} dayRelation={day.relation} zone={zone} item={item} running={runningTimer} runningZone={timerZone}
            commandsDisabled={timerCommandsDisabled} openForm={openForm} run={(action) => void run(action)} />
          <button type="button" className="day-item-title" aria-pressed={selected} data-day-select
            aria-haspopup={!isDesktopWorkbench ? 'dialog' : undefined} onClick={() => selectItem(item.planItemId)}>
            <span>{item.title}</span>
            {isFixedPlanItem(item, scheduleTrack) && (
              <span className="day-fixed-lock" role="img" aria-label="固定安排" title="固定安排"><Lock size={13} aria-hidden /></span>
            )}
          </button>
        </div>
        <SchedulingConflicts conflicts={item.schedulingConflicts} zone={zone} />
      </div>
      <div className="day-plan-trailing-meta">
        <LiveReading seconds={seconds} running={!!activeTimer} paused={item.execution.timerPaused}
          completed={item.execution.status === 'COMPLETED'}
          notStarted={!started && item.execution.status === 'NOT_STARTED'} timePassed={started && now >= Date.parse(item.timeRange.endAt)}
          timeUsed={seconds != null && seconds >= rangeSeconds} />
      </div>
      <div className="day-plan-timing">
        <TimerButtons placement="trailing" date={date} dayRelation={day.relation} zone={zone} item={item}
          running={runningTimer} runningZone={timerZone}
          commandsDisabled={timerCommandsDisabled} openForm={openForm} run={(action) => void run(action)} />
      </div>
    </article>;
  }

  function renderScheduleCard(entry: ScheduleEntry) {
    const { slot, range, continuedUntil, activity, previousSchedule } = entry;
    const tag = slot.activityTag;
    const schedule = scheduleOwner(entry);
    const id = scheduleEntryKey(tag.activityTagId, range);
    const selected = selectedScheduleId === id;
    const activeTimer = runningTimer?.ownerType === 'UNPLANNED_ACTIVITY'
      && runningTimer.ownerId === activity?.unplannedActivityId ? runningTimer : undefined;
    const rangeSeconds = (Date.parse(range.endAt) - Date.parse(range.startAt)) / 1000;
    const minutes = Math.floor(rangeSeconds / 60);
    const seconds = elapsedSeconds(activity?.segments ?? [], now);
    const started = !!activity?.segments.length;
    return <article key={id} id={`schedule-item-${id}`} className="day-item day-formal-plan-item day-schedule-card"
      data-schedule-item={id} data-selected={selected} data-running={Boolean(activeTimer) || undefined}
      data-tone={(tag.colorKey ?? tag.builtinCode)?.toLowerCase()}
      onClick={event => {
        if (!(event.target instanceof Element) || event.target.closest('button, a, input, textarea, select, summary, .day-timer-control')) return;
        selectSchedule(id);
      }}>
      <PlanCardTime range={range} zone={zone} minutes={minutes} />
      <div className="day-plan-copy">
        <div className="day-result-title">
          <TimerButtons placement="leading" date={date} dayRelation={day.relation} zone={zone} activity={activity} schedule={schedule} running={runningTimer}
            runningZone={timerZone} commandsDisabled={timerCommandsDisabled} openForm={openForm} run={(action) => void run(action)} />
          <button type="button" className="day-item-title day-timeline-fixed-title" data-day-select aria-pressed={selected}
            aria-haspopup={!isDesktopWorkbench ? 'dialog' : undefined} onClick={event => selectSchedule(id, event.currentTarget)}>
            <span>{schedule.name}</span>
            {!previousSchedule && slot.fixedOccupation && (
              <span className="day-fixed-lock" role="img" aria-label="固定占用" title="固定占用"><Lock size={13} aria-hidden /></span>
            )}
          </button>
        </div>
        {(previousSchedule || slot.continuedFrom || continuedUntil) && (
          <div className="day-schedule-tags">
            {previousSchedule && <span className="day-plan-fixed">原作息时段</span>}
            {slot.continuedFrom && <span className="day-plan-fixed">自前一天 {slot.continuedFrom}</span>}
            {continuedUntil && <span className="day-plan-fixed">延续至次日 {continuedUntil}</span>}
          </div>
        )}
      </div>
      <div className="day-plan-trailing-meta">
        {(!activity?.executionResult || started) && <LiveReading seconds={seconds} running={!!activeTimer}
          isScheduleRunning={!!activeTimer}
          completed={activity?.executionResult === 'COMPLETED'}
          paused={activity?.timerPaused} notStarted={!started && !activity?.executionResult}
          timePassed={started && now >= Date.parse(range.endAt)} timeUsed={seconds != null && seconds >= rangeSeconds} />}
      </div>
      <div className="day-plan-timing">
        <TimerButtons placement="trailing" date={date} dayRelation={day.relation} zone={zone} activity={activity}
          schedule={schedule} running={runningTimer}
          runningZone={timerZone} commandsDisabled={timerCommandsDisabled} openForm={openForm} run={(action) => void run(action)} />
      </div>
    </article>;
  }

  function renderTimeline(withItems = false) {
    return <OrderedDayTimeline entries={timeline} zone={zone}
      selectedId={selectedId} selectedScheduleId={selectedScheduleId}
      runningOwnerId={runningTimer?.ownerId}
      createInSlot={createInSlot}
      select={selectItem} selectSchedule={selectSchedule} renderItem={withItems ? renderPlanItem : undefined}
      renderSchedule={withItems ? renderScheduleCard : undefined}
      onKeyDown={withItems ? movePlanSelection : undefined} />;
  }

  const drawerView = drawer ?? lastDrawer.current;
  const currentStageName = sameDayRunning?.ownerName
    ?? (activeEntry?.kind === 'task' ? activeEntry.item.title
      : activeEntry?.kind === 'fixed' ? activeEntry.slot.activityTag.name
      : activeEntry?.kind === 'free' ? '当前空闲时段' : undefined);
  const currentStageRange = activeEntry ? displayRange(activeEntry.range, zone) : undefined;
  const sameDayRunningSeconds = sameDayRunning
    ? Math.max(0, Math.floor((now - Date.parse(sameDayRunning.startedAt)) / 1000)) : null;

  const focusContent = (sameDayRunning || currentStageName) ? (
    <div className="dic2-focus-inner">
      <div className="dc1-focus-main">
        <span className="dc1-focus-dot" data-running={Boolean(sameDayRunning) || undefined} aria-hidden="true" />
        <div className="dc1-focus-copy">
          <div className="dc1-focus-title-row">
            <strong>{currentStageName}</strong>
            {sameDayRunning && (
              <span className="dc1-focus-badge">
                {sameDayRunning.ownerType === 'UNPLANNED_ACTIVITY' ? '计时中 · 计入计划外投入' : '计时中'}
              </span>
            )}
            {!sameDayRunning && currentStageRange && (
              <span className="dc1-focus-range">当前时段 {currentStageRange}</span>
            )}
          </div>
          {sameDayRunning && sameDayRunningSeconds != null && (
            <span className="dc1-focus-elapsed">已用 {displayDuration(sameDayRunningSeconds)}</span>
          )}
        </div>
      </div>
      {(sameDayRunning) && (
        <div className="dc1-focus-actions">
          <button type="button" className="button-secondary" disabled={timerCommandsDisabled}
            onClick={() => void run(stopTimerAction(sameDayRunning, true))}>暂停计时</button>
          {sameDayRunning.ownerType === 'PLAN_ITEM' && (
            <button type="button" className="button-secondary" onClick={() => selectItem(sameDayRunning.ownerId)}>定位</button>
          )}
        </div>
      )}
    </div>
  ) : (
    <div className="dic2-focus-inner">
      <div className="dc1-focus-main">
        <span className="dc1-focus-dot" aria-hidden="true" />
        <div className="dc1-focus-copy">
          <div className="dc1-focus-title-row">
            <strong>{items.length > 0 ? `共 ${items.length} 项计划` : '当前无进行中的时段'}</strong>
          </div>
        </div>
      </div>
    </div>
  );

  return <main className="day-page day-formal-page page-frame">
    <DayNotesSection businessDate={date} future={day.relation === 'FUTURE'} displayMode="compact-strip"
      renderHeader={(_, notesAction) => (
        <BreakTimer date={date} zone={zone} disabled={timerCommandsDisabled} openForm={openForm} renderAction={breakAction =>
          <DateBar day={day} headingRef={heading} planActions={{
            schedule: canAdjustSchedule ? { disabled: commandsDisabled, onClick: () => setAdjustSchedule(current => ({
              id: current && current.phase !== 'saved' ? current.id : crypto.randomUUID(), phase: 'open',
            })) } : undefined,
            review: day.relation !== 'FUTURE',
            notes: isDesktopWorkbench
              ? { disabled: commandsDisabled, onClick: () => switchInspectorTab('notes') }
              : { ...notesAction, disabled: notesAction.disabled || commandsDisabled },
            breakAction,
            timeline: !isDesktopWorkbench && hasTimeline ? {
              expanded: drawer === 'timeline',
              triggerRef: timelineTrigger,
              onClick: () => showDrawer('timeline'),
            } : undefined,
            create: formalPlan ? (canAddPlanItem ? {
              label: '新增计划项', opensDialog: true, disabled: planCommandsDisabled || !planTags.length, onClick: () => planEdit(),
            } : undefined) : day.relation !== 'PAST' ? {
              label: '创建正式计划', opensDialog: false, disabled: planCommandsDisabled,
              onClick: () => run({ title: '创建正式计划', submitLabel: '创建', submit: () => api.createDayPlan(date) }),
            } : undefined,
          }} />} />
      )} />

    <ConnectionReadStatus time={plan.dataUpdatedAt} />
    {plan.error && <div className="day-alert" role="alert">{errorMessage(plan.error)} 当前显示上次读取的数据。
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>}
    {!day.scheduleConfigured && <div className="day-schedule-notice">
      <p className="day-alert"><TriangleAlert size={16} aria-hidden />作息未配置。</p>
      <Link to="/schedule" className="button-secondary">前往作息配置</Link>
    </div>}
    {runningTimer && runningOwnerDate && runningOwnerDate !== date && <section className="day-alert day-crossday-banner" aria-label="未结束计时">
      <span className="day-crossday-text">「{runningTimer.ownerName}」仍在计时 · {runningTimer.businessDate} {timerZone ? formatLocal(runningTimer.startedAt, timerZone).slice(11) : ''}</span>
      <div className="day-crossday-actions">
        <Link to="/day/$date" params={{ date: runningOwnerDate }} className="button-secondary">查看原日期</Link>
        <button type="button" className="button-secondary" disabled={timerCommandsDisabled} onClick={() => void run(stopTimerAction(runningTimer))}>现在停止</button>
        <button type="button" className="button-secondary" disabled={timerCommandsDisabled || timerReadPending}
          onClick={() => void correctReminder(runningTimer.segmentId)}>修正结束时刻</button>
      </div>
    </section>}

    {!isDesktopWorkbench && (sameDayRunning || currentStageName) && (
      <section className="dc1-focus-bar" aria-label="当前进行中阶段">
        {focusContent}
      </section>
    )}

    {timerReadError && <div role="status" className="day-alert">{timerReadError}</div>}

    <div className="day-workbench-grid" data-desktop={isDesktopWorkbench || undefined}>
      <div className="day-main">
        <section className="day-plan-list" aria-labelledby="day-plan-items-heading">
          <h2 id="day-plan-items-heading" className="sr-only" ref={planItemsHeading} tabIndex={-1}>计划项</h2>
          {empty && (
            <div className="day-empty-inline-guide" role="status">
              <Calendar size={15} aria-hidden />
              <span>{formalPlan ? '今日尚未安排正式计划项，可在下方空档点击「+ 安排」或顶栏新增。' : `${emptyLabel}，可先创建正式计划再排程。`}</span>
            </div>
          )}
          {hasTimeline ? renderTimeline(true) : (
            <div className="day-item-list" onKeyDown={movePlanSelection}>
              {timeline.map(entry => entry.kind === 'task' ? renderPlanItem(entry.item)
                : entry.kind === 'fixed' && isScheduleCard(entry) ? renderScheduleCard(entry) : null)}
            </div>
          )}
        </section>
      </div>

      {isDesktopWorkbench && (
        <aside className="dic2-rail" aria-label="当日工作栏">
          <div className="dic2-panel">
            <section className="dic2-focus-header" aria-label="当前进行中阶段">
              {focusContent}
            </section>

            <div className="dic2-tabs-wrap">
              <div className="pts2-seg-track dic2-seg-full" role="tablist" aria-label="工作栏视图切换">
                {indicatorStyle.width > 0 && (
                  <span
                    className="pts2-seg-indicator"
                    style={{
                      width: `${indicatorStyle.width}px`,
                      transform: `translateX(${indicatorStyle.left}px)`,
                    }}
                    aria-hidden="true"
                  />
                )}
                <button
                  ref={el => { tabRefs.current.detail = el; }}
                  type="button"
                  role="tab"
                  id="dic2-tab-detail"
                  aria-selected={inspectorTab === 'detail'}
                  aria-controls="dic2-panel-detail"
                  className="pts2-seg-btn"
                  onClick={() => switchInspectorTab('detail')}
                >
                  <SlidersHorizontal size={13.5} aria-hidden="true" />
                  <span>选中项详情</span>
                </button>
                <button
                  ref={el => { tabRefs.current.notes = el; }}
                  type="button"
                  role="tab"
                  id="dic2-tab-notes"
                  aria-selected={inspectorTab === 'notes'}
                  aria-controls="dic2-panel-notes"
                  className="pts2-seg-btn"
                  onClick={() => switchInspectorTab('notes')}
                >
                  <FileText size={13.5} aria-hidden="true" />
                  <span>当日备注</span>
                </button>
              </div>
            </div>

            <div className="dic2-body">
              {inspectorTab === 'detail' ? (
                <div
                  key={`detail-${selectedId ?? selectedScheduleId ?? 'none'}`}
                  id="dic2-panel-detail"
                  role="tabpanel"
                  aria-labelledby="dic2-tab-detail"
                  className="pts2-panel-slide dic2-detail-slot"
                  data-dir={tabDir !== 'none' ? tabDir : undefined}
                >
                  {detail}
                </div>
              ) : (
                <div
                  key="notes-panel"
                  id="dic2-panel-notes"
                  role="tabpanel"
                  aria-labelledby="dic2-tab-notes"
                  className="pts2-panel-slide dic2-notes-slot"
                  data-dir={tabDir !== 'none' ? tabDir : undefined}
                >
                  <DayNotesSection businessDate={date} future={day.relation === 'FUTURE'} displayMode="default" />
                </div>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>

    {!isDesktopWorkbench && <Dialog open={drawer === 'timeline' || (drawer === 'details' && Boolean(selectedItem || selectedSchedule) && (!restorePending.current || Boolean(returnItem)))}
      onOpenChange={open => { if (!open) closeDrawer(); }}>
      <DialogContent ref={drawerContent} className={`day-plan-drawer day-${drawerView ?? 'timeline'}-drawer`}
        overlayClassName="day-drawer-overlay" aria-describedby={undefined} showCloseButton={false}
        onPointerDownOutside={ignoreTriggerPointerOutside(timelineTrigger, drawerReturn)}
        onCloseAutoFocus={restoreDrawerFocus} onOpenAutoFocus={event => {
          event.preventDefault();
          focusDrawer();
        }}>
        {drawerView === 'timeline' ? <>
          <header className="day-drawer-heading">
            <DialogTitle ref={timelineHeading} tabIndex={-1}>时间轴</DialogTitle>
            <DialogClose asChild><Button type="button" variant="ghost" size="icon-sm" aria-label="关闭时间轴"><X aria-hidden /></Button></DialogClose>
          </header>
          <div className="day-drawer-scroll">{renderTimeline()}</div>
        </> : <>
          <DialogTitle ref={drawerTitle} tabIndex={-1} className="sr-only">{detailTitle}</DialogTitle>
          {detail}
        </>}
      </DialogContent>
    </Dialog>}

    {adjustSchedule && <ExceptionEditor key={adjustSchedule.id} day={day} tags={enabledTags} existing={data.scheduleException}
      open={adjustSchedule.phase === 'open'} suspended={commandsDisabled || !canAdjustSchedule}
      close={saved => setAdjustSchedule(current => current?.id === adjustSchedule.id
        ? { ...current, phase: saved ? 'saved' : 'closing' } : current)}
      onClosed={() => setAdjustSchedule(current => current?.id === adjustSchedule.id && current.phase !== 'open' ? undefined : current)}
      reload={() => refresh(false, true)} />}

    {forms.map((form, index) => <DayDialog key={form.dialogId} action={form} close={() => closeForm(form.dialogId)} refresh={refresh} zone={zone}
      correctTimer={index === 0 ? correctTimer : undefined} />)}
  </main>;
}
