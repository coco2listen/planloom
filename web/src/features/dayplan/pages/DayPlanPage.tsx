import { DayNotesSection } from '../../dayreview/components/DayNotesSection';
import { DeletionNoticeContext } from '../../../components/common/DesignFeedback';
import { useServiceUnavailable } from '../../../app/service-health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Calendar, Circle, Clock3, Hourglass, PanelRightClose, PanelRightOpen, Pause, Play, TimerOff, TriangleAlert, X } from 'lucide-react';
import { useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { TimeRange } from '../../../types/business-time';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '../../../components/ui/dialog';
import * as api from '../api/dayplan';
import { createPlanItemSchema, updatePlanItemSchema } from '../api/validation';
import { useDueReviewRounds } from '../../repetition/api/repetition';
import { reviewRoundAnchor } from '../../repetition/components/ReviewRoundDetails';
import type { CreatePlanItemDTO, DayPlanItemVO, FreeSlotVO, UpdatePlanItemDTO } from '../types/dayplan';
import type { ExecutionSegmentVO, UnplannedActivityVO } from '../../execution/types/execution';
import { createUnplannedForm, ExecutionDetails, ScheduleActivityDetails, stopTimerAction, TimerButtons } from '../../execution/components/ExecutionDetails';
import { DayDialog, DayRecoveryNotice, errorMessage, RangeFields, readRange, type DayFields } from '../components/DayDialog';
import { ExceptionEditor } from '../components/ExceptionEditor';
import { BreakTimer } from '../components/BreakTimer';
import { DateBar } from '../components/DayFrame';
import { displayDuration, displayRange, formatLocal, matchesLocalPoint } from '../../../lib/business-time';
import { dayTimelineEntries, isFixedPlanItem, isScheduleCard, OrderedDayTimeline, scheduleEntryKey, type ScheduleEntry } from '../components/OrderedDayTimeline';
import { PlanVersions } from '../components/PlanVersions';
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

type Selection = { kind: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY' | 'SCHEDULE_ACTIVITY'; id: string };
type DayDrawer = 'timeline' | 'details' | 'versions';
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

function activityTime(activity: UnplannedActivityVO, zone: string) {
  const ended = activity.segments.filter(segment => segment.endedAt && !segment.voidSource);
  const single = ended.length === 1 ? ended[0] : undefined;
  return single?.endedAt
    ? displayRange({ startAt: single.startedAt, endAt: single.endedAt }, zone)
    : ended.length ? `${ended.length} 个时段` : '—';
}

function elapsedSeconds(segments: ExecutionSegmentVO[], now: number) {
  const valid = segments.filter(segment => !segment.voided);
  if (!valid.length) return null;
  const milliseconds = valid.reduce((sum, segment) => sum + Math.max(0,
    (segment.endedAt ? Date.parse(segment.endedAt) : now) - Date.parse(segment.startedAt)), 0);
  return Math.floor(milliseconds / 1000);
}

function LiveReading({ seconds, running, paused, notStarted, timeUsed, timePassed }: {
  seconds: number | null;
  running?: boolean;
  paused?: boolean;
  notStarted?: boolean;
  timeUsed?: boolean;
  timePassed?: boolean;
}) {
  const remainder = seconds != null && seconds >= 60 ? seconds % 60 : 0;
  return <div className="day-live-reading">
    <span>{seconds == null ? '未记录耗时' : '已用 ' + displayDuration(seconds)}
      {!!remainder && ' ' + remainder + ' 秒'}</span>
    {running && <span><Play aria-hidden />计时中</span>}
    {paused && <span><Pause aria-hidden />已暂停</span>}
    {notStarted && <span><Circle aria-hidden />未开始</span>}
    {timePassed && <span><TimerOff aria-hidden />计划时段已过</span>}
    {timeUsed && <span><Hourglass aria-hidden />本项时长已用完</span>}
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
  const detailsTrigger = useRef<HTMLButtonElement>(null);
  const timelineHeading = useRef<HTMLHeadingElement>(null);
  const drawerReturn = useRef<HTMLElement | null>(null);
  const drawerTitle = useRef<HTMLHeadingElement>(null);
  const drawerContent = useRef<HTMLDivElement>(null);
  const inlineDetailBody = useRef<HTMLDivElement>(null);
  const inlineDetailScroll = useRef<{ body: Element; top: number } | null>(null);
  const announceDeletion = useContext(DeletionNoticeContext);
  const activityHeading = useRef<HTMLHeadingElement>(null);
  const { plan, tags, refresh } = useDay(date);
  const timerDate = plan.data?.runningTimer?.businessDate ?? date;
  const dueRounds = useDueReviewRounds(date, plan.data?.day.allowedActions.includes('CREATE_PLAN_ITEM') === true);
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
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const [drawer, setDrawer] = useState<DayDrawer | undefined>(returnView ? 'details' : undefined);
  const currentDrawer = useRef(drawer);
  const lastDrawer = useRef(drawer);
  const inlineDetails = useViewportAtLeast(720);
  const inlineTimeline = useViewportAtLeast(1024);
  const [showVersions, setShowVersions] = useState(false);
  const [adjustSchedule, setAdjustSchedule] = useState<{ id: string; phase: 'open' | 'closing' | 'saved' }>();
  const { forms, pending: commandPending, recovery, checkingWorkspace, resumeRecovery, openForm, closeForm, run, correctTimer,
    correctReminder, timerReadPending, timerReadError } = useExecutionCommands(
      refresh, async () => (await plan.refetch({ throwOnError: true })).data,
    );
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
    if (inlineDetails && drawer === 'details') {
      setDetailsExpanded(true);
      showDrawer();
    } else if ((inlineTimeline && drawer === 'timeline') || (inlineDetails && drawer === 'versions')) {
      showDrawer();
    }
  }, [drawer, inlineDetails, inlineTimeline]);
  useLayoutEffect(() => {
    if (detailsExpanded && !showVersions) {
      const saved = inlineDetailScroll.current;
      if (saved && inlineDetailBody.current?.contains(saved.body)) saved.body.scrollTop = saved.top;
    }
  }, [detailsExpanded, showVersions, inlineDetails]);

  function rememberDetailScroll() {
    const body = inlineDetailBody.current?.querySelector('.day-compact-body');
    if (body) inlineDetailScroll.current = { body, top: body.scrollTop };
  }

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

  if (!data) return <main className="day-page page-frame">
    <ConnectionReadStatus time={plan.dataUpdatedAt} />
    {plan.error ? <div role="alert" className="day-alert">{errorMessage(plan.error)}
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>
      : <p role="status">正在读取日计划…</p>}
  </main>;

  const { day, items, formalPlan, runningTimer, scheduleTrack, freeSlots, unplannedActivities, scheduleActivities } = data;
  const zone = day.zoneId;
  const now = Date.parse(data.businessNow ?? day.startAt);
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;
  const runningOwnerDate = runningTimer?.ownerBusinessDate ?? runningTimer?.businessDate;
  const enabledTags = (tags.data ?? []).filter((tag) => !tag.disabledAt);
  const planTags = enabledTags.filter(tag => tag.category === 'TASK' || tag.includeInPlan);
  const commandsDisabled = disconnected || commandPending || plan.isError;
  const planCommandsDisabled = commandsDisabled || checkingWorkspace || !!recovery;
  const timerCommandsDisabled = commandsDisabled || checkingWorkspace || !!recovery;
  const selectedItem = selection?.kind === 'PLAN_ITEM'
    ? items.find((item) => item.planItemId === selection.id)
      ?? (selection.id === returnView?.itemId ? nearbyItem : undefined) ?? items[0]
    : selection ? undefined : items[0];
  const selectedActivity = selection?.kind === 'UNPLANNED_ACTIVITY'
    ? unplannedActivities.find((activity) => activity.unplannedActivityId === selection.id) : undefined;
  const timeline = dayTimelineEntries(items, scheduleTrack, freeSlots, scheduleActivities);
  const selectedScheduleId = selection?.kind === 'SCHEDULE_ACTIVITY' ? selection.id : undefined;
  const selectedSchedule = timeline.find((entry): entry is ScheduleEntry => entry.kind === 'fixed' && isScheduleCard(entry)
    && scheduleEntryKey(entry.slot.activityTag.activityTagId, entry.range) === selectedScheduleId);
  function revealDetails(trigger?: HTMLElement | null) {
    if (inlineDetails) {
      setDetailsExpanded(true);
      if (drawer === 'timeline') {
        drawerReturn.current = trigger ?? null;
        showDrawer();
      }
    } else {
      drawerReturn.current = trigger === detailsTrigger.current ? null : trigger ?? null;
      showDrawer('details');
    }
  }

  function selectItem(id: string) {
    setSelection({ kind: 'PLAN_ITEM', id });
    document.getElementById(`plan-item-${id}`)?.scrollIntoView({ block: 'nearest' });
    revealDetails(planItemButton(id));
  }

  function selectSchedule(id: string, trigger?: HTMLButtonElement) {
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
    const target = [drawerReturn.current, selectedScheduleId ? scheduleItemButton(selectedScheduleId) : undefined, detailsTrigger.current,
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
    const neighbors = item ? neighboringItemIds(items, item) : [];
    let savedItemId: string | undefined;
    let committed = false;
    let prepared: { attempt: symbol; write: PlanItemWrite } | undefined;
    const basePlanVersion = formalPlan.planVersion;
    const schedulableRounds = (dueRounds.data?.items ?? []).filter(round => round.reviewSchedulable.result === 'REVIEW_SCHEDULABLE');
    function prepare(input: DayFields, attempt: symbol) {
      const timeRange = readRange(input, item?.timeRange ?? freeSlot, zone);
      if (item) {
        prepared = { attempt, write: { itemId: item.planItemId, body: updatePlanItemSchema.parse({ timeRange }) } };
        return;
      }
      const selected = schedulableRounds.find(round => round.reviewSequenceId === input.reviewSequenceId);
      if (input.kind === 'REVIEW' && !selected) throw new Error('请选择可排程的复习轮次');
      const review = input.kind === 'REVIEW' && selected
        ? { reviewSequenceId: selected.reviewSequenceId, round: selected.round } : undefined;
      prepared = { attempt, write: { body: createPlanItemSchema.parse({
        basePlanVersion, timeRange, activityTagId: input.activityTagId, review,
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

    async function observe(attempt: symbol) {
      const write = writeFor(attempt);
      const day = (await api.getDayPlan(date)).data.data;
      const matchesRange = (row: Pick<DayPlanItemVO, 'timeRange'>) => {
        const { start, end } = write.body.timeRange;
        return matchesLocalPoint(row.timeRange.startAt, start, day.day.zoneId)
          && matchesLocalPoint(row.timeRange.endAt, end, day.day.zoneId);
      };
      if (write.itemId !== undefined) {
        const current = day.items.find(row => row.planItemId === write.itemId);
        if (current && matchesRange(current)) return true;
        const { entry, olderVersionsAvailable } = await api.findPlanVersion(date, basePlanVersion, version =>
          version.changes.some(change => change.kind === 'MOVED' && change.planItemId === write.itemId)
          && version.items.some(row => row.planItemId === write.itemId && matchesRange(row)));
        if (entry) return `正式计划第 ${entry.versionNo} 版包含所填时段，当前计划已有其他变更。`;
        const fact = current ? '当前计划项时段为 ' + displayRange(current.timeRange, day.day.zoneId) + '。' : '当前计划已无此项。';
        return fact + (olderVersionsAvailable ? '自动核实最多检查五页正式计划历史。' : '');
      }
      const { kind, taskId, activityTagId, review } = write.body;
      const candidates = day.items.filter(row => row.kind === kind && (kind !== 'TASK' || row.task?.taskId === taskId)
        && row.activityTag.activityTagId === activityTagId && row.review?.reviewSequenceId === review?.reviewSequenceId
        && row.review?.round === review?.round && matchesRange(row));
      return candidates.length ? `当前计划有 ${candidates.length} 个相符的计划项。请核对现有安排。`
        : '当前计划未找到相符的计划项，原请求结果待核实。';
    }
    openForm({
      title: item ? '修改计划时段' : '新增计划项', submitLabel: item ? '保存' : '新增',
      content: item
        ? <RangeFields start={formatLocal(item.timeRange.startAt, zone)} end={formatLocal(item.timeRange.endAt, zone)} />
        : undefined,
      defaultValues: item ? undefined : { kind: planTags.some(tag => tag.category === 'TASK') ? 'TASK' : 'LIFE' },
      planItemContent: item ? undefined : taskDetail =>
        <PlanItemFields freeSlot={freeSlot} tags={planTags} zone={zone} nextPlanVersion={formalPlan.versionNo + 1}
          taskDetail={taskDetail} dueRounds={schedulableRounds} />,
      prepare,
      submit: (_, attempt) => send(attempt),
      readResult: (_, attempt) => observe(attempt),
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
      submit: () => api.deletePlanItem(item.planItemId, item.planVersion),
      readResult: async () => {
        const day = (await api.getDayPlan(date)).data.data;
        if (day.items.some(row => row.planItemId === item.planItemId)) return '当前计划仍包含该计划项。';
        const { entry, olderVersionsAvailable } = await api.findPlanVersion(date, item.planVersion, version =>
          version.changes.some(change => change.planItemId === item.planItemId && change.kind === 'REMOVED'));
        return entry ? true : '当前计划已无此项。原移除操作仍待核实。'
          + (olderVersionsAvailable ? '自动核实最多检查五页正式计划历史。' : '');
      },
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

  const hasUnplannedCreate = day.allowedActions.includes('CREATE_UNPLANNED_ACTIVITY');
  const canAdjustSchedule = day.allowedActions.includes('ADJUST_SCHEDULE');
  const canAddPlanItem = day.allowedActions.includes('CREATE_PLAN_ITEM');
  const empty = !formalPlan || !items.length;
  const emptyLabel = day.relation === 'TODAY' ? '今天没有正式计划' : '此业务日期没有正式计划';
  const showUnplanned = day.relation !== 'FUTURE';
  const selectedId = selectedItem?.planItemId;
  const createInSlot = canAddPlanItem && !planCommandsDisabled && planTags.length > 0
    ? (slot: FreeSlotVO) => planEdit(undefined, slot) : undefined;
  const hasTimeline = timeline.length > 0;
  const detailTitle = selectedSchedule ? '作息活动详情' : selectedActivity ? '计划外活动详情' : '计划详情';
  const detail = selectedItem ? <ExecutionDetails key={selectedItem.planItemId} dayPlan
    item={selectedItem} tags={enabledTags} zone={zone} running={runningTimer}
    commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} refresh={refresh}
    future={day.relation === 'FUTURE'} headingRef={detailHeading}
    close={inlineDetails ? undefined : closeDrawer}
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
    running={runningTimer} runningZone={timerZone}
    elapsed={elapsedSeconds(selectedSchedule.activity?.segments ?? [], now) ?? undefined}
    headingRef={detailHeading} close={inlineDetails ? undefined : closeDrawer}
    commandsDisabled={commandsDisabled} timerDisabled={timerCommandsDisabled} openForm={openForm} run={(action) => void run(action)} />
    : selectedActivity && <ExecutionDetails key={selectedActivity.unplannedActivityId} dayPlan
    activity={selectedActivity} tags={enabledTags} zone={zone} running={runningTimer} headingRef={detailHeading}
    close={inlineDetails ? undefined : closeDrawer}
    commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} refresh={refresh}
    reportActivityDeletion={announceDeletion} restoreActivityListFocus={() => {
      if (drawer === 'details') {
        drawerReturn.current = activityHeading.current;
        closeDrawer();
      } else {
        activityHeading.current?.focus();
      }
    }} />;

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
            aria-haspopup={!inlineDetails ? 'dialog' : undefined} onClick={() => selectItem(item.planItemId)}>{item.title}</button>
        </div>
        {isFixedPlanItem(item, scheduleTrack) && <span className="day-plan-fixed">固定安排</span>}
        <LiveReading seconds={seconds} running={!!activeTimer} paused={item.execution.timerPaused}
          notStarted={!started && item.execution.status === 'NOT_STARTED'} timePassed={started && now >= Date.parse(item.timeRange.endAt)}
          timeUsed={seconds != null && seconds >= rangeSeconds} />
        {item.execution.status === 'INCOMPLETE' && <span className="day-plan-status">本次未完成</span>}
        <SchedulingConflicts conflicts={item.schedulingConflicts} zone={zone} />
      </div>
      <div className="day-plan-timing">
        <TimerButtons placement="trailing" date={date} dayRelation={day.relation} zone={zone} item={item}
          running={runningTimer} runningZone={timerZone} elapsed={seconds ?? undefined}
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
      data-schedule-item={id} data-selected={selected} data-tone={(tag.colorKey ?? tag.builtinCode)?.toLowerCase()}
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
            aria-haspopup={!inlineDetails ? 'dialog' : undefined} onClick={event => selectSchedule(id, event.currentTarget)}>
            {schedule.name}
          </button>
        </div>
        {activity?.executionResult === 'INCOMPLETE' && <span className="day-plan-status">本次未完成</span>}
        <span className="day-plan-fixed">{previousSchedule ? '原作息时段' : slot.fixedOccupation ? '固定占用' : '作息安排'}</span>
        {slot.continuedFrom && <span className="day-plan-fixed">自前一天 {slot.continuedFrom}</span>}
        {continuedUntil && <span className="day-plan-fixed">延续至次日 {continuedUntil}</span>}
        {(!activity?.executionResult || started) && <LiveReading seconds={seconds} running={!!activeTimer}
          paused={activity?.timerPaused} notStarted={!started && !activity?.executionResult}
          timePassed={started && now >= Date.parse(range.endAt)} timeUsed={seconds != null && seconds >= rangeSeconds} />}
      </div>
      <div className="day-plan-timing">
        <TimerButtons placement="trailing" date={date} dayRelation={day.relation} zone={zone} activity={activity}
          schedule={schedule} running={runningTimer} elapsed={seconds ?? undefined}
          runningZone={timerZone} commandsDisabled={timerCommandsDisabled} openForm={openForm} run={(action) => void run(action)} />
      </div>
    </article>;
  }

  function renderTimeline(withItems = false) {
    return <OrderedDayTimeline entries={timeline} zone={zone}
      selectedId={selectedId} selectedScheduleId={selectedScheduleId} createInSlot={createInSlot}
      select={selectItem} selectSchedule={selectSchedule} renderItem={withItems ? renderPlanItem : undefined}
      renderSchedule={withItems ? renderScheduleCard : undefined}
      onKeyDown={withItems ? movePlanSelection : undefined} />;
  }

  const versionsExpanded = inlineDetails ? showVersions : drawer === 'versions';
  const drawerView = drawer ?? lastDrawer.current;

  function renderVersions() {
    return <PlanVersions date={date} zone={zone} close={inlineDetails ? () => setShowVersions(false) : closeDrawer}
      select={selectItem} inDrawer={!inlineDetails} />;
  }

  return <main className="day-page day-formal-page page-frame">
    <DateBar day={day} headingRef={heading} controls={<BreakTimer date={date} disabled={timerCommandsDisabled} openForm={openForm} />}
      planActions={{
        schedule: canAdjustSchedule ? { disabled: commandsDisabled, onClick: () => setAdjustSchedule(current => ({
          id: current && current.phase !== 'saved' ? current.id : crypto.randomUUID(), phase: 'open',
        })) } : undefined,
        versions: formalPlan ? { expanded: versionsExpanded, onClick: () => {
          if (inlineDetails) {
            if (!showVersions && detailsExpanded) rememberDetailScroll();
            setShowVersions(value => !value);
          } else {
            drawerReturn.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            showDrawer('versions');
          }
        } } : undefined,
        review: day.relation !== 'FUTURE',
        create: canAddPlanItem ? { disabled: planCommandsDisabled || !planTags.length, onClick: () => planEdit() } : undefined,
      }} />
    <ConnectionReadStatus time={plan.dataUpdatedAt} />
    {plan.error && <div className="day-alert" role="alert">{errorMessage(plan.error)} 当前显示上次读取的数据。
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>}
    {!day.scheduleConfigured && <div className="day-schedule-notice">
      <p className="day-alert"><TriangleAlert size={16} aria-hidden />作息未配置。配置作息后，Plan Tomorrow 才能排程。</p>
      <Link to="/schedule" className="button-secondary">前往作息配置</Link>
    </div>}
    <DayNotesSection businessDate={date} future={day.relation === 'FUTURE'} />
    {recovery && !forms.length && !commandPending && <DayRecoveryNotice recovery={recovery} resume={resumeRecovery} />}
    {runningTimer && runningOwnerDate && runningOwnerDate !== date && <section className="day-alert day-row" aria-label="未结束计时">
      <span>「{runningTimer.ownerName}」仍在计时 · {runningTimer.businessDate} · {timerZone ? formatLocal(runningTimer.startedAt, timerZone).replace('T', ' ') : runningTimer.startedAt}</span>
      <Link to="/day/$date" params={{ date: runningOwnerDate }} className="day-link">查看原业务日期</Link>
      <button type="button" className="day-link" disabled={timerCommandsDisabled} onClick={() => void run(stopTimerAction(runningTimer))}>现在停止</button>
      <button type="button" className="day-link" disabled={timerCommandsDisabled || timerReadPending}
        onClick={() => void correctReminder(runningTimer.segmentId)}>修正结束时刻</button>
    </section>}
    {timerReadError && <div role="status" className="day-alert">{timerReadError}</div>}
    <div className="day-plan-grid" data-has-detail={inlineDetails && Boolean(showVersions || detail)}
      data-details-collapsed={inlineDetails && !showVersions && Boolean(detail) && !detailsExpanded}>
      <div className="day-main">
        <section className="day-plan-list" aria-labelledby="day-plan-items-heading">
          <h2 id="day-plan-items-heading" className="sr-only" ref={planItemsHeading} tabIndex={-1}>计划项</h2>
          {!inlineTimeline && (hasTimeline || (!inlineDetails && detail)) && <div className="day-view-actions">
            {hasTimeline && <Button ref={timelineTrigger} variant="ghost" size="icon-sm" className="day-timeline-trigger" type="button"
              aria-label="打开时间轴" title="时间轴" aria-haspopup="dialog" aria-expanded={drawer === 'timeline'}
              onClick={() => showDrawer('timeline')}><Clock3 aria-hidden /></Button>}
            {!inlineDetails && detail && drawer !== 'details' && <Button ref={detailsTrigger} variant="ghost" size="icon-sm" type="button"
              aria-label="显示详情" title="显示详情" aria-haspopup="dialog" onClick={event => revealDetails(event.currentTarget)}>
              <PanelRightOpen aria-hidden />
            </Button>}
          </div>}
          {inlineTimeline && hasTimeline && renderTimeline(true)}
          {!inlineTimeline && <div className="day-item-list" onKeyDown={movePlanSelection}>
            {timeline.map(entry => entry.kind === 'task' ? renderPlanItem(entry.item)
              : entry.kind === 'fixed' && isScheduleCard(entry) ? renderScheduleCard(entry) : null)}
          </div>}
          {empty && <div className="day-empty">
            <Calendar size={24} aria-hidden />
            <p>{formalPlan ? '此业务日期没有计划项' : emptyLabel}</p>
          </div>}
        </section>
        {showUnplanned && <section className="day-plan-card day-unplanned-card" data-empty={!unplannedActivities.length}
          aria-labelledby="day-unplanned-heading">
          <header className="day-panel-title">
            <h2 id="day-unplanned-heading" ref={activityHeading} tabIndex={-1}>计划外活动</h2>
            {hasUnplannedCreate && <button type="button" className="button-secondary"
              disabled={commandsDisabled || !enabledTags.length}
              onClick={() => openForm(createUnplannedForm(date, enabledTags))}>记录计划外活动</button>}
          </header>
          {!unplannedActivities.length && <p>暂无计划外活动</p>}
          <div className="day-item-list">{unplannedActivities.map((activity) => <article key={activity.unplannedActivityId}
            className="day-item day-activity" data-selected={activity.unplannedActivityId === selectedActivity?.unplannedActivityId}
            data-tone={(activity.activityTag.colorKey ?? activity.activityTag.builtinCode)?.toLowerCase()}>
            <div className="day-activity-time">{activityTime(activity, zone)}</div>
            <div>
              <div className="day-result-title">
                <TimerButtons placement="leading" date={date} dayRelation={day.relation} zone={zone} activity={activity} running={runningTimer} runningZone={timerZone}
                  commandsDisabled={timerCommandsDisabled} openForm={openForm} run={(action) => void run(action)} />
                <button type="button" className={activity.voided ? 'day-item-title day-voided' : 'day-item-title'}
                aria-pressed={activity.unplannedActivityId === selectedActivity?.unplannedActivityId}
                aria-haspopup={!inlineDetails ? 'dialog' : undefined}
                onClick={event => {
                  setSelection({ kind: 'UNPLANNED_ACTIVITY', id: activity.unplannedActivityId });
                  revealDetails(event.currentTarget);
                }}>{activity.name}</button>
              </div>
              {activity.executionResult === 'INCOMPLETE' && !activity.voided && <span className="day-plan-status">本次未完成</span>}
              <small>{activity.activityTag.name} · {activity.task ? '关联任务：' + activity.task.name : '未关联任务'}</small>
            </div>
            <div className="day-activity-actual">
              {activity.voided ? <span className="day-badge">已作废 · 不计入</span>
                : <LiveReading seconds={elapsedSeconds(activity.segments, now)} paused={activity.timerPaused}
                  running={runningTimer?.ownerType === 'UNPLANNED_ACTIVITY' && runningTimer.ownerId === activity.unplannedActivityId} />}
            </div>
            <div className="day-activity-action">
              <TimerButtons placement="trailing" date={date} dayRelation={day.relation} zone={zone} activity={activity} running={runningTimer} runningZone={timerZone} commandsDisabled={timerCommandsDisabled}
                openForm={openForm} run={(action) => void run(action)} />
            </div>
          </article>)}</div>
        </section>}
      </div>
      {inlineDetails && (showVersions || detail) && <aside className="day-sidebar day-plan-detail"
        aria-label={showVersions ? undefined : detailTitle}>
        {showVersions && renderVersions()}
        {detail && <>
          {!showVersions && <Button type="button" variant="ghost" size="icon-sm" className="day-detail-toggle"
            aria-label={detailsExpanded ? '收起详情' : '显示详情'} title={detailsExpanded ? '收起详情' : '显示详情'}
            aria-controls="day-plan-detail-content" aria-expanded={detailsExpanded} onClick={() => {
              if (detailsExpanded) rememberDetailScroll();
              setDetailsExpanded(value => !value);
            }}>
            {detailsExpanded ? <PanelRightClose aria-hidden /> : <PanelRightOpen aria-hidden />}
          </Button>}
          <div id="day-plan-detail-content" ref={inlineDetailBody} className="day-plan-detail-body" hidden={showVersions || !detailsExpanded}>{detail}</div>
        </>}
      </aside>}
    </div>
    {!inlineTimeline && <Dialog open={drawer === 'timeline' || (!inlineDetails && (drawer === 'versions'
      || (drawer === 'details' && Boolean(detail) && (!restorePending.current || Boolean(returnItem)))))}
      onOpenChange={open => { if (!open) closeDrawer(); }}>
      <DialogContent ref={drawerContent} className={`day-plan-drawer day-${drawerView ?? 'timeline'}-drawer`}
        overlayClassName="day-drawer-overlay" aria-describedby={undefined} showCloseButton={false}
        onPointerDownOutside={ignoreTriggerPointerOutside(timelineTrigger, detailsTrigger, drawerReturn)}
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
          <DialogTitle ref={drawerTitle} tabIndex={-1} className="sr-only">{drawerView === 'versions' ? '版本历史' : detailTitle}</DialogTitle>
          {drawerView === 'versions' ? renderVersions() : detail}
        </>}
      </DialogContent>
    </Dialog>}
    {adjustSchedule && <ExceptionEditor key={adjustSchedule.id} day={day} tags={enabledTags} existing={data.scheduleException}
      open={adjustSchedule.phase === 'open'} suspended={commandsDisabled || !canAdjustSchedule}
      close={saved => setAdjustSchedule(current => current?.id === adjustSchedule.id
        ? { ...current, phase: saved ? 'saved' : 'closing' } : current)}
      onClosed={() => setAdjustSchedule(current => current?.id === adjustSchedule.id && current.phase !== 'open' ? undefined : current)}
      reload={() => refresh(false, true)} readLatest={() => refresh(true, true)} />}
    {forms.map((form, index) => <DayDialog key={form.dialogId} action={form} close={() => closeForm(form.dialogId)} refresh={refresh} zone={zone}
      correctTimer={index === 0 ? correctTimer : undefined} />)}
  </main>;
}
