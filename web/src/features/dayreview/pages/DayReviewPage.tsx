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
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { DateBar } from '../../dayplan/components/DayFrame';
import { displayBusinessTime, displayDuration, displayMonthDay, displayRange, displayTime, formatLocal } from '../../../lib/business-time';
import { getDayPlan, useGetDayPlan } from '../../dayplan/api/dayplan';
import { DayDialog } from '../../dayplan/components/DayDialog';
import { useDayActivityTags, useRefreshDay } from '../../dayplan/hooks/useDay';
import { useDayTaskReturn } from '../../dayplan/hooks/useDayTaskReturn';
import { reviewRoundAnchor } from '../../repetition/components/ReviewRoundDetails';
import { ExecutionDetails, ScheduleActivityDetails, stopTimerAction } from '../../execution/components/ExecutionDetails';
import { useExecutionCommands } from '../../execution/hooks/useExecutionCommands';
import { statusLabels, type ExecutionSegmentVO, type ExecutionStatus } from '../../execution/types/execution';
import { ReviewTimeline, type ReviewSelection } from '../components/ReviewTimeline';
import { useGetDayReview } from '../api/dayreview';
import type { DayReviewItemVO, DayReviewVO } from '../types/dayreview';
import './day-review.css';

const statusPillClass: Record<ExecutionStatus, string> = {
  NOT_STARTED: 'bg-[#f2efe9] text-[#525856]', IN_PROGRESS: 'bg-[#fef5e7] text-[#8a4b08]',
  COMPLETED: 'bg-[#eaf4ee] text-[#1e5b3a]', INCOMPLETE: 'bg-[#fceeeb] text-[#9a3412]',
};
const duration = (s: number) => s === 0 ? '0 分钟' : displayDuration(s).includes('小时') ? displayDuration(s).replace('分钟', '分') : displayDuration(s);
const actualTimeLabel = (seg: ExecutionSegmentVO, date: string, zone: string) => {
  const [sd, st] = formatLocal(seg.startedAt, zone).split('T'), start = sd === date ? st : `${sd} ${st}`;
  if (!seg.endedAt) return `${start}—计时中`;
  const [ed, et] = formatLocal(seg.endedAt, zone).split('T');
  return sd === ed ? `${start}–${et}` : `${sd} ${st}–${ed} ${et}`;
};

export function DayReviewPage({ date }: { date: string }) {
  const review = useGetDayReview(date);
  if (review.data?.day.relation === 'FUTURE') return <Navigate to="/day/$date" params={{ date }} replace />;
  if (!review.data) {
    return (
      <main className="day-page day-review-page page-frame">
        <ConnectionReadStatus time={review.dataUpdatedAt} />
        {review.error ? <Feedback error={review.error} retry={() => void review.refetch()} /> : <p role="status">正在读取复盘…</p>}
      </main>
    );
  }
  return <DayReviewContent key={date} date={date} data={review.data} readAt={review.dataUpdatedAt} error={review.error} recheck={() => void review.refetch()} />;
}

function DayReviewContent({ date, data, error, recheck, readAt }: { date: string; data: DayReviewVO; readAt: number; error: unknown; recheck: () => void }) {
  const { day, unplannedActivities, runningTimer, items, actualSegments, summary, formalPlan } = data;
  const refresh = useRefreshDay(date), { data: tags } = useDayActivityTags(), announceDeletion = useContext(DeletionNoticeContext);
  const heading = useRef<HTMLHeadingElement>(null), drawerTrigger = useRef<HTMLElement | null>(null), pulseTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(pulseTimer.current), []);
  const commands = useExecutionCommands(refresh, async () => (await getDayPlan(date)).data.data);
  const enabledTags = (tags ?? []).filter(t => !t.disabledAt);
  const commandsDisabled = useServiceUnavailable() || commands.pending || error != null;
  const timerDisabled = commandsDisabled || commands.timerReadPending;
  const { returned, remember } = useDayTaskReturn(true, heading);
  const [selection, setSelection] = useState<ReviewSelection | undefined>(() =>
    returned?.selectedId && items.some(r => r.item.planItemId === returned.selectedId) ? { kind: 'PLAN_ITEM', id: returned.selectedId } : undefined);
  const [detailsExpanded, setDetailsExpanded] = useState(true), [mobileDrawerOpen, setMobileDrawerOpen] = useState(false), [pulsedKey, setPulsedKey] = useState<string | null>(null);
  const isDesktop = useMediaQuery('(min-width: 768px)');

  const active = selection ?? (items[0] && { kind: 'PLAN_ITEM' as const, id: items[0].item.planItemId });
  const planItem = active?.kind === 'PLAN_ITEM' ? items.find(r => r.item.planItemId === active.id)?.item : undefined;
  const activity = active?.kind === 'UNPLANNED_ACTIVITY' ? unplannedActivities.find(r => r.unplannedActivityId === active.id) : undefined;
  const zone = day.zoneId, timerDate = runningTimer?.businessDate ?? date;
  const timerOrigin = useGetDayPlan(timerDate, { enabled: timerDate !== date });
  const timerZone = timerDate === date ? zone : timerOrigin.data?.day.zoneId;
  const crossDateSegments = actualSegments.flatMap(s => {
    const origin = s.ownerBusinessDate;
    if (!origin || origin === date) return [];
    const shown = s.ownerType === 'PLAN_ITEM' ? items.some(r => r.item.planItemId === s.ownerId) : unplannedActivities.some(r => r.unplannedActivityId === s.ownerId);
    return shown ? [] : [{ segment: s, origin }];
  });

  const selectRow = (target: ReviewSelection, trigger?: HTMLElement | null) => {
    setSelection(target);
    if (isDesktop) setDetailsExpanded(true);
    else { drawerTrigger.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null); setMobileDrawerOpen(true); }
  };

  const locateFromTimeline = (target: ReviewSelection) => {
    if (target.kind === 'UNPLANNED_ACTIVITY') { selectRow(target); return; }
    setSelection(target);
    const key = `${target.kind}-${target.id}`;
    setPulsedKey(key); window.clearTimeout(pulseTimer.current); pulseTimer.current = window.setTimeout(() => setPulsedKey(null), 380);
    if (isDesktop) setDetailsExpanded(true);
    const row = document.getElementById(`review-${key}`);
    row?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    row?.querySelector<HTMLElement>('.day-item-title')?.focus({ preventScroll: true });
  };

  const hasDetail = Boolean(planItem || activity), closeDrawer = !isDesktop ? () => setMobileDrawerOpen(false) : undefined;
  const detailNode = <>
    {planItem && <ExecutionDetails key={planItem.planItemId} item={planItem} tags={enabledTags} zone={zone} running={runningTimer}
      commandsDisabled={commandsDisabled} openForm={commands.openForm} run={commands.run} refresh={refresh} close={closeDrawer} saved={error == null}
      taskTitle={planItem.task && <Link to="/tasks/$taskId" params={{ taskId: planItem.task.taskId }} hash={planItem.review && reviewRoundAnchor(planItem.review)}
        state={{ fromDayView: { date, view: 'review' } }} id={`review-task-${planItem.planItemId}`} onClick={e => remember(e, planItem.planItemId)} className="day-task-link">{planItem.title}</Link>} />}
    {activity && (activity.scheduleTimeRange
      ? <ScheduleActivityDetails key={activity.unplannedActivityId} draftId={activity.unplannedActivityId} activity={activity} date={date} zone={zone} dayRelation={day.relation}
          schedule={{ name: activity.name, activityTagId: activity.activityTag.activityTagId, range: activity.scheduleTimeRange }}
          close={closeDrawer} running={runningTimer} runningZone={timerZone} commandsDisabled={commandsDisabled} timerDisabled={timerDisabled} openForm={commands.openForm} run={commands.run} />
      : <ExecutionDetails key={activity.unplannedActivityId} activity={activity} tags={enabledTags} zone={zone} close={closeDrawer} running={runningTimer}
          commandsDisabled={commandsDisabled} openForm={commands.openForm} run={commands.run} refresh={refresh} saved={error == null}
          reportActivityDeletion={announceDeletion} restoreActivityListFocus={() => heading.current?.focus()} />)}
  </>;

  const hasPlannedActual = formalPlan != null || summary.itemsWithRecords > 0;
  const stats = [
    summary.plannedMinutes != null && { label: '计划预计时长', value: summary.plannedMinutes * 60 },
    hasPlannedActual && { label: '计划内实际投入', value: summary.plannedActualSeconds },
    { label: '计划外实际投入', value: summary.unplannedActualSeconds },
    hasPlannedActual && { label: '总实际投入', value: summary.totalActualSeconds },
    summary.reviewActualSeconds != null && { label: '复习投入', value: summary.reviewActualSeconds },
  ].filter((s): s is { label: string; value: number } => Boolean(s));
  const plannedSecs = summary.plannedMinutes == null ? null : summary.plannedMinutes * 60;
  const delta = plannedSecs == null ? null : summary.plannedActualSeconds - plannedSecs;
  const diff = delta != null && ((plannedSecs ?? 0) > 0 || summary.plannedActualSeconds > 0)
    ? (delta === 0 ? '计划内投入与预计相同' : `计划内投入比预计${delta > 0 ? '多' : '少'} ${duration(Math.abs(delta))}`) : null;
  const [endDay, endTime] = formatLocal(day.endAt, day.zoneId).split('T');

  return (
    <main className="day-page day-formal-page day-review-page page-frame">
      <DayNotesSection businessDate={date} displayMode="flat-review" renderHeader={addNote => (
        <DateBar day={day} view="review" headingRef={heading} controls={<>{addNote}<Link to="/day/$date" params={{ date }} className="button-secondary !min-h-7 !px-2.5">返回日计划</Link></>} />
      )} />
      <ConnectionReadStatus time={readAt} />
      {error != null && <Feedback error={error} retry={recheck}>当前显示上次读取的数据。</Feedback>}

      <div className="review-priorities grid grid-cols-1 items-stretch gap-3.5">
        <section className="panel grid content-start gap-2.5 px-4 py-3.5">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-[#1f2124]">复盘概况</h2>
            <small className="text-xs text-[#47524f]">{day.relation === 'TODAY'
              ? `业务日至${endDay === day.businessDate ? '' : '次日'} ${displayTime(day.endAt, day.zoneId)} 结束`
              : `业务日已于 ${displayMonthDay(endDay)} ${endTime} 结束`}</small>
          </header>
          <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(125px,100%),1fr))] border-y border-[#eae5dc]">
            {stats.map(s => <div key={s.label} className="grid content-start gap-0.5 px-2 py-2.5">
              <dt className="text-xs text-[#47524f]">{s.label}</dt>
              <dd className="m-0 text-lg font-semibold leading-[1.3] tabular-nums text-[#1f2124]">{duration(s.value)}</dd>
            </div>)}
          </dl>
          {diff && <p className="text-[13px] text-[#47524f]">{diff}</p>}
          {summary.unfinishedSince && <small className="text-xs text-[#47524f]">{summary.unfinishedSegmentCount} 个未结束的执行时段（{displayTime(summary.unfinishedSince, day.zoneId)} 起）尚未计入实际投入。</small>}
        </section>
        {runningTimer && (
          <section className="panel grid content-start gap-2.5 px-4 py-3.5" aria-label="运行中计时">
            <header><h2 className="text-[15px] font-semibold text-[#1f2124]">运行中计时</h2></header>
            <p className="break-anywhere text-sm text-[#1F2124]">「{runningTimer.ownerName}」的计时仍在运行，开始于 {timerZone ? displayBusinessTime(runningTimer.startedAt, timerZone) : runningTimer.startedAt}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="button-secondary !min-h-7 !px-2.5 text-[13px]" disabled={timerDisabled} onClick={() => void commands.correctReminder(runningTimer.segmentId)}>修正结束时刻</button>
              <button type="button" className="button-secondary !min-h-7 !px-2.5 text-[13px]" disabled={timerDisabled} onClick={() => void commands.run(stopTimerAction(runningTimer))}>现在停止</button>
            </div>
          </section>
        )}
        {commands.timerReadError && <p role="status" className="day-alert">{commands.timerReadError}</p>}
      </div>

      <ReviewTimeline data={data} selection={active} select={locateFromTimeline} now={Date.now()} />

      <div className="review-layout-grid" data-has-detail={isDesktop && hasDetail} data-details-collapsed={isDesktop && hasDetail && !detailsExpanded}>
        <div className="day-main">
          <section className="panel day-plan-card">
            <div className="day-panel-title"><h2>计划项</h2></div>
            {items.length > 0 ? <div className="day-item-list">
              {items.map(row => <ReviewPlanRow key={row.item.planItemId} row={row} zone={zone} running={runningTimer}
                pulsed={pulsedKey === `PLAN_ITEM-${row.item.planItemId}`} select={selectRow} selected={planItem === row.item} />)}
            </div> : <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-dashed border-[#d8d3c9] bg-[#f7f4ee] px-4 py-3.5">
              <p className="m-0 text-[13px] leading-normal text-[#47524f]">当日尚未安排正式计划项；如已有实际计时记录，将汇入上方概况与时间轴。</p>
              <Link to="/day/$date" params={{ date }} className="inline-flex min-h-8 items-center justify-center rounded-[8px] bg-[#ece5fa] px-3 text-[13px] font-medium whitespace-nowrap text-[#4e3b65] no-underline hover:bg-[#e1d5f6]">前往日计划安排</Link>
            </div>}
          </section>
          {crossDateSegments.length > 0 && <section className="panel day-plan-card">
            <div className="day-panel-title"><h2>其他日期安排的实际投入</h2></div>
            <ul className="day-item-list">{crossDateSegments.map(({ segment, origin }) => (
              <li key={segment.segmentId} className="flex flex-wrap gap-x-4 gap-y-1 break-anywhere px-3 py-2">
                <Link to="/day/$date" params={{ date: origin }} className="day-link">{segment.ownerName} · {origin}</Link>
                <span>{actualTimeLabel(segment, date, zone)}{segment.voided && ' · 已作废'}</span>
              </li>
            ))}</ul>
          </section>}
        </div>
        {isDesktop && hasDetail && <aside className="day-sidebar day-plan-detail review-detail-sidebar" aria-label="复盘详情">
          <Button type="button" variant="ghost" size="icon-sm" className="day-detail-toggle" aria-label={detailsExpanded ? '收起详情' : '显示详情'}
            title={detailsExpanded ? '收起详情' : '显示详情'} aria-expanded={detailsExpanded} onClick={() => setDetailsExpanded(v => !v)}>
            {detailsExpanded ? <PanelRightClose aria-hidden /> : <PanelRightOpen aria-hidden />}
          </Button>
          <div className="day-plan-detail-body" data-collapsed={!detailsExpanded || undefined} aria-hidden={!detailsExpanded || undefined} inert={!detailsExpanded || undefined}>{detailNode}</div>
        </aside>}
      </div>

      {!isDesktop && <Dialog open={mobileDrawerOpen && hasDetail} onOpenChange={open => { if (!open) setMobileDrawerOpen(false); }}>
        <DialogContent className="day-plan-drawer day-details-drawer day-drawer-surface" overlayClassName="day-drawer-overlay" aria-describedby={undefined} showCloseButton={false}
          onCloseAutoFocus={e => { e.preventDefault(); drawerTrigger.current?.focus({ preventScroll: true }); }}>
          <DialogTitle className="sr-only">复盘详情</DialogTitle>{detailNode}
        </DialogContent>
      </Dialog>}

      {commands.forms.map((f, i) => <DayDialog key={f.dialogId} action={f} close={() => commands.closeForm(f.dialogId)} refresh={refresh} zone={zone} correctTimer={i === 0 ? commands.correctTimer : undefined} />)}
    </main>
  );
}

function ReviewPlanRow({ row, zone, running, selected, pulsed, select }: {
  row: DayReviewItemVO; zone: string; running?: ExecutionSegmentVO; selected: boolean; pulsed?: boolean; select: (item: ReviewSelection, t?: HTMLElement | null) => void;
}) {
  const { item, actualMinusPlannedSeconds: diff } = row;
  const timer = running?.ownerType === 'PLAN_ITEM' && running.ownerId === item.planItemId ? running : undefined;
  const subtitle = [...(item.task?.goalPath ?? []).filter(p => p && p !== item.title && p !== '未分阶段'), item.activityTag.name].join(' · ');
  return (
    <article id={`review-PLAN_ITEM-${item.planItemId}`} data-kind={item.kind} data-selected={selected}
      data-tone={(item.activityTag.colorKey ?? item.activityTag.builtinCode)?.toLowerCase()}
      className={`day-item grid min-h-[54px] cursor-pointer grid-cols-[92px_minmax(0,1fr)_auto] max-md:grid-cols-[78px_minmax(0,1fr)] items-center gap-x-3.5 gap-y-2.5 max-md:gap-x-2.5 max-md:gap-y-1.5 border px-3.5 py-2.5 ${selected ? 'border-[#7d5fb0] bg-[#fdfcff]' : 'border-[#e5e0d8] bg-white'}${pulsed ? ' ms1-linked-pulse' : ''}`}
      onClick={e => { if (!(e.target instanceof Element && e.target.closest('button, a, input, textarea, select, summary'))) select({ kind: 'PLAN_ITEM', id: item.planItemId }, e.currentTarget.querySelector<HTMLElement>('.day-item-title')); }}>
      <div className="flex flex-col gap-0.5 text-[13px] tabular-nums whitespace-nowrap">{displayRange(item.timeRange, zone)}<small className="text-xs text-[#47524f]">{duration(item.plannedMinutes * 60)}</small></div>
      <div className="flex min-w-0 flex-col gap-[3px]">
        <div className="day-item-context">
          {item.review && <span className="day-badge">复习 · 第 {item.review.round} 轮</span>}
          <button className="day-item-title inline-flex min-h-[26px] cursor-pointer items-center text-left font-semibold text-[#1f2124] no-underline"
            type="button" aria-pressed={selected} onClick={e => select({ kind: 'PLAN_ITEM', id: item.planItemId }, e.currentTarget)}>{item.title}</button>
          {item.kind === 'LIFE' && <span className="day-badge day-life-badge">生活计划项</span>}
        </div>
        <small className="break-anywhere text-xs text-[#47524f]">{subtitle}</small>
      </div>
      <div className="grid min-w-0 grid-cols-[76px_118px] items-center gap-x-3 gap-y-1 max-md:col-start-2 max-md:flex max-md:flex-wrap max-md:justify-start">
        <span className={`inline-flex min-w-16 items-center justify-center justify-self-center rounded-full px-2.5 py-[3px] text-xs font-medium whitespace-nowrap ${statusPillClass[item.execution.status]}`}>{statusLabels[item.execution.status]}</span>
        <div className="flex flex-col items-end max-md:items-start text-[13px] tabular-nums text-[#1f2124]">
          {timer ? <><span className="day-timing">计时中</span><small className="text-xs text-[#47524f]">未结束，不计入</small></> : <>
            <span>{item.execution.actualSeconds == null ? '未记录耗时' : duration(item.execution.actualSeconds)}</span>
            {diff != null && <small className="text-xs text-[#47524f]">{diff === 0 ? '与计划一致' : `比计划${diff > 0 ? '多' : '少'} ${duration(Math.abs(diff))}`}</small>}
          </>}
        </div>
        {item.review?.passedAt && <small className="text-xs text-[#1f5c3a]">第 {item.review.round} 轮已达标</small>}
      </div>
    </article>
  );
}
