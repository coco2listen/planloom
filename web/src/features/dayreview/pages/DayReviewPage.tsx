import { NotesSection } from '../../notes/components/NotesSection';
import { DeletionNoticeContext } from '../../../components/common/DesignFeedback';
import { useServiceUnavailable } from '../../../app/service-health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, Navigate } from '@tanstack/react-router';
import { useContext, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { DateBar } from '../../dayplan/components/DayFrame';
import { displayBusinessTime, displayDuration, displayRange, displayTime, formatLocal } from '../../../lib/business-time';
import { DaySidebar } from '../../dayplan/components/DaySidebar';
import { getDayPlan, useGetDayPlan } from '../../dayplan/api/dayplan';
import { DayDialog, DayRecoveryNotice } from '../../dayplan/components/DayDialog';
import { useDayActivityTags, useRefreshDay } from '../../dayplan/hooks/useDay';
import { useDayTaskReturn } from '../../dayplan/hooks/useDayTaskReturn';
import { reviewRoundAnchor } from '../../repetition/components/ReviewRoundDetails';
import { createUnplannedForm, ExecutionDetails, ScheduleActivityDetails, stopTimerAction } from '../../execution/components/ExecutionDetails';
import { useExecutionCommands } from '../../execution/hooks/useExecutionCommands';
import { statusLabels, type ExecutionSegmentVO, type UnplannedActivityVO } from '../../execution/types/execution';
import { ReviewTimeline, type ReviewSelection } from '../components/ReviewTimeline';
import { useGetDayReview } from '../api/dayreview';
import type { DayReviewItemVO, DayReviewVO } from '../types/dayreview';
import './day-review.css';

export function DayReviewPage({ date }: { date: string }) {
  const review = useGetDayReview(date);
  if (review.data?.day.relation === 'FUTURE') return <Navigate to="/day/$date" params={{ date }} replace />;
  if (!review.data) return <main className="day-page day-review-page page-frame">
    <ConnectionReadStatus time={review.dataUpdatedAt} />
    {review.error ? <Feedback error={review.error} retry={() => void review.refetch()} />
      : <p role="status">正在读取复盘…</p>}
  </main>;
  return <DayReviewContent key={date} date={date} data={review.data}
    readAt={review.dataUpdatedAt} error={review.error} recheck={() => void review.refetch()} />;
}

function DayReviewContent({ date, data, error, recheck, readAt }: {
  date: string; data: DayReviewVO; readAt: number; error: unknown; recheck: () => void;
}) {
  const { day, formalPlan, unplannedActivities, runningTimer, items, actualSegments } = data;
  const refresh = useRefreshDay(date);
  const { data: tags } = useDayActivityTags();
  const announceDeletion = useContext(DeletionNoticeContext);
  const heading = useRef<HTMLHeadingElement>(null);
  const activityHeading = useRef<HTMLHeadingElement>(null);
  const commands = useExecutionCommands(refresh, async () => (await getDayPlan(date)).data.data);
  const enabledTags = (tags ?? []).filter(tag => !tag.disabledAt);
  const canCreateActivity = day.allowedActions.includes('CREATE_UNPLANNED_ACTIVITY');
  const commandsDisabled = useServiceUnavailable() || commands.pending || error != null;
  const timerCommandsDisabled = commandsDisabled || commands.timerReadPending || commands.checkingWorkspace || !!commands.recovery;
  const { returned, remember } = useDayTaskReturn(true, heading);
  const [selection, setSelection] = useState<ReviewSelection | undefined>(() =>
    returned?.selectedId && items.some(row => row.item.planItemId === returned.selectedId)
      ? { kind: 'PLAN_ITEM', id: returned.selectedId } : undefined);
  const active: ReviewSelection | undefined = selection ?? (items[0] && { kind: 'PLAN_ITEM', id: items[0].item.planItemId });
  const planItem = active?.kind === 'PLAN_ITEM' ? items.find(row => row.item.planItemId === active.id)?.item : undefined;
  const activity = active?.kind === 'UNPLANNED_ACTIVITY' ? unplannedActivities.find(row => row.unplannedActivityId === active.id) : undefined;
  const zone = day.zoneId;
  const timerDate = runningTimer?.businessDate ?? date;
  const timerOrigin = useGetDayPlan(timerDate, { enabled: timerDate !== date });
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;
  const past = day.relation === 'PAST';
  const crossDateSegments = actualSegments.flatMap(segment => {
    const origin = segment.ownerBusinessDate;
    if (!origin || origin === date) return [];
    const shown = segment.ownerType === 'PLAN_ITEM'
      ? items.some(row => row.item.planItemId === segment.ownerId)
      : unplannedActivities.some(row => row.unplannedActivityId === segment.ownerId);
    return shown ? [] : [{ segment, origin }];
  });
  const now = Date.now();

  function locate(target: ReviewSelection) {
    setSelection(target);
    const row = document.getElementById(`review-${target.kind}-${target.id}`);
    row?.querySelector<HTMLElement>('.day-item-title')?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
  }

  const createActivity = canCreateActivity && <button className="day-create-activity" type="button"
    disabled={commandsDisabled || !enabledTags.length}
    onClick={() => commands.openForm(createUnplannedForm(date, enabledTags))}>记录计划外活动</button>;

  return <main className="day-page day-plan-page day-review-page page-frame">
    <NotesSection resource={{ businessDate: date }} renderHeader={addNote => <DateBar day={day} view="review" headingRef={heading}
      badge="复盘"
      summary={formalPlan ? <>
        <span>正式计划 · 第 {formalPlan.versionNo} 版</span>
        {past && <span className="day-total">计划已冻结</span>}
        {(() => {
          const counts = (['COMPLETED', 'IN_PROGRESS', 'INCOMPLETE', 'NOT_STARTED'] as const)
            .map(status => ({ status, count: items.filter(row => row.item.execution.status === status).length }))
            .filter(entry => entry.count > 0);
          return counts.length > 0 && <span className="day-counts">{counts.map(({ status, count }) =>
            <span data-status={status} key={status}>{statusLabels[status]} {count}</span>)}</span>;
        })()}
      </> : '无正式计划'}
      controls={<>{addNote}<Link to="/day/$date" params={{ date }} className="button">返回日计划</Link></>} />} />
    <ConnectionReadStatus time={readAt} />
    {commands.recovery && !commands.forms.length && !commands.pending && <DayRecoveryNotice recovery={commands.recovery} resume={commands.resumeRecovery} />}
    {error != null && <Feedback error={error} retry={recheck}>当前显示上次读取的数据。</Feedback>}
    <div className="review-priorities">
      <ReviewOverview data={data} />
      {runningTimer && <section className="panel review-overview review-running-timer" aria-label="运行中计时">
        <header><h2>运行中计时</h2></header>
        <p>「{runningTimer.ownerName}」的计时仍在运行，开始于 {timerZone
          ? displayBusinessTime(runningTimer.startedAt, timerZone) : runningTimer.startedAt}</p>
        <div className="day-actions">
          <button type="button" className="day-link" disabled={timerCommandsDisabled}
            onClick={() => void commands.correctReminder(runningTimer.segmentId)}>修正结束时刻</button>
          <button type="button" className="button-secondary" disabled={timerCommandsDisabled}
            onClick={() => void commands.run(stopTimerAction(runningTimer))}>现在停止</button>
        </div>
      </section>}
      {commands.timerReadError && <p role="status" className="day-alert">{commands.timerReadError}</p>}
    </div>
    <div className="day-grid" data-has-detail={Boolean(planItem || activity)}>
      <ReviewTimeline data={data} selection={active} select={locate} now={now} />
      <div className="day-main">
        {(formalPlan || items.length > 0) && <section className="panel day-plan-card">
          <div className="day-panel-title">
            <h2>计划项</h2>
            {!items.length && <small className="muted">此业务日期没有计划项</small>}
          </div>
          <div className="day-item-list">{items.map(row => <ReviewPlanRow key={row.item.planItemId}
            row={row} zone={zone} running={runningTimer} select={setSelection} selected={planItem === row.item} />)}</div>
        </section>}
        {crossDateSegments.length > 0 && <section className="panel day-plan-card">
          <div className="day-panel-title"><h2>其他日期安排的实际投入</h2></div>
          <ul className="day-item-list">
            {crossDateSegments.map(({ segment, origin }) => <li key={segment.segmentId} className="review-cross-date">
              <Link to="/day/$date" params={{ date: origin }} className="day-link">
                {segment.ownerName} · {origin}
              </Link>
              <span>{actualTimeLabel(segment, date, zone)}
                {segment.voided && ' · 已作废'}</span>
            </li>)}
          </ul>
        </section>}
        <section className="panel day-plan-card">
          <div className="day-panel-title"><h2 ref={activityHeading} tabIndex={-1}>计划外活动</h2>
            {createActivity}
          </div>
          <div className="day-item-list">{unplannedActivities.map(row =>
            <ReviewActivityRow key={row.unplannedActivityId} activity={row} zone={zone}
              running={runningTimer} selected={activity === row} select={setSelection} />)}</div>
          {unplannedActivities.length === 0 && <p className="muted">此业务日期没有计划外活动。</p>}
        </section>
      </div>
      <DaySidebar className="day-sidebar">
        {planItem && <ExecutionDetails key={planItem.planItemId} item={planItem} tags={enabledTags} zone={zone}
          running={runningTimer} commandsDisabled={commandsDisabled} openForm={commands.openForm} run={commands.run} refresh={refresh}
          saved={error == null} taskTitle={planItem.task && <Link to="/tasks/$taskId"
            params={{ taskId: planItem.task.taskId }} hash={planItem.review && reviewRoundAnchor(planItem.review)}
            state={{ fromDayView: { date, view: 'review' } }} id={'review-task-' + planItem.planItemId}
            onClick={event => remember(event, planItem.planItemId)} className="day-task-link">{planItem.title}</Link>} />}
        {activity && (activity.scheduleTimeRange ? <ScheduleActivityDetails key={activity.unplannedActivityId}
          draftId={activity.unplannedActivityId} activity={activity} date={date} zone={zone} dayRelation={day.relation}
          schedule={{ name: activity.name, activityTagId: activity.activityTag.activityTagId, range: activity.scheduleTimeRange }}
          running={runningTimer} runningZone={timerZone} commandsDisabled={commandsDisabled} timerDisabled={timerCommandsDisabled}
          openForm={commands.openForm} run={commands.run} />
          : <ExecutionDetails key={activity.unplannedActivityId} activity={activity} tags={enabledTags} zone={zone}
            running={runningTimer} commandsDisabled={commandsDisabled} openForm={commands.openForm} run={commands.run} refresh={refresh} saved={error == null}
            reportActivityDeletion={announceDeletion} restoreActivityListFocus={() => activityHeading.current?.focus()} />)}
      </DaySidebar>
    </div>
    {commands.forms.map((form, index) => <DayDialog key={form.dialogId} action={form} close={() => commands.closeForm(form.dialogId)}
      refresh={refresh} zone={zone} correctTimer={index === 0 ? commands.correctTimer : undefined} />)}
  </main>;
}

function ReviewOverview({ data }: { data: DayReviewVO }) {
  const { summary, day, formalPlan, historicalConfirmedAt } = data;
  const hasPlannedActual = formalPlan != null || summary.itemsWithRecords > 0;
  const stats = [
    { label: '计划预计时长', value: summary.plannedMinutes == null ? null : summary.plannedMinutes * 60,
      show: summary.plannedMinutes != null },
    { label: '计划内实际投入', value: hasPlannedActual ? summary.plannedActualSeconds : null,
      show: hasPlannedActual },
    { label: '计划外实际投入', value: summary.unplannedActualSeconds, show: true },
    { label: '总实际投入', value: summary.totalActualSeconds, show: hasPlannedActual },
  ].filter(stat => stat.show);
  const delta = summary.plannedMinutes == null ? null : summary.plannedActualSeconds - summary.plannedMinutes * 60;
  const difference = delta == null ? null : delta === 0 ? '计划内投入与预计相同'
    : `计划内投入比预计${delta > 0 ? '多' : '少'} ${duration(Math.abs(delta))}`;
  return <section className="panel review-overview">
    <header><h2>复盘概况</h2>
      <small>{day.relation === 'TODAY'
        ? `业务日至${formatLocal(day.endAt, day.zoneId).slice(0, 10) === day.businessDate ? '' : '次日'} ${displayTime(day.endAt, day.zoneId)} 结束`
        : `业务日已于 ${endDate(day.endAt, day.zoneId)} 结束`}</small>
    </header>
    <dl>{stats.map(stat => <div key={stat.label}>
      <dt>{stat.label}</dt>
      <dd>{stat.value == null ? '—' : duration(stat.value)}</dd>
    </div>)}</dl>
    {difference && <p className="review-investment-delta">{difference}</p>}
    {summary.unfinishedSince && <small>{summary.unfinishedSegmentCount} 个未结束的执行时段（
      {displayTime(summary.unfinishedSince, day.zoneId)} 起）尚未计入实际投入。</small>}
    {historicalConfirmedAt && <small>旧版确认记录 · {displayBusinessTime(historicalConfirmedAt, day.zoneId)}</small>}
  </section>;
}

function actualTimeLabel(segment: ExecutionSegmentVO, date: string, zone: string) {
  const [startDate, startTime] = formatLocal(segment.startedAt, zone).split('T');
  const start = startDate === date ? startTime : `${startDate} ${startTime}`;
  if (!segment.endedAt) return `${start}—计时中`;
  const [endDate, endTime] = formatLocal(segment.endedAt, zone).split('T');
  return startDate === endDate ? `${start}–${endTime}` : `${startDate} ${startTime}–${endDate} ${endTime}`;
}

function endDate(instant: string, zone: string) {
  const [date, time] = formatLocal(instant, zone).split('T');
  const [, month, day] = date.split('-');
  return `${Number(month)}月${Number(day)}日 ${time}`;
}

function duration(seconds: number) {
  if (seconds === 0) return '0 分钟';
  const label = displayDuration(seconds);
  return label.includes('小时') ? label.replace('分钟', '分') : label;
}

function tone(tag: { builtinCode?: string | null; colorKey?: string | null }) {
  return (tag.colorKey ?? tag.builtinCode)?.toLowerCase();
}

function ReviewPlanRow({ row, zone, running, selected, select }: {
  row: DayReviewItemVO; zone: string; running?: ExecutionSegmentVO; selected: boolean;
  select: (item: ReviewSelection) => void;
}) {
  const { item, actualMinusPlannedSeconds } = row;
  const timer = running?.ownerType === 'PLAN_ITEM' && running.ownerId === item.planItemId ? running : undefined;
  const status = item.execution.status;
  return <article className="day-item review-plan-row" data-kind={item.kind} data-tone={tone(item.activityTag)}
    data-selected={selected} id={`review-PLAN_ITEM-${item.planItemId}`}>
    <div>{displayRange(item.timeRange, zone)}<small>{duration(item.plannedMinutes * 60)}</small></div>
    <div>
      <div className="day-item-context">
        {item.review && <span className="day-badge">复习 · 第 {item.review.round} 轮</span>}
        <button className="day-item-title" type="button" onClick={() => select({ kind: 'PLAN_ITEM', id: item.planItemId })}>{item.title}</button>
        {item.kind === 'LIFE' && <span className="day-badge day-life-badge">生活计划项</span>}
      </div>
      <small>{[...(item.task?.goalPath ?? []), item.activityTag.name].join(' · ')}</small>
    </div>
    <div className="review-row-facts">
      <span className="day-item-status" data-status={status}>{statusLabels[status]}</span>
      <div className="review-row-duration">
        {timer ? <><span className="day-timing">计时中</span><small>未结束，不计入</small></>
          : <>
            <span>{item.execution.actualSeconds == null ? '未记录耗时' : duration(item.execution.actualSeconds)}</span>
            {actualMinusPlannedSeconds != null && <small>{actualMinusPlannedSeconds === 0 ? '与计划一致'
              : `比计划${actualMinusPlannedSeconds > 0 ? '多' : '少'} ${duration(Math.abs(actualMinusPlannedSeconds))}`}</small>}
          </>}
      </div>
      {item.review?.passedAt && <small className="review-passed">第 {item.review.round} 轮已达标</small>}
    </div>
  </article>;
}

function ReviewActivityRow({ activity, zone, running, selected, select }: {
  activity: UnplannedActivityVO; zone: string; running?: ExecutionSegmentVO; selected: boolean;
  select: (item: ReviewSelection) => void;
}) {
  const valid = activity.segments.filter(segment => !segment.voided && segment.endedAt);
  const single = valid.length === 1 ? valid[0] : undefined;
  return <article className="day-item day-activity" data-selected={selected} data-tone={tone(activity.activityTag)}
    id={`review-UNPLANNED_ACTIVITY-${activity.unplannedActivityId}`}>
    <div className="day-activity-time">{single?.endedAt ? displayRange({ startAt: single.startedAt, endAt: single.endedAt }, zone)
      : valid.length ? `${valid.length} 个时段` : '—'}
    </div>
    <div>
      {activity.review && <span className="day-badge day-review-badge">复习 · 第 {activity.review.round} 轮</span>}
      <button type="button" className={activity.voided ? 'day-item-title day-voided' : 'day-item-title'}
        aria-pressed={selected} onClick={() => select({ kind: 'UNPLANNED_ACTIVITY', id: activity.unplannedActivityId })}>{activity.name}</button>
      <small>{activity.activityTag.name} · {activity.scheduleTimeRange ? '作息安排'
        : activity.task ? `关联任务：${activity.task.name}` : '未关联任务'}</small>
    </div>
    <div className="day-activity-actual">
      {activity.voided ? '已作废 · 不计入' : running?.ownerType === 'UNPLANNED_ACTIVITY' && running.ownerId === activity.unplannedActivityId
        ? '计时中' : activity.actualSeconds == null ? '未记录耗时' : duration(activity.actualSeconds)}
      
    </div>
    {!activity.voided && activity.review?.passedAt && <small className="review-passed">第 {activity.review.round} 轮已达标</small>}
  </article>;
}
