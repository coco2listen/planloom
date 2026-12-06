import { DayNotesSection } from '../components/DayNotesSection';
import { DeletionNoticeContext } from '../../../components/common/DesignFeedback';
import { useServiceUnavailable } from '../../../app/service-health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Link, Navigate } from '@tanstack/react-router';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { useContext, useEffect, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '../../../components/ui/dialog';
import { DateBar } from '../../dayplan/components/DayFrame';
import { displayBusinessTime, displayDuration, displayRange, displayTime, formatLocal } from '../../../lib/business-time';
import { getDayPlan, useGetDayPlan } from '../../dayplan/api/dayplan';
import { DayDialog } from '../../dayplan/components/DayDialog';
import { useDayActivityTags, useRefreshDay } from '../../dayplan/hooks/useDay';
import { useDayTaskReturn } from '../../dayplan/hooks/useDayTaskReturn';
import { reviewRoundAnchor } from '../../repetition/components/ReviewRoundDetails';
import { ExecutionDetails, ScheduleActivityDetails, stopTimerAction } from '../../execution/components/ExecutionDetails';
import { useExecutionCommands } from '../../execution/hooks/useExecutionCommands';
import { statusLabels, type ExecutionSegmentVO } from '../../execution/types/execution';
import { ReviewTimeline, type ReviewSelection } from '../components/ReviewTimeline';
import { useGetDayReview } from '../api/dayreview';
import type { DayReviewItemVO, DayReviewVO } from '../types/dayreview';
import './day-review.css';

function useDesktopDetail() {
  const [desktop, setDesktop] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true));
  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return desktop;
}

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
  const { day, unplannedActivities, runningTimer, items, actualSegments } = data;
  const refresh = useRefreshDay(date);
  const { data: tags } = useDayActivityTags();
  const announceDeletion = useContext(DeletionNoticeContext);
  const heading = useRef<HTMLHeadingElement>(null);
  const drawerTrigger = useRef<HTMLElement | null>(null);
  const commands = useExecutionCommands(refresh, async () => (await getDayPlan(date)).data.data);
  const enabledTags = (tags ?? []).filter(tag => !tag.disabledAt);
  const commandsDisabled = useServiceUnavailable() || commands.pending || error != null;
  const timerCommandsDisabled = commandsDisabled || commands.timerReadPending;
  const { returned, remember } = useDayTaskReturn(true, heading);
  const [selection, setSelection] = useState<ReviewSelection | undefined>(() =>
    returned?.selectedId && items.some(row => row.item.planItemId === returned.selectedId)
      ? { kind: 'PLAN_ITEM', id: returned.selectedId } : undefined);
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const pulseTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(pulseTimer.current), []);
  const [pulsedKey, setPulsedKey] = useState<string | null>(null);
  const isDesktop = useDesktopDetail();

  const active: ReviewSelection | undefined = selection ?? (items[0] && { kind: 'PLAN_ITEM', id: items[0].item.planItemId });
  const planItem = active?.kind === 'PLAN_ITEM' ? items.find(row => row.item.planItemId === active.id)?.item : undefined;
  const activity = active?.kind === 'UNPLANNED_ACTIVITY' ? unplannedActivities.find(row => row.unplannedActivityId === active.id) : undefined;
  const zone = day.zoneId;
  const timerDate = runningTimer?.businessDate ?? date;
  const timerOrigin = useGetDayPlan(timerDate, { enabled: timerDate !== date });
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;

  const crossDateSegments = actualSegments.flatMap(segment => {
    const origin = segment.ownerBusinessDate;
    if (!origin || origin === date) return [];
    const shown = segment.ownerType === 'PLAN_ITEM'
      ? items.some(row => row.item.planItemId === segment.ownerId)
      : unplannedActivities.some(row => row.unplannedActivityId === segment.ownerId);
    return shown ? [] : [{ segment, origin }];
  });
  const now = Date.now();

  function selectRow(target: ReviewSelection, trigger?: HTMLElement | null) {
    setSelection(target);
    if (isDesktop) {
      setDetailsExpanded(true);
    } else {
      drawerTrigger.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      setMobileDrawerOpen(true);
    }
  }

  function locateFromTimeline(target: ReviewSelection) {
    if (target.kind === 'UNPLANNED_ACTIVITY') {
      selectRow(target);
      return;
    }
    setSelection(target);
    const key = `${target.kind}-${target.id}`;
    setPulsedKey(key);
    window.clearTimeout(pulseTimer.current);
    pulseTimer.current = window.setTimeout(() => setPulsedKey(null), 380);
    if (isDesktop) {
      setDetailsExpanded(true);
    }
    const row = document.getElementById(`review-${key}`);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'instant' : 'smooth' });
    row?.querySelector<HTMLElement>('.day-item-title')?.focus({ preventScroll: true });
  }

  const hasDetail = Boolean(planItem || activity);
  const detailNode = <>
    {planItem && <ExecutionDetails key={planItem.planItemId} item={planItem} tags={enabledTags} zone={zone}
      running={runningTimer} commandsDisabled={commandsDisabled} openForm={commands.openForm} run={commands.run} refresh={refresh}
      close={!isDesktop ? () => setMobileDrawerOpen(false) : undefined}
      saved={error == null} taskTitle={planItem.task && <Link to="/tasks/$taskId"
        params={{ taskId: planItem.task.taskId }} hash={planItem.review && reviewRoundAnchor(planItem.review)}
        state={{ fromDayView: { date, view: 'review' } }} id={'review-task-' + planItem.planItemId}
        onClick={event => remember(event, planItem.planItemId)} className="day-task-link">{planItem.title}</Link>} />}
    {activity && (activity.scheduleTimeRange ? <ScheduleActivityDetails key={activity.unplannedActivityId}
      draftId={activity.unplannedActivityId} activity={activity} date={date} zone={zone} dayRelation={day.relation}
      schedule={{ name: activity.name, activityTagId: activity.activityTag.activityTagId, range: activity.scheduleTimeRange }}
      close={!isDesktop ? () => setMobileDrawerOpen(false) : undefined}
      running={runningTimer} runningZone={timerZone} commandsDisabled={commandsDisabled} timerDisabled={timerCommandsDisabled}
      openForm={commands.openForm} run={commands.run} />
      : <ExecutionDetails key={activity.unplannedActivityId} activity={activity} tags={enabledTags} zone={zone}
        close={!isDesktop ? () => setMobileDrawerOpen(false) : undefined}
        running={runningTimer} commandsDisabled={commandsDisabled} openForm={commands.openForm} run={commands.run} refresh={refresh} saved={error == null}
        reportActivityDeletion={announceDeletion} restoreActivityListFocus={() => heading.current?.focus()} />)}
  </>;

  return <main className="day-page day-formal-page day-review-page page-frame">
    <DayNotesSection
      businessDate={date}
      displayMode="flat-review"
      renderHeader={addNote => (
        <DateBar
          day={day}
          view="review"
          headingRef={heading}
          controls={<>
            {addNote}
            <Link to="/day/$date" params={{ date }} className="button-secondary">返回日计划</Link>
          </>}
        />
      )}
    />
    <ConnectionReadStatus time={readAt} />
    {error != null && <Feedback error={error} retry={recheck}>当前显示上次读取的数据。</Feedback>}
    <div className="review-priorities">
      <ReviewOverview data={data} />
      {runningTimer && <section className="panel review-overview review-running-timer" aria-label="运行中计时">
        <header><h2>运行中计时</h2></header>
        <p className="text-sm text-[#1F2124]">「{runningTimer.ownerName}」的计时仍在运行，开始于 {timerZone
          ? displayBusinessTime(runningTimer.startedAt, timerZone) : runningTimer.startedAt}</p>
        <div className="day-actions">
          <button type="button" className="button-secondary" disabled={timerCommandsDisabled}
            onClick={() => void commands.correctReminder(runningTimer.segmentId)}>修正结束时刻</button>
          <button type="button" className="button-secondary" disabled={timerCommandsDisabled}
            onClick={() => void commands.run(stopTimerAction(runningTimer))}>现在停止</button>
        </div>
      </section>}
      {commands.timerReadError && <p role="status" className="day-alert">{commands.timerReadError}</p>}
    </div>

    <ReviewTimeline data={data} selection={active} select={locateFromTimeline} now={now} />

    <div className="review-layout-grid" data-has-detail={isDesktop && hasDetail} data-details-collapsed={isDesktop && hasDetail && !detailsExpanded}>
      <div className="day-main">
        <section className="panel day-plan-card">
          <div className="day-panel-title">
            <h2>计划项</h2>
          </div>
          {items.length > 0 ? (
            <div className="day-item-list">{items.map(row => <ReviewPlanRow key={row.item.planItemId}
              row={row} zone={zone} running={runningTimer}
              pulsed={pulsedKey === `PLAN_ITEM-${row.item.planItemId}`}
              select={(sel, trigger) => selectRow(sel, trigger)}
              selected={planItem === row.item} />)}</div>
          ) : (
            <div className="review-empty-state">
              <p>当日尚未安排正式计划项；如已有实际计时记录，将汇入上方概况与时间轴。</p>
              <Link to="/day/$date" params={{ date }} className="review-empty-cta">前往日计划安排</Link>
            </div>
          )}
        </section>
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
      </div>

      {isDesktop && hasDetail && (
        <aside className="day-sidebar day-plan-detail review-detail-sidebar" aria-label="复盘详情">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="day-detail-toggle"
            aria-label={detailsExpanded ? '收起详情' : '显示详情'}
            title={detailsExpanded ? '收起详情' : '显示详情'}
            aria-expanded={detailsExpanded}
            onClick={() => setDetailsExpanded((v) => !v)}
          >
            {detailsExpanded ? <PanelRightClose aria-hidden /> : <PanelRightOpen aria-hidden />}
          </Button>
          <div
            className="day-plan-detail-body"
            data-collapsed={!detailsExpanded || undefined}
            aria-hidden={!detailsExpanded || undefined}
            inert={!detailsExpanded || undefined}
          >
            {detailNode}
          </div>
        </aside>
      )}
    </div>

    {!isDesktop && (
      <Dialog open={mobileDrawerOpen && hasDetail} onOpenChange={(open) => { if (!open) setMobileDrawerOpen(false); }}>
        <DialogContent
          className="day-plan-drawer day-details-drawer day-drawer-surface"
          overlayClassName="day-drawer-overlay"
          aria-describedby={undefined}
          showCloseButton={false}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            drawerTrigger.current?.focus({ preventScroll: true });
          }}
        >
          <DialogTitle className="sr-only">复盘详情</DialogTitle>
          {detailNode}
        </DialogContent>
      </Dialog>
    )}

    {commands.forms.map((form, index) => <DayDialog key={form.dialogId} action={form} close={() => commands.closeForm(form.dialogId)}
      refresh={refresh} zone={zone} correctTimer={index === 0 ? commands.correctTimer : undefined} />)}
  </main>;
}

function ReviewOverview({ data }: { data: DayReviewVO }) {
  const { summary, day, formalPlan } = data;
  const hasPlannedActual = formalPlan != null || summary.itemsWithRecords > 0;
  const stats = [
    { label: '计划预计时长', value: summary.plannedMinutes == null ? null : summary.plannedMinutes * 60,
      show: summary.plannedMinutes != null },
    { label: '计划内实际投入', value: hasPlannedActual ? summary.plannedActualSeconds : null,
      show: hasPlannedActual },
    { label: '计划外实际投入', value: summary.unplannedActualSeconds, show: true },
    { label: '总实际投入', value: summary.totalActualSeconds, show: hasPlannedActual },
    { label: '复习投入', value: summary.reviewActualSeconds, show: summary.reviewActualSeconds != null },
  ].filter(stat => stat.show);
  const plannedSeconds = summary.plannedMinutes == null ? null : summary.plannedMinutes * 60;
  const delta = plannedSeconds == null ? null : summary.plannedActualSeconds - plannedSeconds;
  const showDelta = delta != null && ((plannedSeconds ?? 0) > 0 || summary.plannedActualSeconds > 0);
  const difference = !showDelta ? null : delta === 0 ? '计划内投入与预计相同'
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

function ReviewPlanRow({ row, zone, running, selected, pulsed, select }: {
  row: DayReviewItemVO;
  zone: string;
  running?: ExecutionSegmentVO;
  selected: boolean;
  pulsed?: boolean;
  select: (item: ReviewSelection, trigger?: HTMLElement | null) => void;
}) {
  const { item, actualMinusPlannedSeconds } = row;
  const timer = running?.ownerType === 'PLAN_ITEM' && running.ownerId === item.planItemId ? running : undefined;
  const status = item.execution.status;
  const cleanGoalPath = (item.task?.goalPath ?? []).filter((p) => p && p !== item.title && p !== '未分阶段');
  const subtitle = [...cleanGoalPath, item.activityTag.name].join(' · ');
  return <article className={`day-item review-plan-row${pulsed ? ' ms1-linked-pulse' : ''}`} data-kind={item.kind} data-tone={tone(item.activityTag)}
    data-selected={selected} id={`review-PLAN_ITEM-${item.planItemId}`}
    onClick={(e) => {
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, summary')) return;
      const trigger = e.currentTarget.querySelector<HTMLElement>('.day-item-title');
      select({ kind: 'PLAN_ITEM', id: item.planItemId }, trigger);
    }}>
    <div className="review-row-time">{displayRange(item.timeRange, zone)}<small>{duration(item.plannedMinutes * 60)}</small></div>
    <div className="review-row-main">
      <div className="day-item-context">
        {item.review && <span className="day-badge">复习 · 第 {item.review.round} 轮</span>}
        <button className="day-item-title" type="button" aria-pressed={selected}
          onClick={(e) => select({ kind: 'PLAN_ITEM', id: item.planItemId }, e.currentTarget)}>{item.title}</button>
        {item.kind === 'LIFE' && <span className="day-badge day-life-badge">生活计划项</span>}
      </div>
      <small className="review-row-sub">{subtitle}</small>
    </div>
    <div className="review-row-facts">
      <span className="review-status-pill" data-status={status}>{statusLabels[status]}</span>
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
