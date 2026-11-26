import { DeletionNoticeContext } from '../../../components/common/DesignFeedback';
import { useServiceUnavailable } from '../../settings/api/health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Calendar, FileText, TriangleAlert } from 'lucide-react';
import { useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import * as api from '../api/dayplan';
import { createPlanItemSchema, updatePlanItemSchema } from '../api/validation';
import { useDueReviewRounds } from '../../repetition/api/repetition';
import { reviewRoundAnchor } from '../../repetition/components/ReviewRoundDetails';
import type { CreatePlanItemDTO, DayPlanItemVO, FreeSlotVO, UpdatePlanItemDTO } from '../types/dayplan';
import { statusLabels, type UnplannedActivityVO } from '../../execution/types/execution';
import { createUnplannedForm, ExecutionDetails, stopTimerAction, TimerButtons } from '../../execution/components/ExecutionDetails';
import { DayDialog, DayRecoveryNotice, errorMessage, RangeFields, readRange, idempotencyHeaders, type DayFields } from '../components/DayDialog';
import { DaySidebar } from '../components/DaySidebar';
import { ExceptionEditor } from '../components/ExceptionEditor';
import { DateBar, displayBusinessTime, displayDuration, displayRange, formatLocal, Timeline } from '../components/DayFrame';
import { PlanVersions } from '../components/PlanVersions';
import { PlanItemFields } from '../components/PlanItemFields';
import { SchedulingConflicts } from '../components/SchedulingConflicts';
import { useDay } from '../hooks/useDay';
import { useExecutionCommands } from '../../execution/hooks/useExecutionCommands';

declare module '@tanstack/react-router' {
  interface HistoryState {
    focusDayHeading?: boolean;
  }
}

type Selection = { kind: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY'; id: string };
type PlanView = { itemId: string; scroll: number; neighborIds?: string[] };
type PlanItemWrite = { itemId: string; body: UpdatePlanItemDTO } | { itemId?: undefined; body: CreatePlanItemDTO };

const viewKey = (date: string) => 'planloom:day:view:' + date;

function readPlanView(date: string): PlanView | undefined {
  const saved = sessionStorage.getItem(viewKey(date));
  if (!saved) return undefined;
  try {
    return JSON.parse(saved) as PlanView;
  } catch {
    return undefined;
  }
}

function planItemButton(id: string) {
  return document.getElementById(`plan-item-${id}`)?.querySelector<HTMLButtonElement>('.day-item-title');
}

function neighboringItemIds(items: DayPlanItemVO[], item: DayPlanItemVO) {
  const index = items.indexOf(item);
  return [items[index + 1], items[index - 1]].flatMap(candidate => candidate ? [candidate.planItemId] : []);
}

function canRestoreFocus(target: HTMLElement | null | undefined): target is HTMLElement {
  return !!target?.isConnected && target !== document.body && !target.matches(':disabled');
}

function activityTime(activity: UnplannedActivityVO, zone: string) {
  const ended = activity.segments.filter(segment => segment.endedAt && !segment.voidSource);
  const single = ended.length === 1 ? ended[0] : undefined;
  return single?.endedAt
    ? displayRange({ startAt: single.startedAt, endAt: single.endedAt }, zone)
    : ended.length ? `${ended.length} 个时段` : '—';
}

function displayActivityDuration(seconds: number | null) {
  const duration = displayDuration(seconds);
  return duration.includes('小时') ? duration.replace('分钟', '分') : duration;
}

export function DayPlanPage({ date }: { date: string }) {
  const disconnected = useServiceUnavailable();
  const router = useRouter();
  const focusHeading = useLocation({ select: location => location.state.focusDayHeading });
  const heading = useRef<HTMLHeadingElement>(null);
  const planItemsHeading = useRef<HTMLHeadingElement>(null);
  const taskLink = useRef<HTMLAnchorElement>(null);
  const announceDeletion = useContext(DeletionNoticeContext);
  const activityHeading = useRef<HTMLHeadingElement>(null);
  const { plan, tags, refresh } = useDay(date);
  const timerDate = plan.data?.runningTimer?.businessDate ?? date;
  const dueRounds = useDueReviewRounds(date, plan.data?.day.allowedActions.includes('CREATE_PLAN_ITEM') === true);
  const timerOrigin = api.useGetDayPlan(timerDate, { enabled: timerDate !== date });
  const [returnView] = useState(() => readPlanView(date));
  const [selection, setSelection] = useState<Selection | undefined>(() => returnView
    ? { kind: 'PLAN_ITEM', id: returnView.itemId } : undefined);
  const [showVersions, setShowVersions] = useState(false);
  const [adjustSchedule, setAdjustSchedule] = useState(false);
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
  const restorePending = useRef(Boolean(returnView));
  const returnItem = returnView && data?.items.find(item => item.planItemId === returnView.itemId);
  const nearbyItem = returnView?.neighborIds?.map(id => data?.items.find(item => item.planItemId === id)).find(Boolean);
  useLayoutEffect(() => {
    if (!data || !returnView || !restorePending.current) return;
    const frame = requestAnimationFrame(() => {
      restorePending.current = false;
      sessionStorage.removeItem(viewKey(date));
      if (document.activeElement !== document.body) return;
      window.scrollTo(0, returnView.scroll);
      const adjacent = nearbyItem && planItemButton(nearbyItem.planItemId);
      const target = returnItem ? taskLink.current : adjacent;
      (target ?? heading.current)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [data, date, returnView, returnItem, nearbyItem]);
  if (!data) return <div className="day-page page-frame">
    <ConnectionReadStatus time={plan.dataUpdatedAt} />
    {plan.error ? <div role="alert" className="day-alert">{errorMessage(plan.error)}
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>
      : <p role="status">正在读取日计划…</p>}
  </div>;

  const { day, items, formalPlan, runningTimer, draftSummary, scheduleTrack, unplannedActivities } = data;
  const zone = day.zoneId;
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;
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
  function selectItem(id: string) {
    setSelection({ kind: 'PLAN_ITEM', id });
    document.getElementById(`plan-item-${id}`)?.scrollIntoView({ block: 'nearest' });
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
    let prepared: { key: string; write: PlanItemWrite } | undefined;
    let basePlanVersion = item?.planVersion ?? formalPlan.planVersion;
    const schedulableRounds = (dueRounds.data?.items ?? []).filter(round => round.reviewSchedulable.result === 'REVIEW_SCHEDULABLE');
    function prepare(input: DayFields, key: string) {
      const timeRange = readRange(input, item?.timeRange ?? freeSlot, zone);
      if (item) {
        prepared = { key, write: { itemId: item.planItemId, body: updatePlanItemSchema.parse({ basePlanVersion, timeRange }) } };
        return;
      }
      const selected = schedulableRounds.find(round => round.reviewSequenceId === input.reviewSequenceId);
      if (input.kind === 'REVIEW' && !selected) throw new Error('请选择可排程的复习轮次');
      const review = input.kind === 'REVIEW' && selected
        ? { reviewSequenceId: selected.reviewSequenceId, round: selected.round } : undefined;
      prepared = { key, write: { body: createPlanItemSchema.parse({
        basePlanVersion, timeRange, activityTagId: input.activityTagId, review,
        kind: input.kind, taskId: input.kind === 'TASK' ? input.taskId : undefined,
      }) } };
    }
    async function send(key: string, verify: boolean) {
      if (prepared?.key !== key) throw new Error('缺少本次提交的数据，请重新保存。');
      const { write } = prepared;
      const headers = idempotencyHeaders(key);
      if (write.itemId !== undefined) {
        const update = verify ? api.readUpdatePlanItemResult : api.updatePlanItem;
        return (await update(write.itemId, write.body, headers)).data.data;
      }
      const create = verify ? api.readCreatePlanItemResult : api.createPlanItem;
      const saved = (await create(date, write.body, headers)).data.data;
      savedItemId = saved?.planItemId;
      return saved;
    }
    openForm({
      title: item ? '修改计划时段' : '新增计划项', submitLabel: item ? '保存' : '新增',
      content: item
        ? <RangeFields start={formatLocal(item.timeRange.startAt, zone)} end={formatLocal(item.timeRange.endAt, zone)} />
        : <PlanItemFields freeSlot={freeSlot} tags={planTags} zone={zone} nextPlanVersion={formalPlan.versionNo + 1}
          dueRounds={schedulableRounds} />,
      prepare,
      submit: (_, key) => send(key, false),
      readResult: async (_, key) => (await send(key, true)) !== null,
      afterSave: () => { committed = true; },
      restoreFocus: () => {
        const adjacentId = committed && item && !planItemButton(item.planItemId) ? selectAdjacent(neighbors) : undefined;
        const replacement = savedItemId ? document.getElementById(`day-track-item-${savedItemId}`) : null;
        const adjacent = adjacentId ? planItemButton(adjacentId) : undefined;
        const target = [trigger, freeSlot ? replacement : null, adjacent, planItemsHeading.current].find(canRestoreFocus);
        if (target && document.activeElement === document.body) target.focus();
      },
      resolveConflict: async (problem) => {
        await refresh();
        if (!problem.versionConflict) return false;
        basePlanVersion = problem.versionConflict.currentVersion;
        return true;
      },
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
      submit: (_, key) => api.deletePlanItem(item.planItemId, item.planVersion, idempotencyHeaders(key)),
      readResult: async (_, key) => (await api.readDeletePlanItemResult(item.planItemId, item.planVersion, idempotencyHeaders(key))).data.data !== null,
      refreshAfterConflict: true,
      afterSave: () => { committed = true; },
      restoreFocus: () => {
        const adjacentId = committed ? selectAdjacent(neighbors) : undefined;
        const adjacent = adjacentId ? planItemButton(adjacentId) : undefined;
        const target = [adjacent, trigger, planItemsHeading.current].find(canRestoreFocus);
        if (target && document.activeElement === document.body) target.focus();
      },
    });
  }

  const hasUnplannedCreate = day.allowedActions.includes('CREATE_UNPLANNED_ACTIVITY');
  const canAdjustSchedule = day.allowedActions.includes('ADJUST_SCHEDULE');
  const canAddPlanItem = day.allowedActions.includes('CREATE_PLAN_ITEM');
  const counts = data.statusCounts;
  const noFormalPlan = !formalPlan;
  const pendingDraft = draftSummary && !draftSummary.expired ? draftSummary : undefined;
  const empty = noFormalPlan || !items.length;
  const emptyLabel = day.relation === 'TODAY' ? '今天没有正式计划' : '此业务日期没有正式计划';
  const unplannedInPlanHeader = hasUnplannedCreate && !empty;
  const showUnplanned = day.relation !== 'FUTURE';
  const draftCallToAction = pendingDraft && noFormalPlan;
  const lifeCount = formalPlan?.lifeItemCount ?? 0;

  return <div className="day-page day-plan-page page-frame">
    <DateBar day={day} compactPicker headingRef={heading}
      summary={formalPlan ? <><span>{`正式计划 · 第 ${formalPlan.versionNo} 版`}</span>
        <span className="day-total">{`共 ${formalPlan.itemCount} 项`}{lifeCount > 0 && `（含生活计划项 ${lifeCount}）`}</span>
        {day.planLayerFrozen && ' · 计划层已冻结'}
        <span className="day-counts">
          <span data-status="COMPLETED">已完成 {counts.completed}</span>
          <span data-status="IN_PROGRESS">进行中 {counts.inProgress}</span>
          <span data-status="INCOMPLETE">未完成 {counts.incomplete}</span>
          <span data-status="NOT_STARTED">未开始 {counts.notStarted}</span>
        </span></> : '无正式计划'}
      controls={<>
        {canAdjustSchedule && <button type="button" className="day-link" disabled={commandsDisabled}
          onClick={() => setAdjustSchedule(true)}>调整当日作息</button>}
        {formalPlan && <button type="button" aria-expanded={showVersions} onClick={() => setShowVersions((value) => !value)}>版本历史</button>}
        {!draftCallToAction && <Link to="/day/$date/draft" params={{ date }} className="day-link">
          {pendingDraft ? '查看草稿' : '草稿历史'}
        </Link>}
        {day.relation !== 'FUTURE' && <Link className="button-secondary" to="/day/$date/review" params={{ date }}>开始复盘</Link>}
      </>} />
    <ConnectionReadStatus time={plan.dataUpdatedAt} />
    {plan.error && <div className="day-alert" role="alert">{errorMessage(plan.error)} 当前显示上次读取的数据。
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>}
    {!day.scheduleConfigured && <div className="day-schedule-notice">
      <p className="day-alert"><TriangleAlert size={16} aria-hidden />作息未配置。配置作息后，Plan Tomorrow 才能排程，草稿才能发布。</p>
      <Link to="/schedule" className="button-secondary">前往作息配置</Link>
    </div>}
    {recovery && !forms.length && !commandPending && <DayRecoveryNotice recovery={recovery} resume={resumeRecovery} />}
    {runningTimer && runningTimer.businessDate !== date && <section className="day-alert day-row" aria-label="未结束计时">
      <span>「{runningTimer.ownerName}」仍在计时 · {runningTimer.businessDate} · {timerZone ? formatLocal(runningTimer.startedAt, timerZone).replace('T', ' ') : runningTimer.startedAt}</span>
      <Link to="/day/$date" params={{ date: runningTimer.businessDate }} className="day-link">查看原业务日期</Link>
      <button type="button" className="day-link" disabled={timerCommandsDisabled} onClick={() => void run(stopTimerAction(runningTimer))}>现在停止</button>
      <button type="button" className="day-link" disabled={timerCommandsDisabled || timerReadPending}
        onClick={() => void correctReminder(runningTimer.segmentId)}>修正结束时刻</button>
    </section>}
    {timerReadError && <div role="status" className="day-alert">{timerReadError}</div>}
    <div className="day-grid" data-has-detail={showVersions || Boolean(selectedItem || selectedActivity)}>
      <Timeline day={day} formalLayout slots={scheduleTrack} freeSlots={data.freeSlots} items={items}
        createInSlot={canAddPlanItem && !planCommandsDisabled && planTags.length > 0 ? slot => planEdit(undefined, slot) : undefined} activeId={selectedItem?.planItemId} select={selectItem} />
      <div className="day-main">
        <section className="panel day-plan-card">
          <div className="day-panel-title">
            <h2 ref={planItemsHeading} tabIndex={-1}>计划项</h2>
            <div className="day-actions">
              {unplannedInPlanHeader && <button type="button" className="day-create-activity" disabled={commandsDisabled || !enabledTags.length}
                onClick={() => openForm(createUnplannedForm(date, enabledTags))}>记录计划外活动</button>}
              {canAddPlanItem && <button className="button-secondary" type="button" disabled={planCommandsDisabled || !planTags.length}
                onClick={() => planEdit()}>新增计划项</button>}
            </div>
          </div>
          {draftCallToAction ? <div className="day-draft-entry">
            <span className="day-draft-icon"><FileText size={18} aria-hidden /></span>
            <div className="day-draft-entry-text">
              <h3>有 1 份草稿待审核</h3>
              {pendingDraft.latestAiRevision && <p className="muted">
                AI 更新于 {displayBusinessTime(pendingDraft.latestAiRevision.revisionAt, zone)}
                {pendingDraft.latestAiRevision.webEditedAfter && ' · 之后有 Web 修改'}
              </p>}
              {pendingDraft.unresolvedConflictCount > 0 && <p className="day-draft-entry-warning">
                <TriangleAlert size={16} aria-hidden />
                存在 {pendingDraft.unresolvedConflictCount} 项排程冲突，解决后才能发布
              </p>}
            </div>
            <Link to="/day/$date/draft" params={{ date }} className="button-primary">审阅草稿</Link>
          </div> : empty && <div className="day-empty">
            <Calendar size={24} aria-hidden />
            <p>{formalPlan ? '此业务日期没有计划项' : emptyLabel}</p>
          </div>}
          <div className="day-item-list">{items.map((item) => <article key={item.planItemId} className="day-item"
            id={`plan-item-${item.planItemId}`} data-kind={item.kind} data-tone={(item.activityTag.colorKey ?? item.activityTag.builtinCode)?.toLowerCase()}
            data-selected={item.planItemId === selectedItem?.planItemId}>
            <div>{displayRange(item.timeRange, zone)}<small>{displayDuration(item.plannedMinutes * 60)}</small></div>
            <div>
              {item.review && <span className="day-badge day-review-badge">复习 · 第 {item.review.round} 轮</span>}
              <button type="button" className="day-item-title" onClick={() => selectItem(item.planItemId)}>{item.title}</button>
              {item.kind === 'LIFE' && <span className="day-badge day-life-badge">生活计划项</span>}
              <small>{[...(item.task?.goalPath ?? []), item.activityTag.name].join(' · ')}</small>
              {day.relation === 'TODAY' && item.execution.status === 'NOT_STARTED' && item.hints.reachedPlannedTime
                && <span className="day-badge day-reached-time">已到计划时间</span>}
              <SchedulingConflicts conflicts={item.schedulingConflicts} zone={zone} />
            </div>
            <div className="day-actions">
              <span className="day-item-status" data-status={item.execution.status}>{statusLabels[item.execution.status]}</span>
              <small>{runningTimer?.ownerType === 'PLAN_ITEM' && runningTimer.ownerId === item.planItemId ? <>
                <span className="day-timing">计时中 · {formatLocal(runningTimer.startedAt, zone).slice(11)} 开始</span>
                {item.hints.overPlannedDuration && <span className="day-over-duration">已超出计划时长</span>}
              </> : item.execution.actualSeconds == null ? item.kind === 'LIFE' ? '可选记录' : displayDuration(null) : `实耗 ${displayDuration(item.execution.actualSeconds)}`}</small>
              <TimerButtons date={date} zone={zone} item={item} running={runningTimer} runningZone={timerZone} commandsDisabled={timerCommandsDisabled} openForm={openForm} run={(action) => void run(action)} />
            </div>
          </article>)}</div>
        </section>
        {showUnplanned && <section className="panel day-plan-card">
          <div className="day-panel-title">
            <h2 ref={activityHeading} tabIndex={-1}>计划外活动</h2>
            {hasUnplannedCreate && !unplannedInPlanHeader && <button type="button" className="button-secondary"
              disabled={commandsDisabled || !enabledTags.length}
              onClick={() => openForm(createUnplannedForm(date, enabledTags))}>记录计划外活动</button>}
          </div>
          {!unplannedActivities.length && <p className="muted">此业务日期没有计划外活动。</p>}
          <div className="day-item-list">{unplannedActivities.map((activity) => <article key={activity.unplannedActivityId}
            className="day-item day-activity" data-selected={activity.unplannedActivityId === selectedActivity?.unplannedActivityId}
            data-tone={(activity.activityTag.colorKey ?? activity.activityTag.builtinCode)?.toLowerCase()}>
            <div className="day-activity-time">{activityTime(activity, zone)}
              <small>{displayActivityDuration(activity.actualSeconds)}</small>
            </div>
            <div>
              <button type="button" className={activity.voided ? 'day-item-title day-voided' : 'day-item-title'}
                onClick={() => setSelection({ kind: 'UNPLANNED_ACTIVITY', id: activity.unplannedActivityId })}>{activity.name}</button>
              <small>{activity.activityTag.name} · {activity.task ? '关联任务：' + activity.task.name : '未关联任务'}</small>
            </div>
            <div className="day-activity-actual">
              {activity.voided ? <span className="day-badge">已作废 · 不计入</span>
                : <>{runningTimer?.ownerId === activity.unplannedActivityId ? '计时中' : displayActivityDuration(activity.actualSeconds)}
                  {activity.actualSeconds != null && <small>实际耗时</small>}</>}
            </div>
            <div className="day-activity-action">
              <TimerButtons date={date} zone={zone} activity={activity} running={runningTimer} runningZone={timerZone} commandsDisabled={timerCommandsDisabled}
                openForm={openForm} run={(action) => void run(action)} />
            </div>
          </article>)}</div>
        </section>}
      </div>
      <DaySidebar className="day-sidebar">
        {showVersions ? <PlanVersions date={date} zone={zone} close={() => setShowVersions(false)} select={selectItem} /> : null}
        {!showVersions && selectedItem && <ExecutionDetails key={selectedItem.planItemId}
          item={selectedItem} tags={enabledTags} zone={zone} running={runningTimer}
          commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} refresh={refresh}
          future={day.relation === 'FUTURE'} saved={!plan.isError}
          planActions={{ editTime: () => planEdit(selectedItem), remove: () => planRemove(selectedItem), disabled: planCommandsDisabled }}
          taskTitle={selectedItem.task && <Link ref={taskLink} to="/tasks/$taskId" params={{ taskId: selectedItem.task.taskId }}
            hash={selectedItem.review && reviewRoundAnchor(selectedItem.review)}
            className="day-task-link" title="打开任务详情。返回后恢复本日的选中项。"
            state={{ fromDayPlan: date }} onClick={event => {
              if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
              const neighborIds = neighboringItemIds(items, selectedItem);
              sessionStorage.setItem(viewKey(date), JSON.stringify({ itemId: selectedItem.planItemId, scroll: window.scrollY, neighborIds }));
            }}>{selectedItem.title}</Link>}
        />}
        {!showVersions && selectedActivity && <ExecutionDetails key={selectedActivity.unplannedActivityId}
          activity={selectedActivity} tags={enabledTags} zone={zone} running={runningTimer} saved={!plan.isError}
          commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} refresh={refresh}
          reportActivityDeletion={announceDeletion} restoreActivityListFocus={() => activityHeading.current?.focus()} />}
      </DaySidebar>
    </div>
    {adjustSchedule && <ExceptionEditor day={day} tags={enabledTags} existing={data.scheduleException}
      suspended={commandsDisabled || !canAdjustSchedule} close={() => setAdjustSchedule(false)}
      reload={() => refresh(false, true)} readLatest={() => refresh(true, true)} />}
    {forms.map((form, index) => <DayDialog key={form.editorDraft?.id ?? index} action={form} close={closeForm} refresh={refresh} zone={zone}
      correctTimer={index === 0 ? correctTimer : undefined} />)}
  </div>;
}
