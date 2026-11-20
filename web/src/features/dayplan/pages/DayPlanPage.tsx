import { Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import * as api from '../../../api/generated/endpoints';
import { CreatePlanItemDTO, StopTimerDTO, UpdatePlanItemDTO } from '../../../api/generated/validation';
import type { DayPlanItemVO, ExecutionSegmentVO } from '../../../api/generated/model';
import { createUnplannedForm, ExecutionDetails, statusLabels, stopTimerForm, TimerButtons } from '../../execution/components/ExecutionDetails';
import { DayDialog, errorMessage, RangeFields, readRange, requestOptions, TagField, type DayForm } from '../components/DayDialog';
import { DaySidebar } from '../components/DaySidebar';
import { DateBar, displayDuration, displayRange, formatLocal, Timeline } from '../components/DayFrame';
import { PlanVersions } from '../components/PlanVersions';
import { SchedulingConflicts } from '../components/SchedulingConflicts';
import { useDay } from '../hooks/useDay';

type Selection = { kind: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY'; id: string };

export function DayPlanPage({ date }: { date: string }) {
  const { plan, tags, refresh } = useDay(date);
  const timerDate = plan.data?.runningTimer?.businessDate ?? date;
  const timerOrigin = api.useGetDayPlan(timerDate, {
    query: { select: (response) => response.data.data, enabled: timerDate !== date },
  });
  const [selection, setSelection] = useState<Selection>();
  const [forms, setForms] = useState<DayForm[]>([]);
  const [showVersions, setShowVersions] = useState(false);
  const [commandPending, setCommandPending] = useState(false);
  const [timerReadPending, setTimerReadPending] = useState(false);
  const [timerReadError, setTimerReadError] = useState('');
  const commandRunning = useRef(false);
  const data = plan.data;
  if (!data) return <div className="day-page page-frame">
    {plan.error ? <div role="alert" className="day-alert">{errorMessage(plan.error)}
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>
      : <p role="status">正在读取日计划…</p>}
  </div>;

  const { day, items, formalPlan, runningTimer, draftSummary, scheduleTrack, unplannedActivities } = data;
  const zone = day.zoneId;
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;
  const enabledTags = (tags.data ?? []).filter((tag) => !tag.disabledAt);
  const lifeTags = enabledTags.filter((tag) => tag.category === 'LIFE' && tag.includeInPlan);
  const commandsDisabled = commandPending || plan.isError;
  const selectedItem = selection?.kind === 'PLAN_ITEM'
    ? items.find((item) => item.planItemId === selection.id)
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

  function selectItem(id: string) {
    setSelection({ kind: 'PLAN_ITEM', id });
    document.getElementById(`plan-item-${id}`)?.scrollIntoView({ block: 'nearest' });
  }

  function planEdit(item?: DayPlanItemVO) {
    if (!formalPlan) return;
    let basePlanVersion = item?.planVersion ?? formalPlan.planVersion;
    openForm({
      title: item ? '修改计划时段' : '新增计划项', submitLabel: '保存',
      content: <>
        {!item && <TagField tags={lifeTags} />}
        <RangeFields start={item ? formatLocal(item.timeRange.startAt, zone) : undefined}
          end={item ? formatLocal(item.timeRange.endAt, zone) : undefined} />
      </>,
      submit: (input, key) => {
        const timeRange = readRange(input, item?.timeRange, zone);
        return item ? api.updatePlanItem(item.planItemId, UpdatePlanItemDTO.parse({ basePlanVersion, timeRange }), requestOptions(key))
          : api.createPlanItem(date, CreatePlanItemDTO.parse({ basePlanVersion, timeRange, activityTagId: input.activityTagId, kind: 'LIFE' }), requestOptions(key));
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
      submit: (_, key) => api.deletePlanItem(item.planItemId, { basePlanVersion: item.planVersion }, requestOptions(key)),
    });
  }

  function stopNow(segment: ExecutionSegmentVO) {
    void run({
      title: '停止计时', submitLabel: '现在停止',
      submit: (_, key) => api.stopTimer(segment.segmentId, StopTimerDTO.parse({ baseVersion: segment.version }), requestOptions(key)),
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
  const counts = data.statusCounts;

  return <div className="day-page page-frame">
    <DateBar day={day}
      summary={formalPlan ? <>{`正式计划 · 第 ${formalPlan.versionNo} 版 · 共 ${formalPlan.itemCount} 项`}
        {day.planLayerFrozen && ' · 计划层已冻结'}
        <span className="day-counts">
          <span data-status="COMPLETED">已完成 {counts.completed}</span>
          <span data-status="IN_PROGRESS">进行中 {counts.inProgress}</span>
          <span data-status="INCOMPLETE">未完成 {counts.incomplete}</span>
          <span data-status="NOT_STARTED">未开始 {counts.notStarted}</span>
        </span></> : '暂无正式计划'}
      controls={<>
        <Link className="day-link" to="/schedule" search={{ date, editException: true }}>{day.relation === 'PAST' ? '查看当日作息' : '编辑当日作息例外'}</Link>
        {formalPlan && <button type="button" aria-expanded={showVersions} onClick={() => setShowVersions((value) => !value)}>版本历史</button>}
        <Link to="/day/$date/draft" params={{ date }} className={draftSummary ? 'button-primary' : 'day-link'}>
          {draftSummary ? '查看草稿' : '草稿历史'}
        </Link>
      </>} />
    {plan.error && <div className="day-alert" role="alert">{errorMessage(plan.error)} 当前显示上次读取的数据。
      <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>}
    {!day.scheduleConfigured && <div className="day-alert">作息未配置。 <Link to="/schedule" className="day-link">配置作息</Link></div>}
    {runningTimer && runningTimer.businessDate !== date && <section className="day-alert day-row" aria-label="未结束计时">
      <span>「{runningTimer.ownerName}」仍在计时 · {runningTimer.businessDate} · {timerZone ? formatLocal(runningTimer.startedAt, timerZone).replace('T', ' ') : runningTimer.startedAt}</span>
      <Link to="/day/$date" params={{ date: runningTimer.businessDate }} className="day-link">查看原业务日期</Link>
      <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => stopNow(runningTimer)}>现在停止</button>
      <button type="button" className="day-link" disabled={commandsDisabled || timerReadPending}
        onClick={() => void correctReminder(runningTimer.segmentId)}>修正结束时刻</button>
    </section>}
    {timerReadError && <div role="status" className="day-alert">{timerReadError}</div>}
    <div className="day-grid">
      <Timeline day={day} slots={scheduleTrack} items={items} activeId={selectedItem?.planItemId} select={selectItem} />
      <div className="day-main">
        <section className="panel">
          <div className="day-panel-title">
            <h2>计划项</h2>
            <div className="day-actions">
              {hasUnplannedCreate && <button type="button" disabled={commandsDisabled || !enabledTags.length}
                onClick={() => openForm(createUnplannedForm(date, enabledTags))}>记录计划外活动</button>}
              {canAddPlanItem && <button className="button-secondary" type="button" disabled={commandsDisabled || !lifeTags.length}
                onClick={() => planEdit()}>新增计划项</button>}
            </div>
          </div>
          {!items.length && <p className="muted">{draftSummary ? '此业务日期有待审核草稿。' : '此业务日期没有计划项。'}</p>}
          <div className="day-item-list">{items.map((item) => <article key={item.planItemId} className="day-item"
            id={`plan-item-${item.planItemId}`} data-tone={(item.activityTag.builtinCode ?? item.activityTag.colorKey)?.toLowerCase()}
            data-selected={item.planItemId === selectedItem?.planItemId}>
            <div>{displayRange(item.timeRange, zone)}<small>{displayDuration(item.plannedMinutes * 60)}</small></div>
            <div>
              <button type="button" className="day-item-title" onClick={() => selectItem(item.planItemId)}>{item.title}</button>
              <small>{item.activityTag.name}</small>
              {day.relation === 'TODAY' && item.execution.status === 'NOT_STARTED' && item.hints.reachedPlannedTime
                && <span className="day-badge day-reached-time">已到计划时间</span>}
              <SchedulingConflicts conflicts={item.schedulingConflicts} zone={zone} />
            </div>
            <div className="day-actions">
              <span className="day-badge" data-status={item.execution.status}>{statusLabels[item.execution.status]}</span>
              <small>{runningTimer?.ownerType === 'PLAN_ITEM' && runningTimer.ownerId === item.planItemId ? <>
                <span className="day-timing">计时中 · {formatLocal(runningTimer.startedAt, zone).slice(11)} 开始</span>
                {item.hints.overPlannedDuration && <span className="day-over-duration">已超出计划时长</span>}
              </> : item.execution.actualSeconds == null ? displayDuration(null) : `实耗 ${displayDuration(item.execution.actualSeconds)}`}</small>
              <TimerButtons item={item} running={runningTimer} commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} />
            </div>
          </article>)}</div>
        </section>
        <section className="panel">
          <div className="day-panel-title"><h2>计划外活动</h2></div>
          {!unplannedActivities.length && <p className="muted">此业务日期没有计划外活动。</p>}
          <div className="day-item-list">{unplannedActivities.map((activity) => <article key={activity.unplannedActivityId}
            className="day-item day-activity" data-selected={activity.unplannedActivityId === selectedActivity?.unplannedActivityId}
            data-tone={(activity.activityTag.builtinCode ?? activity.activityTag.colorKey)?.toLowerCase()}>
            <div>
              <button type="button" className={activity.voided ? 'day-item-title day-voided' : 'day-item-title'}
                onClick={() => setSelection({ kind: 'UNPLANNED_ACTIVITY', id: activity.unplannedActivityId })}>{activity.name}</button>
              <small>{activity.activityTag.name}</small>
            </div>
            <div className="day-actions">
              {activity.voided ? <span className="day-badge">已作废 · 不计入</span>
                : <small>{runningTimer?.ownerId === activity.unplannedActivityId ? '计时中' : displayDuration(activity.actualSeconds)}</small>}
              <TimerButtons activity={activity} running={runningTimer} commandsDisabled={commandsDisabled}
                openForm={openForm} run={(action) => void run(action)} />
            </div>
          </article>)}</div>
        </section>
      </div>
      <DaySidebar className="day-sidebar">
        {showVersions ? <PlanVersions date={date} zone={zone} close={() => setShowVersions(false)} select={selectItem} /> : null}
        {!showVersions && selectedItem && <section className="panel stack">
          <h2>{selectedItem.title}</h2>
          <span className="day-panel-note">{selectedItem.activityTag.name}</span>
          <ExecutionDetails item={selectedItem} tags={enabledTags} zone={zone} running={runningTimer}
            commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} />
          <section className="day-detail-section stack">
            <h3>计划安排</h3>
            <p>时段 {displayRange(selectedItem.timeRange, zone)} · {displayDuration(selectedItem.plannedMinutes * 60)}</p>
            {canEditTime && <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => planEdit(selectedItem)}>修改计划时段</button>}
            {(canDeleteItem || deleteBlock) && <button type="button" className="day-link"
              title={deleteReason} disabled={commandsDisabled || !canDeleteItem} onClick={() => planRemove(selectedItem)}>删除计划项</button>}
          </section>
        </section>}
        {!showVersions && selectedActivity && <section className="panel stack">
          <h2 className={selectedActivity.voided ? 'day-voided' : undefined}>{selectedActivity.name}</h2>
          <span className="day-panel-note">{selectedActivity.activityTag.name}</span>
          <ExecutionDetails activity={selectedActivity} tags={enabledTags} zone={zone} running={runningTimer}
            commandsDisabled={commandsDisabled} openForm={openForm} run={(action) => void run(action)} />
        </section>}
      </DaySidebar>
    </div>
    {forms.map((form, index) => <DayDialog key={index} action={form} close={closeForm} refresh={refresh} zone={zone}
      correctTimer={index === 0 ? correctTimer : undefined} />)}
  </div>;
}
