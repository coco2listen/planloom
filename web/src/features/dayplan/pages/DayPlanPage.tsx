import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Calendar, CircleCheck, FileText, TriangleAlert } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import * as api from '../api/dayplan';
import { createPlanItemSchema, updatePlanItemSchema } from '../api/validation';
import { stopTimer } from '../../execution/api/execution';
import { stopTimerSchema } from '../../execution/api/validation';
import type { DayPlanItemVO } from '../types/dayplan';
import { statusLabels, type ExecutionSegmentVO, type UnplannedActivityVO } from '../../execution/types/execution';
import { createUnplannedForm, ExecutionDetails, stopTimerForm, TimerButtons } from '../../execution/components/ExecutionDetails';
import { DayDialog, errorMessage, RangeFields, readRange, idempotencyHeaders, type DayForm } from '../components/DayDialog';
import { DaySidebar } from '../components/DaySidebar';
import { DateBar, displayDuration, displayRange, formatLocal, Timeline } from '../components/DayFrame';
import { PlanVersions } from '../components/PlanVersions';
import { PlanItemFields } from '../components/PlanItemFields';
import { SchedulingConflicts } from '../components/SchedulingConflicts';
import { useDay } from '../hooks/useDay';

type Selection = { kind: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY'; id: string };

const viewKey = (date: string) => 'planloom:day:view:' + date;

function readPlanView(date: string): { itemId: string; scroll: number } | undefined {
  const saved = sessionStorage.getItem(viewKey(date));
  if (!saved) return undefined;
  try {
    return JSON.parse(saved) as { itemId: string; scroll: number };
  } catch {
    return undefined;
  }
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

function displayDraftTime(instant: string, zone: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: zone, month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(instant));
}

export function DayPlanPage({ date }: { date: string }) {
  const { plan, tags, refresh } = useDay(date);
  const timerDate = plan.data?.runningTimer?.businessDate ?? date;
  const timerOrigin = api.useGetDayPlan(timerDate, { enabled: timerDate !== date });
  const [returnView] = useState(() => readPlanView(date));
  const [selection, setSelection] = useState<Selection | undefined>(() => returnView
    ? { kind: 'PLAN_ITEM', id: returnView.itemId } : undefined);
  const [forms, setForms] = useState<DayForm[]>([]);
  const cache = useQueryClient();
  const [showVersions, setShowVersions] = useState(false);
  const [commandPending, setCommandPending] = useState(false);
  const [timerReadPending, setTimerReadPending] = useState(false);
  const [timerReadError, setTimerReadError] = useState('');
  const commandRunning = useRef(false);
  const data = plan.data;
  const restorePending = useRef(Boolean(returnView));
  useLayoutEffect(() => {
    if (!data || !returnView || !restorePending.current) return;
    const frame = requestAnimationFrame(() => {
      restorePending.current = false;
      sessionStorage.removeItem(viewKey(date));
      window.scrollTo(0, returnView.scroll);
    });
    return () => cancelAnimationFrame(frame);
  }, [data, date, returnView]);
  if (!data) return <div className="day-page page-frame">
    {plan.error ? <div role="alert" className="day-alert">{errorMessage(plan.error)}
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>
      : <p role="status">正在读取日计划…</p>}
  </div>;

  const { day, items, formalPlan, runningTimer, draftSummary, scheduleTrack, unplannedActivities } = data;
  const zone = day.zoneId;
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;
  const enabledTags = (tags.data ?? []).filter((tag) => !tag.disabledAt);
  const planTags = enabledTags.filter(tag => tag.category === 'TASK' || tag.includeInPlan);
  const commandsDisabled = commandPending || plan.isError;
  const selectedItem = selection?.kind === 'PLAN_ITEM'
    ? items.find((item) => item.planItemId === selection.id) ?? items[0]
    : selection ? undefined : items[0];
  const selectedActivity = selection?.kind === 'UNPLANNED_ACTIVITY'
    ? unplannedActivities.find((activity) => activity.unplannedActivityId === selection.id) : undefined;
  const openForm = (action: DayForm) => setForms((current) => [...current, action]);
  const closeForm = () => setForms((current) => current.slice(0, -1));

  async function run(action: DayForm) {
    if (commandRunning.current) return;
    commandRunning.current = true;
    setCommandPending(true);
    const key = crypto.randomUUID();
    try {
      await action.submit({}, key);
      await refresh();
    } catch (cause) {
      openForm({ ...action, initialError: cause, retryKey: key });
    } finally {
      commandRunning.current = false;
      setCommandPending(false);
    }
  }

  async function refreshAfterTaskCompletion() {
    await Promise.all([refresh(), cache.invalidateQueries({ queryKey: ['goals'] })]);
  }

  function selectItem(id: string) {
    setSelection({ kind: 'PLAN_ITEM', id });
    document.getElementById(`plan-item-${id}`)?.scrollIntoView({ block: 'nearest' });
  }

  function planEdit(item?: DayPlanItemVO) {
    if (!formalPlan) return;
    let basePlanVersion = item?.planVersion ?? formalPlan.planVersion;
    openForm({
      title: item ? '修改计划时段' : '新增计划项', submitLabel: item ? '保存' : '新增',
      content: item
        ? <RangeFields start={formatLocal(item.timeRange.startAt, zone)} end={formatLocal(item.timeRange.endAt, zone)} />
        : <PlanItemFields tags={planTags} zone={zone} nextPlanVersion={formalPlan.versionNo + 1} />,
      submit: (input, key) => {
        const timeRange = readRange(input, item?.timeRange, zone);
        return item ? api.updatePlanItem(item.planItemId, updatePlanItemSchema.parse({ basePlanVersion, timeRange }), idempotencyHeaders(key))
          : api.createPlanItem(date, createPlanItemSchema.parse({
            basePlanVersion, timeRange, activityTagId: input.activityTagId,
            kind: input.kind, taskId: input.kind === 'TASK' ? input.taskId : undefined,
          }), idempotencyHeaders(key));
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
    openForm({
      title: '删除计划项', submitLabel: '确认删除', danger: true, content: <p>从正式计划移除「{item.title}」。</p>,
      submit: (_, key) => api.deletePlanItem(item.planItemId, item.planVersion, idempotencyHeaders(key)),
    });
  }

  function stopNow(segment: ExecutionSegmentVO) {
    void run({
      title: '停止计时', submitLabel: '现在停止',
      submit: (_, key) => stopTimer(segment.segmentId, stopTimerSchema.parse({ baseVersion: segment.version }), idempotencyHeaders(key)),
    });
  }

  async function correctTimer(segmentId: string) {
    const latest = (await plan.refetch({ throwOnError: true })).data;
    const timer = latest?.runningTimer;
    if (!timer || timer.segmentId !== segmentId) return false;
    if (timer.businessDate === date) {
      openForm(stopTimerForm(timer, latest.day.zoneId));
      return true;
    }
    const origin = (await api.getDayPlan(timer.businessDate)).data.data;
    if (origin.runningTimer?.segmentId !== segmentId) return false;
    openForm(stopTimerForm(origin.runningTimer, origin.day.zoneId));
    return true;
  }

  async function correctReminder(segmentId: string) {
    setTimerReadPending(true);
    setTimerReadError('');
    try {
      if (!(await correctTimer(segmentId))) setTimerReadError('该计时已结束，日计划已刷新。');
    } catch (cause) {
      setTimerReadError(errorMessage(cause));
    } finally {
      setTimerReadPending(false);
    }
  }

  const hasUnplannedCreate = day.allowedActions.includes('CREATE_UNPLANNED_ACTIVITY');
  const canAddPlanItem = day.allowedActions.includes('CREATE_PLAN_ITEM');
  const canEditTime = selectedItem?.allowedActions.includes('EDIT_TIME_RANGE');
  const canDeleteItem = selectedItem?.allowedActions.includes('DELETE');
  const deleteBlock = selectedItem?.blockedActions.find((block) => block.action === 'DELETE');
  const deleteReason = deleteBlock?.reason === 'HAS_EXECUTION_FACTS' ? '已有执行事实，不能删除'
    : deleteBlock?.reason === 'PLAN_LAYER_FROZEN' ? '业务日期已结束，计划层已冻结'
      : deleteBlock?.reason;
  const planArrangement = selectedItem && <section className="day-detail-section stack">
    <h3>计划安排</h3>
    <p>时段 {displayRange(selectedItem.timeRange, zone)} · {displayDuration(selectedItem.plannedMinutes * 60)}</p>
    {canEditTime && <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => planEdit(selectedItem)}>修改计划时段</button>}
    {(canDeleteItem || deleteBlock) && <button type="button" className="day-link"
      title={deleteReason} disabled={commandsDisabled || !canDeleteItem} onClick={() => planRemove(selectedItem)}>删除计划项</button>}
  </section>;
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
    <DateBar day={day} compactPicker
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
        {day.scheduleConfigured && <Link className="day-link" to="/schedule"
          search={{ date, editException: day.relation !== 'PAST' }}>{day.relation === 'PAST' ? '查看当日作息' : '编辑当日作息例外'}</Link>}
        {formalPlan && <button type="button" aria-expanded={showVersions} onClick={() => setShowVersions((value) => !value)}>版本历史</button>}
        {!draftCallToAction && <Link to="/day/$date/draft" params={{ date }} className="day-link">
          {pendingDraft ? '查看草稿' : '草稿历史'}
        </Link>}
      </>} />
    {plan.error && <div className="day-alert" role="alert">{errorMessage(plan.error)} 当前显示上次读取的数据。
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>}
    {!day.scheduleConfigured && <div className="day-schedule-notice">
      <p className="day-alert"><TriangleAlert size={16} aria-hidden />作息未配置。配置周模板后，Plan Tomorrow 才能排程，草稿才能发布。</p>
      <Link to="/schedule" className="button-secondary">前往作息配置</Link>
    </div>}
    {runningTimer && runningTimer.businessDate !== date && <section className="day-alert day-row" aria-label="未结束计时">
      <span>「{runningTimer.ownerName}」仍在计时 · {runningTimer.businessDate} · {timerZone ? formatLocal(runningTimer.startedAt, timerZone).replace('T', ' ') : runningTimer.startedAt}</span>
      <Link to="/day/$date" params={{ date: runningTimer.businessDate }} className="day-link">查看原业务日期</Link>
      <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => stopNow(runningTimer)}>现在停止</button>
      <button type="button" className="day-link" disabled={commandsDisabled || timerReadPending}
        onClick={() => void correctReminder(runningTimer.segmentId)}>修正结束时刻</button>
    </section>}
    {timerReadError && <div role="status" className="day-alert">{timerReadError}</div>}
    <div className="day-grid" data-has-detail={showVersions || Boolean(selectedItem || selectedActivity)}>
      <Timeline day={day} formalLayout slots={scheduleTrack} items={items} activeId={selectedItem?.planItemId} select={selectItem} />
      <div className="day-main">
        <section className="panel day-plan-card">
          <div className="day-panel-title">
            <h2>计划项</h2>
            <div className="day-actions">
              {unplannedInPlanHeader && <button type="button" className="day-create-activity" disabled={commandsDisabled || !enabledTags.length}
                onClick={() => openForm(createUnplannedForm(date, enabledTags))}>记录计划外活动</button>}
              {canAddPlanItem && <button className="button-secondary" type="button" disabled={commandsDisabled || !planTags.length}
                onClick={() => planEdit()}>新增计划项</button>}
            </div>
          </div>
          {draftCallToAction ? <div className="day-draft-entry">
            <span className="day-draft-icon"><FileText size={18} aria-hidden /></span>
            <div className="day-draft-entry-text">
              <h3>有 1 份草稿待审核</h3>
              {pendingDraft.latestAiRevision && <p className="muted">
                AI 更新于 {displayDraftTime(pendingDraft.latestAiRevision.revisionAt, zone)}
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
              <button type="button" className="day-item-title" onClick={() => selectItem(item.planItemId)}>{item.title}</button>
              {item.kind === 'LIFE' && <span className="day-badge day-life-badge">生活计划项</span>}
              <small>{[...(item.task?.goalPath ?? []), item.activityTag.name].join(' · ')}</small>
              {day.relation === 'TODAY' && item.execution.status === 'NOT_STARTED' && item.hints.reachedPlannedTime
                && <span className="day-badge day-reached-time">已到计划时间</span>}
              <SchedulingConflicts conflicts={item.schedulingConflicts} zone={zone} />
            </div>
            <div className="day-actions">
              <span className="day-badge" data-status={item.execution.status}>{statusLabels[item.execution.status]}</span>
              <small>{runningTimer?.ownerType === 'PLAN_ITEM' && runningTimer.ownerId === item.planItemId ? <>
                <span className="day-timing">计时中 · {formatLocal(runningTimer.startedAt, zone).slice(11)} 开始</span>
                {item.hints.overPlannedDuration && <span className="day-over-duration">已超出计划时长</span>}
              </> : item.execution.actualSeconds == null ? item.kind === 'LIFE' ? '可选记录' : displayDuration(null) : `实耗 ${displayDuration(item.execution.actualSeconds)}`}</small>
              <TimerButtons item={item} running={runningTimer} commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} />
            </div>
          </article>)}</div>
        </section>
        {showUnplanned && <section className="panel day-plan-card">
          <div className="day-panel-title">
            <h2>计划外活动</h2>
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
              <TimerButtons activity={activity} running={runningTimer} commandsDisabled={commandsDisabled}
                openForm={openForm} run={(action) => void run(action)} />
            </div>
          </article>)}</div>
        </section>}
      </div>
      <DaySidebar className="day-sidebar">
        {showVersions ? <PlanVersions date={date} zone={zone} close={() => setShowVersions(false)} select={selectItem} /> : null}
        {!showVersions && selectedItem && <section className="panel stack day-selected-item" data-kind={selectedItem.kind}>
          <header className="day-row day-selected-heading">
            <h2>{selectedItem.task ? <Link to="/tasks/$taskId" params={{ taskId: selectedItem.task.taskId }}
              className="day-task-link" title="打开任务详情。返回后恢复本日的选中项。"
              state={{ fromDayPlan: date }} onClick={event => {
                if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
                sessionStorage.setItem(viewKey(date), JSON.stringify({ itemId: selectedItem.planItemId, scroll: window.scrollY }));
              }}>{selectedItem.title}</Link> : selectedItem.title}</h2>
            {!plan.isError && <span className="day-panel-note day-saved"><CircleCheck size={14} aria-hidden />已保存</span>}
          </header>
          <div className="day-item-context">
            {selectedItem.task?.goalPath.length ? <p className="day-panel-note">{selectedItem.task.goalPath.join(' · ')}</p> : null}
            <span className="day-panel-note day-detail-tag"
              data-tone={(selectedItem.activityTag.colorKey ?? selectedItem.activityTag.builtinCode)?.toLowerCase()}
            >{selectedItem.activityTag.name}</span>
          </div>
          {selectedItem.kind === 'LIFE' && <p className="muted day-life-note">
            生活计划项可选记录：「未开始」不视为未完成，复盘不强制处置。
          </p>}
          {selectedItem.kind === 'TASK' && planArrangement}
          <ExecutionDetails item={selectedItem} tags={enabledTags} zone={zone} running={runningTimer}
            commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} refresh={refreshAfterTaskCompletion} />
          {selectedItem.kind !== 'TASK' && planArrangement}
          {selectedItem.aiReason && <details className="day-item-reason" open={selectedItem.kind === 'LIFE'}>
            <summary>AI 安排理由</summary><p>{selectedItem.aiReason}</p>
          </details>}
        </section>}
        {!showVersions && selectedActivity && <section className="panel stack">
          <h2 className={selectedActivity.voided ? 'day-voided' : undefined}>{selectedActivity.name}</h2>
          <span className="day-panel-note">{selectedActivity.activityTag.name}</span>
          <ExecutionDetails activity={selectedActivity} tags={enabledTags} zone={zone} running={runningTimer}
            commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} refresh={refreshAfterTaskCompletion} />
        </section>}
      </DaySidebar>
    </div>
    {forms.map((form, index) => <DayDialog key={index} action={form} close={closeForm} refresh={refresh} zone={zone}
      correctTimer={index === 0 ? correctTimer : undefined} />)}
  </div>;
}
