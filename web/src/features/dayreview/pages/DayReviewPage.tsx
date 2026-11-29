import { DeletionNoticeContext } from '../../../components/common/DesignFeedback';
import { useServiceUnavailable } from '../../settings/api/health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, Navigate } from '@tanstack/react-router';
import { Calendar, TriangleAlert } from 'lucide-react';
import { useContext, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { TransportError } from '../../../lib/http';
import { DateBar, displayBusinessTime, displayDuration, displayRange, displayTime, formatLocal } from '../../dayplan/components/DayFrame';
import { DaySidebar } from '../../dayplan/components/DaySidebar';
import { getDayPlan, useGetDayPlan } from '../../dayplan/api/dayplan';
import { DayDialog, DayRecoveryNotice, idempotencyHeaders, type DayForm } from '../../dayplan/components/DayDialog';
import { useDayActivityTags, useRefreshDay } from '../../dayplan/hooks/useDay';
import { useDayTaskReturn } from '../../dayplan/hooks/useDayTaskReturn';
import { reviewRoundAnchor } from '../../repetition/components/ReviewRoundDetails';
import { createUnplannedForm, ExecutionDetails, ScheduleActivityDetails, stopTimerAction } from '../../execution/components/ExecutionDetails';
import { useExecutionCommands } from '../../execution/hooks/useExecutionCommands';
import { statusLabels, type ExecutionSegmentVO, type UnplannedActivityVO } from '../../execution/types/execution';
import { ReviewTimeline, type ReviewSelection } from '../components/ReviewTimeline';
import { confirmDayReview, useGetDayReview } from '../api/dayreview';
import type { DayReviewConfirmationVO, DayReviewConfirmationStateVO, DayReviewItemVO, DayReviewVO, PendingCheckVO } from '../types/dayreview';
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
    readAt={review.dataUpdatedAt} error={review.error} recheck={() => void review.refetch()}
    readConfirmation={async () => (await review.refetch({ throwOnError: true })).data?.confirmation} />;
}

function DayReviewContent({ date, data, error, recheck, readAt, readConfirmation }: {
  date: string; data: DayReviewVO; readAt: number; error: unknown; recheck: () => void;
  readConfirmation: () => Promise<DayReviewConfirmationStateVO | undefined>;
}) {
  const { day, formalPlan, pendingChecks, unplannedActivities, runningTimer, items, confirmation } = data;
  const refresh = useRefreshDay(date);
  const { data: tags } = useDayActivityTags();
  const announceDeletion = useContext(DeletionNoticeContext);
  const heading = useRef<HTMLHeadingElement>(null);
  const activityHeading = useRef<HTMLHeadingElement>(null);
  const confirmationStatus = useRef<HTMLParagraphElement>(null);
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
  const now = Date.now();

  function locate(target: ReviewSelection) {
    setSelection(target);
    document.getElementById(`review-${target.kind}-${target.id}`)?.scrollIntoView({ block: 'nearest' });
  }

  const createActivity = canCreateActivity && <button className="day-create-activity" type="button"
    disabled={commandsDisabled || !enabledTags.length}
    onClick={() => commands.openForm(createUnplannedForm(date, enabledTags))}>记录计划外活动</button>;

  return <main className="day-page day-plan-page day-review-page page-frame">
    <DateBar day={day} compactPicker review headingRef={heading}
      badge={confirmation ? '复盘 · 已确认' : '复盘 · 未确认'}
      badgeTone={confirmation ? 'confirmed' : undefined}
      badgesAfter={confirmation?.updatedAfterConfirmation && <span className="day-badge">复盘确认后有更新</span>}
      summary={formalPlan ? <>
        <span>正式计划 · 第 {formalPlan.versionNo} 版</span>
        <span className="day-total">共 {formalPlan.itemCount} 项</span>
        <span className="day-counts">{(['COMPLETED', 'IN_PROGRESS', 'INCOMPLETE', 'NOT_STARTED'] as const).map(status =>
          <span data-status={status} key={status}>{statusLabels[status]} {items.filter(row => row.item.execution.status === status).length}</span>)}</span>
      </> : '无正式计划'}
      controls={<>
        {confirmation && <p ref={confirmationStatus} className="review-confirmation-times" role="status" tabIndex={-1}>
          首次确认于 {displayBusinessTime(confirmation.firstConfirmedAt, zone)}
          {confirmation.lastUpdatedAt && ' · 最近更新 ' + displayBusinessTime(confirmation.lastUpdatedAt, zone)}
        </p>}
        <Link to="/day/$date" params={{ date }} className="button">返回日计划</Link>
        {!confirmation && <button type="button" className="button-primary" disabled={commandsDisabled}
          onClick={event => {
            const trigger = event.currentTarget;
            commands.openForm(confirmationForm(data, readConfirmation, () => {
              (confirmationStatus.current ?? (trigger.isConnected ? trigger : heading.current))?.focus({ preventScroll: true });
            }));
          }}>{past ? '确认该日复盘' : '确认今日复盘'}</button>}
      </>} />
    <ConnectionReadStatus time={readAt} />
    {commands.recovery && !commands.forms.length && !commands.pending && <DayRecoveryNotice recovery={commands.recovery} resume={commands.resumeRecovery} />}
    {error != null && <Feedback error={error} retry={recheck}>当前显示上次读取的数据。</Feedback>}
    <div className="day-grid" data-has-detail={Boolean(planItem || activity)}>
      <ReviewTimeline data={data} selection={active} select={locate} now={now} />
      <div className="day-main">
        {pendingChecks.length > 0 && <ReviewPendingChecks checks={pendingChecks} zone={zone} timerZone={timerZone} locate={locate}
          disabled={timerCommandsDisabled}
          correct={segment => void commands.correctReminder(segment.segmentId)}
          stop={segment => void commands.run(stopTimerAction(segment))} />}
        {commands.timerReadError && <p role="status" className="day-alert">{commands.timerReadError}</p>}
        <ReviewOverview data={data} />
        <section className="panel day-plan-card">
          <div className="day-panel-title">
            <h2>计划项</h2>
            <div className="day-actions">
              {formalPlan && createActivity}
              {formalPlan && <small className="muted">{past ? '业务日已结束，计划已冻结' : '计划层修改请在日计划中进行'}</small>}
            </div>
          </div>
          {items.length === 0 && <div className="day-empty"><Calendar size={24} aria-hidden />
            <p>{formalPlan ? '此业务日期没有计划项' : '该日没有正式计划'}</p>
            {!formalPlan && <small className="muted">可以只针对下方的计划外活动复盘。</small>}</div>}
          <div className="day-item-list">{items.map(row => <ReviewPlanRow key={row.item.planItemId}
            row={row} zone={zone} running={runningTimer} select={setSelection} selected={planItem === row.item} />)}</div>
        </section>
        <section className="panel day-plan-card">
          <div className="day-panel-title"><span className="review-section-title"><h2 ref={activityHeading} tabIndex={-1}>计划外活动</h2>
            <small className="muted">不改变正式计划</small></span>
            {!formalPlan && createActivity}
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

function confirmationForm({ day, summary, pendingChecks, formalPlan }: DayReviewVO,
  readConfirmation: () => Promise<DayReviewConfirmationStateVO | undefined>, restoreFocus: () => void): DayForm {
  const { businessDate, zoneId, relation } = day;
  let receipt: DayReviewConfirmationVO | undefined;
  async function verify() {
    if (!receipt) return false;
    const current = await readConfirmation();
    if (receipt.businessDate !== businessDate || current?.firstConfirmedAt !== receipt.confirmedAt) {
      throw new Error('确认结果还无法读回，请重新核实。');
    }
    return true;
  }
  const today = relation === 'TODAY';
  const localEnd = formatLocal(day.endAt, zoneId);
  const [, month, dayOfMonth] = businessDate.split('-').map(Number);
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(businessDate + 'T12:00:00Z'));
  const timerCount = pendingChecks.filter(check => check.kind === 'RUNNING_TIMER').length;
  const inProgressCount = pendingChecks.length - timerCount;
  const pending = [
    timerCount > 0 && `${timerCount} 个计时仍在运行`,
    inProgressCount > 0 && `${inProgressCount} 个计划项仍为进行中`,
  ].filter(Boolean).join('，');
  return {
    title: today ? '确认今日复盘？' : '确认该日复盘？',
    submitLabel: '确认复盘',
    confirmationNote: '确认后不可撤销',
    dialogClassName: 'review-confirmation-dialog',
    content: <div className="review-confirmation-body">
      <p>确认只记录这一次的确认时间，不修改任何执行记录。</p>
      <dl className="draft-decision-summary">
        <dt>复盘日期</dt>
        <dd>{month}月{dayOfMonth}日 {weekday} · {today
          ? `业务日至${localEnd.slice(0, 10) === businessDate ? '' : '次日'} ${localEnd.slice(11)} 结束`
          : `业务日已于 ${displayBusinessTime(day.endAt, zoneId)} 结束`}</dd>
      </dl>
      <dl className="draft-decision-summary">
        <dt>当前记录</dt>
        <dd>{(formalPlan || summary.itemsWithRecords > 0) && `计划内 ${duration(summary.plannedActualSeconds)} · `}
          计划外 {duration(summary.unplannedActualSeconds)} · 总投入 {duration(summary.totalActualSeconds)}</dd>
      </dl>
      {pendingChecks.length > 0 && <p className="day-alert">
        <TriangleAlert size={16} aria-hidden /><span>还有 {pendingChecks.length} 项待核对：{pending}。可以先确认，之后再处理。</span>
      </p>}
      <p>{today && '确认只代表当前的记录情况，不表示业务日已结束。'}确认后仍可补录与修正，页面会显示「复盘确认后有更新」。</p>
    </div>,
    submit: async (_, key) => {
      receipt = (await confirmDayReview(businessDate, idempotencyHeaders(key))).data.data;
      try {
        await verify();
      } catch (cause) {
        throw new TransportError(true, cause, true);
      }
    },
    readResult: verify,
    refreshAfterConflict: true,
    restoreFocus,
  };
}

function ReviewOverview({ data }: { data: DayReviewVO }) {
  const { summary, day, formalPlan } = data;
  const hasPlannedActual = formalPlan != null || summary.itemsWithRecords > 0;
  const stats = [
    { label: '计划预计时长', value: summary.plannedMinutes == null ? null : summary.plannedMinutes * 60,
      caption: formalPlan ? day.planLayerFrozen ? `最后有效正式版本第 ${formalPlan.versionNo} 版`
        : undefined : '该日没有正式计划'  },
    { label: '计划内实际投入', value: hasPlannedActual ? summary.plannedActualSeconds : null,
      caption: hasPlannedActual ? `${summary.itemsWithRecords} 项计划项有记录` : '该日没有正式计划' },
    { label: '计划外实际投入', value: summary.unplannedActualSeconds, caption: `${summary.unplannedActivityCount} 条计划外活动` },
    { label: '总实际投入', value: summary.totalActualSeconds, caption: hasPlannedActual
      ? day.planLayerFrozen ? '计划内与计划外之和' : undefined : '只有计划外投入' },
  ];
  return <section className="panel review-overview">
    <header><h2>复盘概况</h2>
      <small>{day.relation === 'TODAY'
        ? `业务日至${formatLocal(day.endAt, day.zoneId).slice(0, 10) === day.businessDate ? '' : '次日'} ${displayTime(day.endAt, day.zoneId)} 结束${formalPlan ? '' : '，数字随记录更新'}`
        : `业务日已于 ${endDate(day.endAt, day.zoneId)} 结束`}</small>
    </header>
    <dl>{stats.map(stat => <div key={stat.label}>
      <dt>{stat.label}</dt>
      <dd>{stat.value == null ? '—' : duration(stat.value)}</dd>
      {stat.caption && <small>{stat.caption}</small>}
    </div>)}</dl>
    <small>{formalPlan ? day.planLayerFrozen
      ? '计划预计时长按业务日结束时最后有效的正式版本计算，补录与修正执行记录不改变它；实际投入按最新有效记录计算。'
      : '计划预计时长以业务日结束时最后有效的正式版本为准。'
      : hasPlannedActual ? '该日没有正式计划，实际投入计入当天开始的执行记录。'
        : '该日没有正式计划，只针对计划外活动复盘；计划外活动不参与预计与实际对比。'}
      {summary.unfinishedSince && <> {summary.unfinishedSegmentCount} 个未结束的执行时段（{displayTime(summary.unfinishedSince, day.zoneId)} 起）尚未计入实际投入。</>}
    </small>
  </section>;
}

function ReviewPendingChecks({ checks, zone, timerZone, locate, disabled, correct, stop }: {
  checks: PendingCheckVO[]; zone: string; timerZone?: string; locate: (item: ReviewSelection) => void;
  disabled: boolean; correct: (segment: ExecutionSegmentVO) => void; stop: (segment: ExecutionSegmentVO) => void;
}) {
  return <section className="review-checks" aria-label="待核对提醒">
    <TriangleAlert size={16} aria-hidden />
    <div>
      <h2>{checks.length} 项待核对</h2>
      {checks.map(check => <div className="review-check-line" data-kind={check.kind} key={check.kind + check.ownerId}>
        <p>「{check.ownerName}」{check.kind === 'RUNNING_TIMER'
          ? `的计时仍在运行，开始于 ${check.segment && timerZone ? displayTime(check.segment.startedAt, timerZone) : '—'}`
          : <>仍为进行中{check.segment?.endedAt && `，最近执行时段 ${displayRange({
            startAt: check.segment.startedAt, endAt: check.segment.endedAt,
          }, zone)}`}</>}</p>
        {check.kind === 'RUNNING_TIMER' && check.segment ? <div className="day-actions">
          <button type="button" className="day-link" disabled={disabled}
            onClick={() => correct(check.segment!)}>修正结束时刻</button>
          <button type="button" className="button-secondary" disabled={disabled}
            onClick={() => stop(check.segment!)}>现在停止</button>
        </div> : <button type="button" className="day-link" onClick={() => locate({ kind: check.ownerType, id: check.ownerId })}>
          {check.ownerType === 'PLAN_ITEM' ? '定位到计划项' : '定位到计划外活动'}
        </button>}
      </div>)}
      <small>计时不会自动停止，执行状态也不会自动改变。确认复盘不要求先处理这些项。</small>
    </div>
  </section>;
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
      <small>{activity.actualSeconds == null ? '未记录耗时' : duration(activity.actualSeconds)}</small></div>
    <div>
      {activity.review && <span className="day-badge day-review-badge">复习 · 第 {activity.review.round} 轮</span>}
      <button type="button" className={activity.voided ? 'day-item-title day-voided' : 'day-item-title'}
        onClick={() => select({ kind: 'UNPLANNED_ACTIVITY', id: activity.unplannedActivityId })}>{activity.name}</button>
      <small>{activity.activityTag.name} · {activity.scheduleTimeRange ? '作息安排'
        : activity.task ? `关联任务：${activity.task.name}` : '未关联任务'}</small>
    </div>
    <div className="day-activity-actual">
      {activity.voided ? '已作废 · 不计入' : running?.ownerType === 'UNPLANNED_ACTIVITY' && running.ownerId === activity.unplannedActivityId
        ? '计时中' : activity.actualSeconds == null ? '未记录耗时' : duration(activity.actualSeconds)}
      {!activity.voided && activity.actualSeconds != null && <small>实际耗时</small>}
    </div>
    {!activity.voided && activity.review?.passedAt && <small className="review-passed">第 {activity.review.round} 轮已达标</small>}
  </article>;
}
