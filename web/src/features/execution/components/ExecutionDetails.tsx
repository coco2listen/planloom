import { ReviewPassFields, reviewCoveragePayload } from './ReviewPassFields';
import { UnplannedActivityDeletion } from './UnplannedActivityDeletion';
import { confirmReviewPassWrite, undoReviewPass } from '../../repetition/api/review-sequences';
import { ReviewRoundDetails } from '../../repetition/components/ReviewRoundDetails';
import { DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Link, useParams } from '@tanstack/react-router';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Check, ChevronDown, Circle, CircleCheck, Ellipsis, Info, Pause, Pencil, Play, Sparkles, Square, X } from 'lucide-react';
import { DropdownMenu, Popover, Tooltip } from 'radix-ui';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';
import { Field } from '../../../components/ui/field';
import { Textarea } from '../../../components/ui/textarea';
import * as api from '../api/execution';
import { DispositionField } from './DispositionField';
import { useListTasks, useTaskDetail } from '../../task/api/tasks';
import { TaskCompletionDialog, type TaskCompletionAction } from '../../task/components/TaskCompletionDialog';
import { executionDependencyMessage } from '../../task/components/TaskDependencyLock';
import { taskStatuses } from '../../task/types/task';
import type { BusinessDayVO, DayPlanItemVO, ReviewRoundVO, TaskRefVO } from '../../dayplan/types/dayplan';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { quickFeedbackLabels, statusLabels, type ExecutionSegmentVO, type ExecutionStatus, type QuickFeedbackKind,
  type QuickFeedbackVO, type UnplannedActivityVO } from '../types/execution';
import { DayInput, RangeFields, TemporalInput, readRange, TagField, errorMessage,
  type DayFields, type DayForm } from '../../dayplan/components/DayDialog';
import { displayBusinessTime, displayDuration, displayMonthDay, displayRange, displayTime, displayTimelineRange, formatLocal } from '../../../lib/business-time';
import type { TimeRange } from '../../../types/business-time';
import { useGetDayPlan } from '../../dayplan/api/dayplan';
import '../../../components/common/list-filters.css';
import '../../dayplan/components/day.css';
import './ExecutionDetails.css';

type Owner = { item: DayPlanItemVO; activity?: never } | { activity: UnplannedActivityVO; item?: never };
type ScheduleTimerOwner = { item?: never; activity?: UnplannedActivityVO; schedule: { name: string; activityTagId: string; range: TimeRange } };
type ExecutionTarget = { id: string; version: number };

const compactDuration = (s: number) => displayDuration(s).replace(/(小时 \d+)分钟$/, '$1分');
const reviewOption = (seqId: string, round: number) => `${seqId}:${round}`;
const deleteFactForm = (title: string, content: ReactNode, submit: () => Promise<unknown>, afterSave: () => void): DayForm => ({
  title, content, afterSave, submitLabel: '永久删除', danger: true, refreshAfterConflict: true,
  confirmationNote: '永久删除不能撤销', dialogClassName: 'day-permanent-delete', submit,
});

export const stopTimerAction = (segment: ExecutionSegmentVO, pause?: true): DayForm => ({
  title: pause ? '暂停计时' : '停止计时', submitLabel: pause ? '暂停计时' : '现在停止', refreshAfterConflict: true,
  submit: () => api.stopTimer(segment.segmentId, { baseVersion: segment.version, pause }),
});

export function stopTimerForm(segment: ExecutionSegmentVO, zone: string, now = new Date().toISOString()): DayForm {
  const start = displayBusinessTime(segment.startedAt, zone);
  return {
    title: '修正结束时刻', submitLabel: '保存', variant: 'timer-correction', refreshAfterConflict: true, defaultValues: { end: '' },
    invalidRangeMessage: ({ end }) => end && end <= formatLocal(segment.startedAt, zone)
      ? `未保存：结束时刻须晚于开始时刻 ${start}。` : '未保存：结束时刻不可晚于当前时刻。',
    content: <>
      <p className="text-sm font-medium text-[#1F2124]">{segment.ownerName}</p>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[#4B5563]">开始时刻</span>
          <span className="ct1-readonly-time" aria-label={`开始时刻 ${start}`}>{start}</span>
        </div>
        <TemporalInput label="结束" name="end" required businessDate={segment.businessDate} latestDate={formatLocal(now, zone).slice(0, 10)} />
      </div>
    </>,
    submit: data => api.stopTimer(segment.segmentId, { baseVersion: segment.version, endedAt: { local: data.end } }),
  };
}

function LinkedTaskField({ task, tags }: { task?: TaskRefVO; tags: ActivityTagVO[] }) {
  const { register, setValue } = useFormContext<DayFields>();
  const query = useListTasks({ status: 'all', includeArchived: true });
  const tasks = query.data?.items ?? [];
  return <>
    <label>关联任务（选填）
      <select defaultValue={task?.taskId ?? ''} {...register('taskId', {
        onChange: e => {
          setValue('reviewMarked', '');
          setValue('reviewSequenceId', '');
          const tag = tasks.find(r => r.taskId === e.target.value)?.activityTag;
          if (tag && tags.some(r => r.activityTagId === tag.activityTagId)) setValue('activityTagId', tag.activityTagId);
        },
      })}>
        <option value="">{query.isPending ? '正在读取任务…' : '未关联'}</option>
        {task && !tasks.some(r => r.taskId === task.taskId) && <option value={task.taskId}>{task.name}</option>}
        {tasks.map(r => <option key={r.taskId} value={r.taskId}>{r.name} · {taskStatuses[r.status]}</option>)}
      </select>
    </label>
    {query.isError && <p role="alert">{errorMessage(query.error)}<button type="button" className="day-link" onClick={() => void query.refetch()}>重新读取任务</button></p>}
  </>;
}

function ReviewLinkFields({ task, review }: { task?: TaskRefVO; review?: ReviewRoundVO }) {
  const { control, register, formState } = useFormContext<DayFields>();
  const taskId = useWatch({ control, name: 'taskId', defaultValue: task?.taskId ?? '' }) ?? '';
  const marked = useWatch({ control, name: 'reviewMarked', defaultValue: review ? 'yes' : undefined }) === 'yes';
  const taskQuery = useTaskDetail(taskId, marked && Boolean(taskId));
  const selected = taskId === task?.taskId && review ? reviewOption(review.reviewSequenceId, review.round) : undefined;
  const options = (taskQuery.data?.review.sequences ?? []).filter(s => s.status !== 'VOIDED')
    .flatMap(s => s.rounds.filter(r => r.dueDate != null).map(r => ({
      value: reviewOption(s.reviewSequenceId, r.round),
      label: `${s.baseBusinessDate} 开启 · 第 ${r.round} 轮 · ${displayMonthDay(r.dueDate!)} 到期`,
    })));
  if (!taskId) return null;
  return <>
    <div className="day-review-mark-row">
      <label className="day-review-mark"><input type="checkbox" role="switch" value="yes" defaultChecked={Boolean(review)} {...register('reviewMarked')} /> 标记为复习</label>
    </div>
    {marked && <>
      <label>复习序列与轮次
        <select required defaultValue={selected ?? ''} aria-invalid={!!formState.errors.reviewSequenceId} {...register('reviewSequenceId')}>
          <option value="" disabled>{taskQuery.isPending ? '正在读取复习序列…' : '请选择复习序列与轮次'}</option>
          {review && selected && !options.some(o => o.value === selected) && <option value={selected}>第 {review.round} 轮 · {displayMonthDay(review.dueDate)} 到期</option>}
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      {taskQuery.isError && <p role="alert">{errorMessage(taskQuery.error)}<button type="button" className="day-link" onClick={() => void taskQuery.refetch()}>重新读取复习序列</button></p>}
      {taskQuery.isSuccess && !options.length && !selected && <p className="muted">当前没有可关联的复习轮次。</p>}
    </>}
  </>;
}

function scheduleSession(date: string, schedule: ScheduleTimerOwner['schedule'], owner?: ExecutionTarget) {
  let current = owner;
  return async () => {
    if (!current) {
      const a = await api.ensureScheduleActivity(date, { activityTagId: schedule.activityTagId, timeRange: schedule.range });
      current = { id: a.unplannedActivityId, version: a.version };
    }
    return current;
  };
}

type NoteSave = Parameters<typeof InlineNote>[0]['save'];
const noteSaver = (run: (f: DayForm) => void, write: (p: { baseVersion: number; note: string | null }) => Promise<unknown>, refreshAfterConflict = false): NoteSave =>
  (text, baseVersion, afterSave, restoreFocus) => run({
    title: '编辑执行备注', submitLabel: '保存', refreshAfterConflict, afterSave, restoreFocus,
    submit: () => write({ baseVersion, note: text || null }),
  });

type ResultTone = 'none' | 'incomplete' | 'completed';
type RecordedResult = 'COMPLETED' | 'INCOMPLETE' | null;
type ResultQueue = {
  clicks: number;
  tone: ResultTone;
  owner?: ExecutionTarget;
  hasSegments?: boolean;
  stopRunningSegmentId?: string;
};

const resultTone = (status?: ExecutionStatus): ResultTone =>
  status === 'COMPLETED' ? 'completed' : status === 'INCOMPLETE' ? 'incomplete' : 'none';
const nextResultFor = (tone: ResultTone, canClear: boolean): RecordedResult =>
  tone === 'incomplete' ? 'COMPLETED' : tone === 'completed' && canClear ? null : 'INCOMPLETE';

type TimerProps = (Owner & { schedule?: never } | ScheduleTimerOwner) & {
  date: string; dayRelation: BusinessDayVO['relation']; zone: string; running?: ExecutionSegmentVO;
  runningZone?: string; showProgress?: boolean; commandsDisabled: boolean; placement?: 'leading' | 'trailing'; elapsedSeconds?: number;
  commandsUnavailable?: boolean;
  openForm: (form: DayForm) => void; run: (form: DayForm) => void | Promise<boolean>;
};

export function TimerButtons({ item, activity, schedule, date, dayRelation, zone, running, runningZone, showProgress, commandsDisabled, commandsUnavailable = false, placement, elapsedSeconds = 0, openForm, run }: TimerProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [feedback, setFeedback] = useState<{ label: string; tone: ResultTone; key: number }>();
  const feedbackTimeout = useRef<number>(undefined);
  const feedbackSequence = useRef(0);
  const [cycling, setCycling] = useState(false);
  const queueRef = useRef<ResultQueue>(undefined);
  const unavailable = useRef(commandsUnavailable);
  useLayoutEffect(() => { unavailable.current = commandsUnavailable; }, [commandsUnavailable]);
  useEffect(() => () => {
    window.clearTimeout(feedbackTimeout.current);
    queueRef.current = undefined;
  }, []);
  const version = item?.execution.version ?? activity?.version;
  const ownerId = item?.planItemId ?? activity?.unplannedActivityId;
  const ownerType = item ? 'PLAN_ITEM' : 'UNPLANNED_ACTIVITY';
  const ownerRunning = running?.ownerType === ownerType && running.ownerId === ownerId;
  const actions = item?.allowedActions ?? activity?.allowedActions ?? (schedule ? ['START_TIMER'] : []);
  const blocked = item?.blockedActions ?? activity?.blockedActions ?? [];
  const resume = item?.execution.status === 'COMPLETED' || item?.execution.status === 'INCOMPLETE';
  const paused = item?.execution.timerPaused ?? activity?.timerPaused;
  const startBlock = blocked.find(e => e.action === 'START_TIMER');
  const resumeRequired = startBlock?.reason === 'EXECUTION_NOT_RESUMED';
  const plannedRange = item?.timeRange ?? schedule?.range;
  const stopping = actions.includes('STOP_TIMER') && ownerRunning;
  const outsideToday = !!activity && !schedule && dayRelation !== 'TODAY';
  const startBlockMessage = outsideToday ? '仅当天可计时'
    : startBlock?.reason === 'EXECUTION_DEPENDENCY_UNMET' ? executionDependencyMessage(activity?.dependencyLock, activity?.executionDependencies)
    : startBlock?.reason === 'TASK_DELETED' ? '关联任务已删除' : resumeRequired ? '确认恢复后开始计时' : startBlock?.reason;

  function start() {
    if (!schedule && (version == null || !ownerId)) return;
    const owner = ownerId && version != null ? { id: ownerId, version } : undefined;
    const resolveTarget = schedule ? scheduleSession(date, schedule, owner) : async () => owner;
    const prevStart = running && (runningZone ? displayBusinessTime(running.startedAt, runningZone) : running.startedAt);
    const form: DayForm = {
      title: running ? '暂停并开始' : resume ? '恢复执行并开始计时' : '开始计时',
      submitLabel: running ? '暂停并开始' : resume ? '恢复执行' : '开始计时',
      refreshAfterConflict: true,
      content: running ? <p>{`暂停「${running.ownerName}」从 ${prevStart} 开始的计时，并开始「${item?.title ?? schedule?.name ?? activity?.name}」`}
        {plannedRange && `（计划 ${displayRange(plannedRange, zone)}）`}的计时。{resume && '同时将此计划项恢复为进行中。'}</p>
        : resume ? <p>将「{item?.title}」恢复为进行中，并开始计时。</p> : undefined,
      submit: async () => {
        const target = await resolveTarget();
        if (!target) return;
        const body = { baseVersion: target.version, ...(running ? { stopRunningSegmentId: running.segmentId } : {}), ...(item && resume ? { resumeExecution: true } : {}) };
        return api.startTimer(ownerType, target.id, body);
      },
    };
    if (running || resume) openForm(form); else run(form);
  }

  const review = item?.review ?? activity?.review;
  const requiresReview = item?.kind === 'REVIEW' || !!review;
  const confirmedReview = actions.includes('UNDO_REVIEW_PASS')
    || blocked.some(e => e.action === 'UNDO_REVIEW_PASS' && e.reason === 'LATER_ROUND_PASSED');
  const result = item?.execution.status ?? activity?.executionResult;
  const cycleState = resultTone(result);
  const nextResult = nextResultFor(cycleState, Boolean(item));
  const resultLabels = { none: '未记录', incomplete: '本次未完成', completed: '本次已完成' };
  const nextResultLabel = nextResult === 'INCOMPLETE' ? '记为未完成' : nextResult === 'COMPLETED' ? '记为已完成' : '清除结果';
  const resultRestriction = confirmedReview ? '请先撤销复习达标'
    : nextResult === 'COMPLETED' && requiresReview && (!review || !actions.includes('CONFIRM_REVIEW_PASS'))
      ? '本轮复习当前无法确认达标' : undefined;
  const canRecordResult = item ? item.allowedActions.includes('CHANGE_STATUS') : activity ? !activity.voided : Boolean(schedule);
  const stopRunningSegmentId = ownerRunning ? running.segmentId : undefined;
  const title = item?.title ?? schedule?.name ?? activity?.name;

  function recordResult(next: RecordedResult, restoreFocus?: () => void, queue?: ResultQueue) {
    const owner = ownerId && version != null ? { id: ownerId, version } : undefined;
    const resolveTarget = schedule ? scheduleSession(date, schedule, owner) : async () => owner;
    const reviewCarrier = owner && (item ? { planItemId: owner.id } : { unplannedActivityId: owner.id });
    const reviewTaskId = (item?.task ?? activity?.task)?.taskId;
    const hasSegments = queue?.hasSegments ?? item?.execution.segments.some(segment => !segment.voided);
    const tone = next === 'COMPLETED' ? 'completed' : next === 'INCOMPLETE' ? 'incomplete' : 'none';
    const label = next === null ? '已清除记录' : resultLabels[tone];
    const afterSave = () => {
      window.clearTimeout(feedbackTimeout.current);
      feedbackSequence.current += 1;
      setFeedback({ tone, label, key: feedbackSequence.current });
      feedbackTimeout.current = window.setTimeout(() => setFeedback(undefined), 1420);
    };
    if (next === 'COMPLETED' && requiresReview) {
      if (!review || !reviewCarrier || !actions.includes('CONFIRM_REVIEW_PASS')) return;
      openForm({
        title: '确认复习达标', submitLabel: '确认达标', refreshAfterConflict: true, afterSave, restoreFocus,
        content: <ReviewPassFields review={review} taskId={reviewTaskId} carrier={reviewCarrier} stopRunningSegmentId={stopRunningSegmentId} />,
        submit: input => confirmReviewPassWrite(review.reviewSequenceId, review.round).write({
          carrier: reviewCarrier, execution: { stopRunningSegmentId }, additionalCoverage: reviewCoveragePayload(input.reviewCoverage),
        }),
      });
      return;
    }
    if (next === null && (!item || confirmedReview)) return;
    return run({
      title: next === null ? '清除结果' : label, submitLabel: '重试', refreshAfterConflict: true, afterSave, restoreFocus,
      submit: async () => {
        const target = queue?.owner ?? await resolveTarget();
        if (!target) throw new Error('无法读取当前活动。');
        const execution = { baseVersion: target.version, stopRunningSegmentId: queue ? queue.stopRunningSegmentId : stopRunningSegmentId };
        if (item) {
          const status = next ?? (hasSegments ? 'IN_PROGRESS' : 'NOT_STARTED');
          const { data: { data: saved } } = await api.updatePlanItemExecutionStatus(target.id, { ...execution, status });
          if (queue) {
            queue.owner = { id: saved.planItemId, version: saved.execution.version };
            queue.tone = resultTone(saved.execution.status);
            queue.hasSegments = saved.execution.segments.some(segment => !segment.voided);
            queue.stopRunningSegmentId = undefined;
          }
          return;
        }
        const { data: { data: saved } } = await api.recordActivityResult(target.id, { ...execution, result: next });
        if (queue) {
          queue.owner = { id: saved.unplannedActivityId, version: saved.version };
          queue.tone = resultTone(saved.executionResult);
          queue.stopRunningSegmentId = undefined;
        }
      },
    });
  }

  async function cycleResult() {
    if (unavailable.current || !canRecordResult) return;
    if (queueRef.current) {
      queueRef.current.clicks++;
      return;
    }
    if (commandsDisabled || resultRestriction) return;
    if (requiresReview || confirmedReview) {
      return recordResult(nextResult);
    }

    const queue: ResultQueue = { clicks: 1, tone: cycleState, stopRunningSegmentId };
    queueRef.current = queue;
    setCycling(true);
    try {
      while (queueRef.current === queue && queue.clicks > 0 && !unavailable.current) {
        queue.clicks--;
        const saved = await recordResult(nextResultFor(queue.tone, Boolean(item)), undefined, queue);
        if (saved !== true) break;
      }
    } finally {
      if (queueRef.current === queue) {
        queueRef.current = undefined;
        setCycling(false);
      }
    }
  }
  const cycleDisabled = commandsUnavailable || (commandsDisabled && !cycling);

  const actionLabel = stopping ? '暂停计时' : resume ? '恢复执行' : paused ? '继续计时' : '开始计时';
  const startDisabled = outsideToday || (Boolean(startBlock) && !resumeRequired);
  const restriction = !stopping && startDisabled ? startBlockMessage : undefined;
  const canToggleTimer = stopping || actions.includes('START_TIMER') || Boolean(startBlock);
  const canEnd = stopping || (paused && canRecordResult);
  const timerAction = () => stopping && running ? run(stopTimerAction(running, true)) : start();
  const rememberTimerFocus = () => {
    const toggle = btnRef.current;
    const fallback = toggle?.closest('article')?.querySelector<HTMLElement>('.day-item-title');
    return () => {
      const target = toggle?.isConnected ? toggle : fallback;
      target?.focus({ preventScroll: true });
    };
  };
  const endingLabel = schedule ? `结束本次（${schedule.name}，${displayTimelineRange(schedule.range, zone)}）` : '结束本次';
  const timerLabel = schedule ? `${actionLabel}（${schedule.name}，${displayTimelineRange(schedule.range, zone)}）` : actionLabel;
  const endButton = () => {
    const end = <button type="button" className="day-timer-end" aria-label={endingLabel} title="结束本次" disabled={commandsDisabled}
      onClick={stopping && running ? () => run({ ...stopTimerAction(running), restoreFocus: rememberTimerFocus() }) : undefined}><Square aria-hidden size={11} fill="currentColor" /></button>;

    if (!paused || stopping) return end;
    const completeDisabled = requiresReview && (!review || !actions.includes('CONFIRM_REVIEW_PASS'));
    return <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{end}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel list-menu z-[60]" align="end" sideOffset={5}>
          <DropdownMenu.Item className="list-menu-item" onSelect={() => recordResult('INCOMPLETE', rememberTimerFocus())}>结束并记为未完成</DropdownMenu.Item>
          <DropdownMenu.Item className="list-menu-item" disabled={completeDisabled} onSelect={() => recordResult('COMPLETED', rememberTimerFocus())}>结束并记为已完成</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>;
  };

  if (placement === 'leading') {
    const ResultIcon = cycleState === 'completed' ? Check : cycleState === 'incomplete' ? X : Circle;
    return <div className="day-result-cell">
      <button type="button" className="day-result-cycle" data-state={cycleState}
        disabled={!canRecordResult || Boolean(resultRestriction)} aria-disabled={cycleDisabled || undefined}
        aria-label={`切换执行结果（${title}，当前：${resultLabels[cycleState]}）`}
        title={resultRestriction ?? nextResultLabel} onClick={() => void cycleResult()}>
        <span className="day-result-glyph" data-animate={feedback != null || undefined} key={cycleState}>
          <ResultIcon aria-hidden size={cycleState === 'none' ? 11 : 16} />
        </span>
      </button>
      <span className="day-result-announcement" role="status">
        {feedback && <span key={feedback.key} className="day-result-bubble" data-tone={feedback.tone}>{feedback.label}</span>}
      </span>
    </div>;
  }

  const TimerIcon = stopping ? Pause : Play;
  if (placement === 'trailing') {
    if (!canToggleTimer && !canEnd) return null;
    const state = stopping ? 'running' : paused ? 'paused' : 'idle';
    return <div className="day-timer-pill day-timer-control" data-status={state}>
      <button ref={btnRef} type="button" className="day-timer-toggle" aria-label={timerLabel} title={restriction ?? actionLabel}
        disabled={!canToggleTimer || startDisabled} aria-disabled={commandsDisabled || undefined}
        onClick={() => { if (!commandsDisabled) timerAction(); }}>
        <TimerIcon aria-hidden size={14} fill="currentColor" />
      </button>
      {canEnd && <>
        <TimerDigits seconds={elapsedSeconds} />
        <span className="day-timer-separator" aria-hidden="true" />
        {endButton()}
      </>}
    </div>;
  }

  if (!canToggleTimer) return null;
  const plannedSeconds = schedule ? (Date.parse(schedule.range.endAt) - Date.parse(schedule.range.startAt)) / 1000 : (item?.plannedMinutes ?? 0) * 60;
  const stopButton = stopping && running && <div className="day-timer-control">
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <Button type="button" variant="outline" className="day-timer-button" disabled={commandsDisabled} aria-label="现在停止"
          onClick={() => run({ ...stopTimerAction(running), restoreFocus: () => btnRef.current?.focus({ preventScroll: true }) })}>
          <Square aria-hidden size={15} />
        </Button>
      </Tooltip.Trigger>
      <Tooltip.Portal><Tooltip.Content sideOffset={6} className="panel z-30 px-2 py-1 text-xs">现在停止</Tooltip.Content></Tooltip.Portal>
    </Tooltip.Root>
  </div>;

  return (
    <div className="flex">
      <Tooltip.Provider delayDuration={150} disableHoverableContent>
        <div className="day-timer-control" title={restriction}>
          {showProgress && stopping && plannedSeconds > 0 && (
            <svg className="day-timer-ring" viewBox="0 0 44 44" role="progressbar" aria-label="执行时间进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
              <circle className="day-timer-ring-track" cx={22} cy={22} r={20} />
              <circle className="day-timer-ring-value" cx={22} cy={22} r={20} pathLength={100} strokeDasharray={100} strokeDashoffset={100} transform="rotate(-90 22 22)" />
            </svg>
          )}
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <Button ref={btnRef} type="button" variant="outline" className="day-timer-button" data-running={stopping}
                disabled={commandsDisabled || startDisabled} aria-label={timerLabel} aria-description={restriction} onClick={timerAction}>
                <TimerIcon aria-hidden size={15} />
              </Button>
            </Tooltip.Trigger>
            <Tooltip.Portal><Tooltip.Content sideOffset={6} className="panel z-30 px-2 py-1 text-xs">{restriction ?? actionLabel}</Tooltip.Content></Tooltip.Portal>
          </Tooltip.Root>
        </div>
        {stopButton}
      </Tooltip.Provider>
    </div>
  );
}

function TimerDigits({ seconds }: { seconds: number }) {
  const digits = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return <span className="day-timer-digits" aria-label={`已计时 ${digits}`}>
    {Array.from(digits, (digit, i) => <span aria-hidden="true" className="day-timer-digit" key={`${digits.length - i}-${digit}`}>{digit}</span>)}
  </span>;
}

type ScheduleDetailsProps = Omit<TimerProps, 'item' | 'activity' | 'schedule' | 'elapsedSeconds'> & ScheduleTimerOwner & {
  draftId: string; headingRef?: Ref<HTMLHeadingElement>; timerDisabled: boolean; elapsedSeconds?: number | null;
  dayPlan?: boolean; close?: () => void;
};

export function ScheduleActivityDetails({ schedule, activity, date, draftId, headingRef, timerDisabled, elapsedSeconds, dayPlan, close,
  zone, running, runningZone, dayRelation, showProgress = true, commandsDisabled, openForm, run }: ScheduleDetailsProps) {
  const draftKey = JSON.stringify(['SCHEDULE_ACTIVITY', date, draftId]);
  const noteId = useId();
  const editable = (!activity || activity.allowedActions.includes('EDIT')) && !activity?.note?.voided;
  const activeRunning = running?.ownerType === 'UNPLANNED_ACTIVITY' && running.ownerId === activity?.unplannedActivityId ? running : undefined;
  const plannedSeconds = (Date.parse(schedule.range.endAt) - Date.parse(schedule.range.startAt)) / 1000;
  const saveNote: NoteSave = (...args) => {
    const resolve = scheduleSession(date, schedule, activity && { id: activity.unplannedActivityId, version: activity.version });
    noteSaver(run, async p => api.updateUnplannedActivity((await resolve()).id, p), true)(...args);
  };
  if (!dayPlan) return (
    <section className="panel day-selected-item day-compact-detail flex min-h-0 flex-col gap-[3px] rounded-[14px] p-[3px] text-[var(--color-page-day-text)]" data-day-plan="true">
      <header className="flex flex-none items-start justify-between gap-2 px-3 py-1.5">
        <h2 ref={headingRef} tabIndex={-1} className="break-anywhere text-lg font-semibold leading-[1.35]">{schedule.name}</h2>
        {close && <Button variant="ghost" size="icon-sm" className="size-8 max-lg:min-h-10 max-lg:min-w-10 rounded-[10px] hover:bg-[#eef0ed]" type="button" aria-label="关闭详情" title="关闭详情" onClick={close}><X size={16} aria-hidden /></Button>}
      </header>
      <div className="day-compact-body grid min-h-0 min-w-0 content-start gap-4 overflow-y-auto overscroll-contain px-3 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium tabular-nums">{displayTimelineRange(schedule.range, zone)}</span>
          <TimerButtons activity={activity} schedule={schedule} date={date} zone={zone} running={running}
            runningZone={runningZone} showProgress={showProgress} dayRelation={dayRelation} commandsDisabled={timerDisabled} openForm={openForm} run={run} />
        </div>
        {activeRunning && <div className="day-row">
          <span>计时中{runningZone && ' · ' + displayBusinessTime(activeRunning.startedAt, runningZone) + ' 开始'}</span>
          <button type="button" className="day-link" disabled={timerDisabled || !runningZone}
            onClick={() => runningZone && openForm(stopTimerForm(activeRunning, runningZone))}>修正结束时刻</button>
        </div>}
        <div role="region" aria-label="备注" className="day-compact-note day-note grid min-w-0 gap-1">
          <div className="flex min-h-[30px] items-center text-[13px] font-medium">{editable ? <label htmlFor={noteId}>备注</label> : <span>备注</span>}</div>
          <div><InlineNote key={draftKey} draftKey={draftKey} note={activity?.note} version={activity?.version ?? 0}
            fieldId={noteId} editable={editable} disabled={commandsDisabled} save={saveNote} /></div>
        </div>
        {activity && <RecordedExecution segments={activity.segments} actualSeconds={activity.actualSeconds} zone={zone} review />}
      </div>
    </section>
  );
  return (
    <section className="day-selected-item day-compact-detail day-inspector-detail" data-day-plan="true">
      <div className="day-inspector-detail-heading">
        <div>
          <h2 ref={headingRef} tabIndex={-1}>{schedule.name}</h2>
        </div>
        <InspectorStatus running={!!activeRunning} paused={activity?.timerPaused} status={activity?.executionResult} />
      </div>
      <InspectorMetrics elapsedSeconds={elapsedSeconds ?? activity?.actualSeconds ?? 0} plannedSeconds={plannedSeconds} />
      {activeRunning && (
        <button type="button" className="day-link" disabled={timerDisabled || !runningZone}
          onClick={() => runningZone && openForm(stopTimerForm(activeRunning, runningZone))}>修正结束时刻</button>
      )}
      <section aria-label="执行备注" className="day-inspector-section">
        <h3>执行备注</h3>
        <InlineNote key={draftKey} draftKey={draftKey} note={activity?.note} version={activity?.version ?? 0}
          collapsed editable={editable} disabled={commandsDisabled} save={saveNote} />
      </section>
      <RecordedExecution segments={activity?.segments ?? []} zone={zone} />
    </section>
  );
}

function exactDuration(seconds: number) {
  return displayDuration(seconds) + (seconds >= 60 && seconds % 60 ? ` ${seconds % 60} 秒` : '');
}

function InspectorStatus({ status, running, paused }: { status?: ExecutionStatus; running: boolean; paused?: boolean }) {
  const tone = running ? 'running' : status?.toLowerCase();
  const label = running ? '计时中' : status === 'COMPLETED' ? '本次已完成' : status === 'INCOMPLETE' ? '本次未完成'
    : paused ? '已暂停' : status === 'IN_PROGRESS' ? '进行中' : '待执行';
  return <span className="day-inspector-status" data-tone={tone}>{label}</span>;
}

function InspectorMetrics({ elapsedSeconds, plannedSeconds }: { elapsedSeconds: number; plannedSeconds: number }) {
  return (
    <dl className="day-inspector-metrics">
      <div><dt>累计投入</dt><dd>{elapsedSeconds ? exactDuration(elapsedSeconds) : '0 分钟'}</dd></div>
      <div><dt>计划时长</dt><dd>{displayDuration(plannedSeconds)}</dd></div>
    </dl>
  );
}

function SegmentZone({ segment, zone, children }: { segment: ExecutionSegmentVO; zone: string; children: (z: string, dateLabel?: string) => ReactNode }) {
  const diff = Boolean(segment.ownerBusinessDate && segment.ownerBusinessDate !== segment.businessDate);
  const day = useGetDayPlan(segment.businessDate, { enabled: diff });
  return diff && !day.data ? <span>{segment.businessDate}</span> : children(diff ? day.data!.day.zoneId : zone, diff ? segment.businessDate : undefined);
}

const secondFormatters = new Map<string, Intl.DateTimeFormat>();

function displayExecutionTime(instant: string, zone: string) {
  let formatter = secondFormatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('zh-CN', {
      timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    secondFormatters.set(zone, formatter);
  }
  return formatter.format(new Date(instant));
}

function RecordedExecution({ segments, actualSeconds, zone, review = false }: {
  segments: ExecutionSegmentVO[]; actualSeconds?: number | null; zone: string; review?: boolean;
}) {
  const recorded = segments.filter(s => s.endedAt && !s.voided);
  if (review) {
    if (!recorded.length) return null;
    const actualDuration = actualSeconds == null ? '' : exactDuration(actualSeconds);
    return (
      <section className="grid gap-1 text-[13px] tabular-nums" aria-label="实际耗时">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3>实际耗时</h3><strong>{actualDuration}</strong></div>
        <ul className="grid gap-1 text-[var(--color-page-day-secondary)]" aria-label="执行时段">
          {recorded.map(s => <li key={s.segmentId}>
            <SegmentZone segment={s} zone={zone}>{(z, d) => <>{d && d + ' · '}{displayTimelineRange({ startAt: s.startedAt, endAt: s.endedAt! }, z)}</>}</SegmentZone>
          </li>)}
        </ul>
      </section>
    );
  }
  return (
    <section className="day-inspector-section" aria-label="执行明细">
      <h3>执行明细</h3>
      {recorded.length ? (
        <ul className="day-inspector-log">
          {recorded.map(segment => (
            <li key={segment.segmentId}>
              <SegmentZone segment={segment} zone={zone}>{(z, d) => {
                const end = segment.endedAt!;
                const overnight = formatLocal(segment.startedAt, z).slice(0, 10) !== formatLocal(end, z).slice(0, 10);
                return <>
                  <span>{d && d + ' · '}{displayExecutionTime(segment.startedAt, z)}–{overnight && '次日 '}{displayExecutionTime(end, z)}</span>
                  <strong>{exactDuration(Math.floor((Date.parse(end) - Date.parse(segment.startedAt)) / 1000))}</strong>
                </>;
              }}</SegmentZone>
            </li>
          ))}
        </ul>
      ) : <p className="day-inspector-subtle">暂无计时分段</p>}
    </section>
  );
}

type DetailsProps = Owner & {
  refresh: () => Promise<unknown>; zone: string; tags: ActivityTagVO[]; running?: ExecutionSegmentVO;
  commandsDisabled: boolean;
  openForm: (form: DayForm) => void; run: TimerProps['run'];
  future?: boolean; saved?: boolean; dayPlan?: boolean; taskTitle?: ReactNode; headingRef?: Ref<HTMLHeadingElement>;
  runningZone?: string; elapsedSeconds?: number | null; dayRelation?: BusinessDayVO['relation']; showActivityTimer?: boolean;
  close?: () => void; openTask?: () => void; reportActivityDeletion?: (title: string) => void;
  restoreActivityListFocus?: () => void; planActions?: { editTime: () => void; remove: () => void; disabled: boolean };
};

export function ExecutionDetails({ item, activity, zone, tags, running, commandsDisabled, openForm, run, refresh,
  future, saved, dayPlan, taskTitle, headingRef, close, openTask, planActions, reportActivityDeletion, restoreActivityListFocus, runningZone, elapsedSeconds, dayRelation = 'TODAY', showActivityTimer }: DetailsProps) {
  const { date: routeDate = '' } = useParams({ strict: false });
  const date = activity?.businessDate ?? routeDate;
  const execution = item?.execution ?? activity!;
  const version = execution.version;
  const actions: readonly (DayPlanItemVO['allowedActions'][number] | UnplannedActivityVO['allowedActions'][number])[] = item?.allowedActions ?? activity?.allowedActions ?? [];
  const note = execution.note;
  const isVoid = !!activity?.voided;
  const id = item?.planItemId ?? activity!.unplannedActivityId;
  const ownerName = item?.title ?? activity!.name;
  const ownerType = item ? 'PLAN_ITEM' : 'UNPLANNED_ACTIVITY';
  const activeRunning = running?.ownerId === id && running.ownerType === ownerType ? running : undefined;
  const noteFact = api.noteFact(ownerType, id, version);
  const status = item?.execution.status;
  const restrictionId = useId();
  const execPanelId = useId();
  const reasonTitleId = useId();
  const [showExecution, setShowExecution] = useState(false);
  const execPanel = useRef<HTMLDivElement>(null);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const selectedMenu = useRef(false);
  const selectMenu = (fn: () => void) => { selectedMenu.current = true; moreBtn.current?.focus({ preventScroll: true }); fn(); };

  const blocked = item?.blockedActions ?? activity?.blockedActions ?? [];
  const markInProgressBlock = item?.blockedActions.find(b => b.action === 'MARK_IN_PROGRESS');
  const timerStartBlock = blocked.find(b => b.action === 'START_TIMER');
  const dependencyMessage = executionDependencyMessage(item?.dependencyLock ?? activity?.dependencyLock,
    item?.executionDependencies ?? activity?.executionDependencies);
  const execRestriction = markInProgressBlock?.reason === 'TASK_DELETED' || timerStartBlock?.reason === 'TASK_DELETED'
    ? '关联任务已删除' : undefined;
  const dependencyNote = dependencyMessage
    && <p className="day-panel-note">{item ? '依赖已回锁，' : ''}{dependencyMessage}</p>;
  const [completion, setCompletion] = useState<TaskCompletionAction>();
  const [noteDirty, setNoteDirty] = useState(false);
  const noteDraftKey = JSON.stringify([ownerType, id]);
  const { toast, showToast, dismissToast } = useDesignToast();
  const canEditNote = actions.includes('EDIT_NOTE') || (!item && actions.includes('EDIT'));
  const canDelete = actions.includes('DELETE');
  const deleteBlock = item?.blockedActions.find(b => b.action === 'DELETE');
  const passBlockedDel = deleteBlock?.reason === 'HAS_EXECUTION_FACTS'
    && (!deleteBlock.facts?.length || actions.includes('UNDO_REVIEW_PASS') || item?.blockedActions.some(b => b.action === 'UNDO_REVIEW_PASS'));
  const deleteReason = passBlockedDel ? '请先撤销达标，再删除计划项'
    : deleteBlock?.reason === 'HAS_EXECUTION_FACTS'
      ? deleteBlock.facts?.length === 1 && deleteBlock.facts.includes('NOTE') ? '已有执行事实（备注），不能删除' : '已有执行事实，不能删除'
    : deleteBlock?.reason === 'PLAN_LAYER_FROZEN' ? '业务日期已结束，计划层已冻结' : deleteBlock?.reason;
  const task = item?.task ?? activity?.task;
  const goalPath = (task?.goalPath ?? []).filter(p => p && p !== ownerName && p !== '未分阶段').join(' · ') || undefined;
  const activityTag = item?.activityTag ?? activity!.activityTag;
  const editNote = noteSaver(run, p => item ? api.updatePlanItemExecution(id, p) : api.updateUnplannedActivity(id, p));
  const review = item?.review ?? activity?.review;
  const canConfirmReview = actions.includes('CONFIRM_REVIEW_PASS');
  const canUndoReview = actions.includes('UNDO_REVIEW_PASS');
  const laterRoundPassed = blocked.some(b => b.action === 'UNDO_REVIEW_PASS' && b.reason === 'LATER_ROUND_PASSED');
  const activityPassBlocksVoid = activity?.blockedActions.some(b => b.action === 'VOID' && b.reason === 'CARRIES_REVIEW_PASS');

  function reviewPassForm(undo = false) {
    if (!review) return;
    const carrier = item ? { planItemId: item.planItemId } : { unplannedActivityId: id };
    openForm({
      title: undo ? '撤销复习达标' : '确认复习达标', submitLabel: undo ? '确认撤销' : '确认达标', danger: undo, refreshAfterConflict: true,
      content: undo ? <p>撤销本次确认覆盖的各轮达标。原执行记录仍可回看。</p> : <ReviewPassFields review={review} taskId={task?.taskId} carrier={carrier} />,
      submit: input => undo ? undoReviewPass(review.reviewSequenceId, review.round)
        : confirmReviewPassWrite(review.reviewSequenceId, review.round).write({ carrier, additionalCoverage: reviewCoveragePayload(input.reviewCoverage) }),
    });
  }

  function editActivity() {
    if (!activity) return;
    const baseline = {
      name: activity.name, activityTagId: activity.activityTag.activityTagId, taskId: activity.task?.taskId ?? '',
      reviewMarked: activity.review ? 'yes' : '',
      reviewSequenceId: activity.review ? reviewOption(activity.review.reviewSequenceId, activity.review.round) : '',
    };
    const editTags = tags.filter(t => t.builtinCode !== 'SLEEP');
    openForm({
      title: '编辑计划外活动', submitLabel: '保存', defaultValues: { ...baseline },
      content: <>
        <DayInput label="活动名称" name="name" required maxLength={200} />
        <TagField tags={editTags} value={activity.activityTag.activityTagId} />
        <LinkedTaskField tags={editTags} task={activity.task} />
        <ReviewLinkFields task={activity.task} review={activity.review} />
      </>,
      submit: async data => {
        let rev: { reviewSequenceId: string; round: number } | undefined;
        if (data.reviewMarked === 'yes') {
          if (!data.reviewSequenceId) throw new Error('请选择复习序列与轮次。');
          const [reviewSequenceId, round] = data.reviewSequenceId.split(':');
          rev = { reviewSequenceId, round: Number(round) };
        }
        const revChanged = (rev ? reviewOption(rev.reviewSequenceId, rev.round) : '') !== baseline.reviewSequenceId;
        const name = data.name?.trim();
        const nameChanged = name !== baseline.name;
        const tagChanged = data.activityTagId !== baseline.activityTagId;
        const taskChanged = (data.taskId || '') !== baseline.taskId;
        if (!nameChanged && !tagChanged && !taskChanged && !revChanged) return;
        return api.updateUnplannedActivity(id, {
          baseVersion: version, ...(nameChanged ? { name } : {}), ...(tagChanged ? { activityTagId: data.activityTagId } : {}),
          ...(taskChanged ? { taskId: data.taskId || null } : {}), ...(revChanged ? { review: rev ?? null } : {}),
        });
      },
    });
  }

  function segmentEdit(segment?: ExecutionSegmentVO, segmentZone = zone) {
    const original = segment?.endedAt ? { startAt: segment.startedAt, endAt: segment.endedAt } : undefined;
    const baseVersion = segment?.version ?? version;
    openForm({
      title: segment ? '修改执行时段' : '补录时段', submitLabel: '保存',
      defaultValues: { start: segment ? formatLocal(segment.startedAt, segmentZone) : '', end: segment?.endedAt ? formatLocal(segment.endedAt, segmentZone) : '' },
      content: <RangeFields businessDate={segment?.businessDate ?? date} />,
      submit: async data => {
        if (segment && original && data.start === formatLocal(original.startAt, segmentZone) && data.end === formatLocal(original.endAt, segmentZone)) return;
        const timeRange = readRange(data, original, segmentZone);
        return segment ? api.updateExecutionSegment(segment.segmentId, { baseVersion, timeRange })
          : api.createSegment(ownerType, id, item ? { baseVersion, timeRange } : { timeRange });
      },
    });
  }

  function deleteSegment(segment: ExecutionSegmentVO, segmentZone: string) {
    if (!segment.endedAt) return;
    const range = displayRange({ startAt: segment.startedAt, endAt: segment.endedAt }, segmentZone);
    const duration = displayDuration((Date.parse(segment.endedAt) - Date.parse(segment.startedAt)) / 1000);
    openForm(deleteFactForm('永久删除执行时段？', <>
      <div className="day-delete-fact"><span>执行时段</span><p>{ownerName} · {displayMonthDay(segment.businessDate)} {range}（{duration}{segment.voided ? '，已作废' : ''}）</p></div>
      <p className="muted">删除该时段及其修改记录与目标归属，只保留不含被删内容的操作记录。{segment.voided ? '该时段已作废，实际耗时不变。' : '实际耗时与统计将重新计算。'}</p>
    </>, api.segmentFact(segment.segmentId, segment.version).remove, () => showToast({ kind: 'success', message: '已永久删除执行时段 ' + range })));
  }

  function changeStatus(next: ExecutionStatus) {
    if (next === status) return;
    if (next === 'COMPLETED' && item?.task && item.allowedActions.includes('COMPLETE_WITH_TASK')) {
      setCompletion({ taskId: item.task.taskId, taskName: item.task.name, plan: {
        itemId: id, version, businessDate: date, stopRunningSegmentId: activeRunning?.segmentId,
        stopBusinessDate: activeRunning?.ownerBusinessDate ?? activeRunning?.businessDate,
      } });
      return;
    }
    const needsStop = activeRunning && (next === 'COMPLETED' || next === 'INCOMPLETE');
    const form: DayForm = {
      title: needsStop ? '停止计时并更新执行状态' : '更新执行状态', refreshAfterConflict: true, submitLabel: '确认',
      content: <p>将「{ownerName}」标为{statusLabels[next]}。{needsStop && '进行中的计时将同时结束。'}</p>,
      submit: () => api.updatePlanItemExecutionStatus(id, { baseVersion: version, status: next, ...(needsStop ? { stopRunningSegmentId: activeRunning.segmentId } : {}) }),
    };
    if (needsStop) openForm(form); else run(form);
  }

  const canEditDisposition = item ? actions.includes('EDIT_EXECUTION') : actions.includes('EDIT_DISPOSITION');
  const feedback = (
    <div className="day-feedback-fields">
      {activity && !task
        ? <div className="day-detail-field"><span>处置意愿</span><span className="day-feedback-hint">关联任务后才能记录处置意愿</span></div>
        : <DispositionField value={execution.disposition} run={run} disabled={commandsDisabled || !canEditDisposition}
            command={d => ({ submit: () => api.updateDisposition(ownerType, id, d) })} />}
    </div>
  );
  const reviewPassAction = canConfirmReview ? <button type="button" className="button-primary day-detail-action" disabled={commandsDisabled} onClick={() => reviewPassForm()}>确认复习达标</button>
    : canUndoReview ? <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => reviewPassForm(true)}>撤销达标</button>
    : laterRoundPassed ? <p className="day-panel-note">后续轮次已达标，不能撤销本轮</p> : null;

  const noteEditable = canEditNote && !note?.voided;
  const noteField = (
    <div role="region" aria-label="备注" className={dayPlan ? 'day-inspector-section' : 'day-detail-field day-note'}>
      {dayPlan ? <h3>执行备注</h3> : <span>备注</span>}
      <div>
        <InlineNote key={noteDraftKey} draftKey={noteDraftKey} note={note} version={version} collapsed={dayPlan}
          editable={noteEditable} disabled={commandsDisabled} save={editNote} setDirty={setNoteDirty} />
        {note && !isVoid && (
          <details className="day-note-actions">
            <summary className="day-item-icon" aria-label="备注操作"><Ellipsis aria-hidden size={16} /></summary>
            <div className="day-actions">
              <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => run({
                title: note.voided ? '撤销备注作废' : '作废备注', submitLabel: note.voided ? '撤销作废' : '作废备注',
                submit: () => noteFact.setVoided(!note.voided, { baseVersion: version }),
              })}>{note.voided ? '撤销备注作废' : '作废备注'}</button>
              <button type="button" className="day-link day-delete-action" disabled={commandsDisabled} onClick={() => openForm(deleteFactForm('永久删除备注？', <>
                <div className="day-delete-fact"><span>备注</span><p>{note.text}</p></div>
                <p className="muted">{item ? '只删除这条备注及其修改记录，计划项的其他记录不变。' : '只删除这条备注及其修改记录，活动的其他记录不变。'}只保留不含被删内容的操作记录。</p>
              </>, noteFact.remove, () => showToast({ kind: 'success', message: '已永久删除备注' })))}>永久删除</button>
            </div>
          </details>
        )}
      </div>
    </div>
  );

  const executionDetails = <>
    {activity && (
      <section className="day-detail-section" aria-label="活动信息">
        <h3>活动信息</h3>
        <div className="day-detail-field"><span>关联任务</span>{task ? (
          <div className="day-actions">
            <Link className="day-task-link" to="/tasks/$taskId" params={{ taskId: task.taskId }}>{task.name}</Link>
            {activity.allowedActions.includes('COMPLETE_TASK') && <button type="button" className="day-link" disabled={commandsDisabled}
              onClick={() => setCompletion({ taskId: task.taskId, taskName: task.name })}>确认任务完成</button>}
          </div>
        ) : <span className="muted">未关联任务</span>}</div>
        <p className="day-panel-note">不改变正式计划；关联任务后投入仍计入计划外实际投入。</p>
        {actions.includes('EDIT') && <button type="button" className="day-link day-detail-action day-activity-edit" aria-label="编辑活动" disabled={commandsDisabled} onClick={editActivity}>编辑名称、标签与关联任务</button>}
      </section>
    )}
    {review && <ReviewRoundDetails review={review} zone={zone} action={reviewPassAction} />}
    {activity && !activity.review?.passedAt && reviewPassAction && <div className="day-actions">{reviewPassAction}</div>}
    <section className="day-detail-section" aria-label="执行概况">
      <h3>执行概况</h3>
      {future && <p className="day-future-notice"><Info size={16} aria-hidden />补录时段和执行反馈将在该业务日期开放。</p>}
      {status && <div className="day-detail-field">
        <span>执行状态</span><StatusControl status={status} disabled={commandsDisabled || !actions.includes('CHANGE_STATUS')} change={changeStatus}
          inProgressBlocked={!!markInProgressBlock} describedBy={execRestriction ? restrictionId : undefined} />
      </div>}
      {execRestriction && <p id={restrictionId} className="day-panel-note">{execRestriction}</p>}
      {!dayPlan && dependencyNote}
      {showActivityTimer && activity && <TimerButtons activity={activity} date={date} dayRelation={dayRelation} zone={zone}
        running={running} runningZone={runningZone} commandsDisabled={commandsDisabled} openForm={openForm} run={run} />}
      <div className="day-actual-summary"><div>
        <span className="day-panel-note">实际耗时</span>
        <strong data-unrecorded={execution.actualSeconds == null}>{isVoid ? '不计入' : execution.actualSeconds == null ? '未记录' : compactDuration(execution.actualSeconds)}</strong>
        {activity && !isVoid && <span className="day-panel-note">计入计划外实际投入</span>}
      </div></div>
      {execution.estimatedProgress != null && <div className="day-detail-field"><span>旧版估计进度</span><span>{execution.estimatedProgress}%</span></div>}
      {execution.executionPosition != null && <div className="day-detail-field"><span>旧版执行位置</span><span className="day-feedback-value">{execution.executionPosition}</span></div>}
      {execution.issue != null && <div className="day-detail-field"><span>旧版问题</span><span className="day-feedback-value">{execution.issue}</span></div>}
      <div className="day-detail-field day-execution-times">
        <span>执行时段</span>
        <div>
          {!execution.segments.length && <p className="muted">暂无执行时段</p>}
          {execution.segments.map(s => <SegmentZone key={s.segmentId} segment={s} zone={zone}>{(z, d) => (
            <div className="day-row day-segment">
              <span className={s.voided ? 'day-voided' : undefined}>
                {d && d + ' · '}{s.endedAt ? displayRange({ startAt: s.startedAt, endAt: s.endedAt }, z) : `${displayTime(s.startedAt, z)}—计时中`}
              </span>
              {s.endedAt && <span className="muted">{compactDuration((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000)}</span>}
              {s.voided && <span className="day-badge">{s.voidSource === 'ACTIVITY' ? '随活动作废' : '已作废'}</span>}
              {s.endedAt && !isVoid && (
                <details>
                  <summary className="day-item-icon" aria-label="执行时段操作"><Ellipsis aria-hidden size={16} /></summary>
                  <div className="day-actions">
                    {!s.voided && <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => segmentEdit(s, z)}>修改时段</button>}
                    <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => openForm({
                      title: s.voided ? '撤销执行时段作废' : '作废执行时段', submitLabel: s.voided ? '确认撤销作废' : '确认作废', danger: !s.voided,
                      content: <p>{ownerName} · {displayTime(s.startedAt, z)}—{s.endedAt ? displayTime(s.endedAt, z) : '计时中'}</p>,
                      submit: () => api.segmentFact(s.segmentId, s.version).setVoided(!s.voided, { baseVersion: s.version }),
                    })}>{s.voided ? '撤销作废' : '作废时段'}</button>
                    <button type="button" className="day-link day-delete-action" disabled={commandsDisabled} onClick={() => deleteSegment(s, z)}>永久删除</button>
                  </div>
                </details>
              )}
              {s.state === 'RUNNING' && <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => openForm(stopTimerForm(s, z))}>修正结束时刻</button>}
            </div>
          )}</SegmentZone>)}
          {actions.includes('ADD_SEGMENT') && <button type="button" className="day-link day-detail-action" disabled={commandsDisabled} onClick={() => segmentEdit()}>补录时段</button>}
        </div>
      </div>
    </section>
    <section className="day-detail-section" aria-label="执行反馈">
      <h3>执行反馈</h3>
      {((item && item.kind !== 'LIFE') || (activity && !activity.scheduleTimeRange && !activity.voided)) && (
        <QuickFeedback ownerType={ownerType} id={id} feedback={execution.quickFeedback}
          commandsDisabled={commandsDisabled || (item ? !actions.includes('ADD_QUICK_FEEDBACK') : !actions.includes('EDIT'))} openForm={openForm} run={run} />
      )}
      {item && item.kind !== 'LIFE' && <div className="flex flex-col gap-2 text-left">{feedback}</div>}
      {activity && feedback}
      {!dayPlan && noteField}
    </section>
    {activity && (actions.includes('VOID') || actions.includes('RESTORE') || activityPassBlocksVoid) && (
      <section className="day-detail-section">
        {(actions.includes('VOID') || actions.includes('RESTORE')) && (
          <button type="button" className="day-link day-detail-action" disabled={commandsDisabled} onClick={() => openForm({
            title: isVoid ? '撤销活动作废' : '作废计划外活动', submitLabel: isVoid ? '确认撤销作废' : '确认作废', danger: !isVoid,
            content: <p>「{ownerName}」{isVoid ? '及随活动作废的时段将恢复。' : '及其有效时段将作废。'}</p>,
            submit: () => api.setActivityVoided(id, !isVoid, { baseVersion: version }),
          })}>{isVoid ? '撤销活动作废' : '作废活动'}</button>
        )}
        {canDelete && reportActivityDeletion && <UnplannedActivityDeletion activity={activity} disabled={commandsDisabled} refresh={refresh}
          restoreFocus={restoreActivityListFocus} onDeleted={name => reportActivityDeletion('已永久删除计划外活动「' + name + '」')} />}
        {activityPassBlocksVoid && <div><button className="day-link" type="button" disabled>作废活动</button><p className="day-panel-note">请先撤销达标，再作废活动</p></div>}
      </section>
    )}
  </>;

  const completionDialog = completion && <TaskCompletionDialog action={completion} close={() => setCompletion(undefined)} refresh={refresh} />;
  const feedbackToast = <DesignToast toast={toast} dismiss={dismissToast} />;
  const workIntentNote = item?.workIntent && <small className="day-panel-note">{item.workIntent === 'OUTCOME' ? '预期完成成果' : '按参与时间推进'}</small>;

  if (dayPlan) {
    return (
      <section className="day-selected-item day-compact-detail day-inspector-detail" data-kind={item?.kind} data-day-plan="true">
        {completionDialog}
        <header className="day-inspector-detail-heading">
          <div>
            <h2 ref={headingRef} tabIndex={-1} className={isVoid ? 'day-voided' : undefined}>{taskTitle ?? ownerName}</h2>
            {goalPath && <p className="day-inspector-subtle">{goalPath}</p>}
          </div>
          <InspectorStatus status={status ?? activity?.executionResult} running={!!activeRunning} paused={execution.timerPaused} />
        </header>
        <InspectorMetrics elapsedSeconds={elapsedSeconds ?? execution.actualSeconds ?? 0} plannedSeconds={item ? item.plannedMinutes * 60 : 0} />
        <div className="day-inspector-actions">
          {reviewPassAction}
          {planActions && actions.includes('EDIT_TIME_RANGE') && (
            <button type="button" className="day-inspector-button" aria-label="修改计划时段"
              disabled={commandsDisabled || planActions.disabled} onClick={planActions.editTime}>修改时段</button>
          )}
        </div>
        {dependencyNote}
        {workIntentNote}
        {noteField}
        <RecordedExecution segments={execution.segments} zone={zone} />
        <footer className="flex items-center justify-between gap-2">
          {item?.aiReason && (
            <Popover.Root>
              <Popover.Trigger asChild>
                <Button type="button" variant="outline" size="sm" className="h-7 rounded-full border-[#d4cce3] bg-[#faf7f2] px-2.5 text-[13px] text-[#4E3B65] hover:bg-[#ece5fa]">
                  <Sparkles size={13} aria-hidden />AI 安排理由
                </Button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content className="z-[52] grid w-[min(22rem,var(--radix-popover-content-available-width),calc(100vw-24px))] max-h-[min(22rem,var(--radix-popover-content-available-height))] grid-rows-[auto_minmax(0,1fr)] gap-1.5 rounded-[10px] border border-[var(--color-page-day-formal-border)] bg-white p-3 text-[var(--color-page-day-text)] shadow-[0_8px_28px_rgb(0_0_0/12%)]"
                  sideOffset={6} align="start" collisionPadding={12} aria-labelledby={reasonTitleId}>
                  <div className="flex items-center justify-between">
                    <h2 id={reasonTitleId} className="font-semibold">AI 安排理由</h2>
                    <Popover.Close asChild><Button variant="ghost" size="icon-sm" type="button" aria-label="关闭"><X size={15} aria-hidden /></Button></Popover.Close>
                  </div>
                  <p tabIndex={0} className="overflow-auto break-anywhere text-[var(--color-page-day-secondary)]">{item.aiReason}</p>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          )}
          <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) selectedMenu.current = false; }}>
            <DropdownMenu.Trigger asChild>
              <Button ref={moreBtn} type="button" variant="ghost" size="icon-sm" className="ms-auto size-8 max-lg:min-h-10 max-lg:min-w-10 rounded-[10px] hover:bg-[#eef0ed]" aria-label="更多操作"><Ellipsis aria-hidden /></Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="list-menu z-[52] rounded-[10px] border border-[var(--color-page-day-formal-border)] bg-white shadow-[0_8px_28px_rgb(0_0_0/12%)]"
                align="end" sideOffset={4} onPointerDownOutside={ignoreTriggerPointerOutside(moreBtn)}
                onCloseAutoFocus={e => { if (selectedMenu.current) e.preventDefault(); selectedMenu.current = false; }}>
                <DropdownMenu.Group>
                  {openTask && <DropdownMenu.Item className="list-menu-item" onSelect={() => selectMenu(openTask)}>打开任务详情</DropdownMenu.Item>}
                  <DropdownMenu.Item className="list-menu-item" aria-controls={showExecution ? execPanelId : undefined}
                    onSelect={() => selectMenu(() => { setShowExecution(!showExecution); if (!showExecution) requestAnimationFrame(() => execPanel.current?.focus()); })}>
                    {showExecution ? '收起执行记录' : '查看执行记录'}
                  </DropdownMenu.Item>
                  {planActions && canDelete && <DropdownMenu.Item className="list-menu-item day-delete-action" disabled={commandsDisabled || planActions.disabled}
                    onSelect={() => selectMenu(planActions.remove)}>删除计划项</DropdownMenu.Item>}
                </DropdownMenu.Group>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </footer>
        {showExecution && (
          <div ref={execPanel} tabIndex={-1} id={execPanelId} className="day-compact-execution grid gap-3" role="region" aria-label="执行记录">
            {item?.kind === 'LIFE' && <p className="muted day-life-note">生活计划项可选记录：「未开始」不视为未完成，复盘不强制处置。</p>}
            {executionDetails}
            {deleteReason && <p className="day-panel-note">{deleteReason}</p>}
          </div>
        )}
        {feedbackToast}
      </section>
    );
  }

  return (
    <section className="panel day-selected-item" data-kind={item?.kind}>
      {completionDialog}
      <header className="day-detail-heading">
        <div className="day-row day-selected-heading">
          <h2 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className={isVoid ? 'day-voided' : undefined}>{taskTitle ?? (item?.task ? <Link to="/tasks/$taskId" params={{ taskId: item.task.taskId }} className="day-task-link">{ownerName}</Link> : ownerName)}</h2>
          {saved && !noteDirty && <span className="day-panel-note day-saved"><CircleCheck size={14} aria-hidden />已保存</span>}
          {close && <Button variant="ghost" size="icon-sm" className="size-8 rounded-[10px] hover:bg-[#eef0ed]" type="button" aria-label="关闭详情" title="关闭详情" onClick={close}><X size={16} aria-hidden /></Button>}
        </div>
        <div className="day-item-context">
          {activity && <span>计划外活动</span>}
          {review && <span>复习 · 第 {review.round} 轮</span>}
          {item && goalPath && <span>{goalPath}</span>}
          <span className="day-panel-note day-detail-tag" data-tone={(activityTag.colorKey ?? activityTag.builtinCode)?.toLowerCase()}>{activityTag.name}</span>
        </div>
        {item?.kind === 'LIFE' && <p className="muted day-life-note">生活计划项可选记录：「未开始」不视为未完成，复盘不强制处置。</p>}
      </header>
      {executionDetails}
      {item && (
        <section className="day-detail-section">
          <h3>计划安排</h3>
          <div className="day-detail-field"><span>时段</span><div className="day-row day-plan-time">
            <span>{displayRange(item.timeRange, zone)} · {displayDuration(item.plannedMinutes * 60)}</span>
            {planActions && actions.includes('EDIT_TIME_RANGE') && <button type="button" className="day-item-icon" aria-label="修改计划时段" title="修改计划时段"
              disabled={commandsDisabled || planActions.disabled} onClick={planActions.editTime}><Pencil size={16} aria-hidden /></button>}
          </div></div>
          {workIntentNote}
          {planActions && (canDelete || deleteBlock) && <div className="day-row">
            <button type="button" className="day-link day-detail-action" disabled={commandsDisabled || planActions.disabled || !canDelete} onClick={planActions.remove}>删除计划项</button>
            {deleteReason && <span className="day-panel-note">{deleteReason}</span>}
          </div>}
        </section>
      )}
      {item?.aiReason && <section className="day-detail-section day-item-reason"><h3>AI 安排理由</h3><p>{item.aiReason}</p></section>}
      {feedbackToast}
    </section>
  );
}

function StatusControl({ status, disabled, change, inProgressBlocked, describedBy }: {
  status: ExecutionStatus; disabled: boolean; change: (s: ExecutionStatus) => void; inProgressBlocked: boolean; describedBy?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = useRef(false);
  return (
    <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) selected.current = false; }}>
      <DropdownMenu.Trigger ref={trigger} className="button-secondary day-status-control" disabled={disabled} aria-label="执行状态" aria-describedby={describedBy}>
        <span className="day-item-status" data-status={status}>{statusLabels[status]}</span><ChevronDown size={14} aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="day-status-options" align="start" sideOffset={4} onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}
          onCloseAutoFocus={e => { if (selected.current) e.preventDefault(); selected.current = false; }}>
          <DropdownMenu.RadioGroup value={status}>
            {(Object.keys(statusLabels) as ExecutionStatus[]).map(v => (
              <DropdownMenu.RadioItem key={v} value={v} className="day-item-status" data-status={v} disabled={v === 'IN_PROGRESS' && inProgressBlocked}
                onSelect={() => { selected.current = true; trigger.current?.focus({ preventScroll: true }); change(v); }}>{statusLabels[v]}</DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const noteDrafts = new Map<string, { value: string; base: { text: string; version: number } }>();

function InlineNote({ note, version, draftKey, fieldId, collapsed = false, editable, disabled, save, setDirty }: {
  note?: { text: string; voided: boolean }; version: number; draftKey: string; fieldId?: string; collapsed?: boolean;
  editable: boolean; disabled: boolean;
  save: (value: string, baseVersion: number, afterSave: () => void, restoreFocus: () => void) => void;
  setDirty?: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState(() => noteDrafts.get(draftKey));
  const [confirmed, setConfirmed] = useState<{ text: string; version: number }>();
  const [editing, setEditing] = useState(Boolean(draft));
  const field = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const focusOnChange = useRef(false);
  const hint = useId();
  const current = { text: note?.text ?? '', version };
  const changed = Boolean(draft && draft.value.trim() !== draft.base.text);
  const value = draft?.value ?? (confirmed && current.version <= confirmed.version ? confirmed.text : current.text);
  useLayoutEffect(() => {
    setDirty?.(changed);
    if (draft && changed) noteDrafts.set(draftKey, draft); else noteDrafts.delete(draftKey);
  }, [changed, draft, draftKey, setDirty]);
  useLayoutEffect(() => {
    if (!focusOnChange.current) return;
    focusOnChange.current = false;
    (editing ? field.current : trigger.current)?.focus({ preventScroll: true });
  }, [editing]);

  function toggleEditor(open: boolean) {
    focusOnChange.current = editing !== open;
    setEditing(open);
  }

  if (!editable && !changed) {
    return <p className="day-note-text"><span className={note?.voided ? 'day-voided' : undefined}>{note?.text || '暂无备注'}</span>{note?.voided && <span className="day-badge">已作废</span>}</p>;
  }
  if (collapsed && !editing) {
    return <button ref={trigger} type="button" className="day-inspector-note-trigger" disabled={disabled}
      aria-label={value ? '编辑执行备注' : '添加执行备注'} onClick={() => toggleEditor(true)}>
      <span>{value || '添加执行备注…'}</span><Pencil size={14} aria-hidden />
    </button>;
  }
  const Input = collapsed ? Textarea : 'textarea';
  return (
    <form className="day-inline-note" onSubmit={e => {
      e.preventDefault();
      if (draft && changed && editable && !disabled) {
        save(draft.value.trim(), draft.base.version, () => {
          if (noteDrafts.get(draftKey) === draft) noteDrafts.delete(draftKey);
          setDraft(latest => (latest === draft ? undefined : latest));
          setConfirmed({ text: draft.value.trim(), version: current.version });
          if (collapsed) toggleEditor(false);
        }, () => (field.current ?? trigger.current)?.focus({ preventScroll: true }));
      }
    }}>
      <Field>
        <Input id={fieldId} ref={field} aria-label="备注" placeholder={collapsed ? '补充本时段执行记录' : '添加执行备注…'} maxLength={4000}
          aria-describedby={!editable ? hint : undefined} readOnly={!editable || (collapsed && disabled)}
          value={value} onChange={e => {
            const text = e.currentTarget.value;
            setDraft(prev => (text === current.text && (!prev || prev.base.version === current.version) ? undefined : { value: text, base: prev?.base ?? current }));
          }} />
        {!editable && <p id={hint} role="status" className="day-panel-note">{note?.voided ? '当前备注已作废。恢复后可以继续保存。' : '当前记录不可编辑。'}</p>}
      </Field>
      <div className="day-inline-note-actions">
        {collapsed && <button type="button" className="day-inspector-button" disabled={disabled}
          onClick={() => { setDraft(undefined); toggleEditor(false); }}>取消</button>}
        {(changed || collapsed) && <button type="submit" className={collapsed ? 'day-inspector-button' : 'button-secondary day-detail-action'}
          disabled={disabled || !editable || !changed}>保存备注</button>}
      </div>
    </form>
  );
}

function QuickFeedback({ ownerType, id, feedback, commandsDisabled, openForm, run }: {
  ownerType: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY'; id: string; feedback: QuickFeedbackVO[];
  commandsDisabled: boolean; openForm: (form: DayForm) => void; run: (form: DayForm) => void;
}) {
  function toggle(kind: QuickFeedbackKind, active?: QuickFeedbackVO) {
    if (active) { run({ title: '移除快捷反馈', submitLabel: '移除', submit: () => api.deleteQuickFeedback(active), refreshAfterConflict: true }); return; }
    const opposite = kind === 'TIME_SHORT' ? 'TIME_LONG' : kind === 'TIME_LONG' ? 'TIME_SHORT' : null;
    const prev = feedback.find(r => !r.voided && r.kind === opposite);
    const label = quickFeedbackLabels[kind];
    const form: DayForm = {
      title: prev ? '替换快捷反馈' : '添加快捷反馈', submitLabel: prev ? '确认替换' : '添加', refreshAfterConflict: true,
      content: prev ? <p>「{quickFeedbackLabels[prev.kind]}」与「{label}」不能同时有效。是否移除原反馈并记录「{label}」？</p> : undefined,
      submit: () => api.createQuickFeedback(ownerType, id, {
        kind, ...(prev ? { replaces: { quickFeedbackId: prev.quickFeedbackId, baseVersion: prev.version } } : {}),
      }),
    };
    if (prev) openForm(form); else run(form);
  }
  function edit(row: QuickFeedbackVO) {
    const minutes = row.kind === 'TIME_LONG';
    openForm({
      title: '快捷反馈附加信息', submitLabel: '保存', refreshAfterConflict: true,
      content: minutes ? <DayInput label="合理时长（分钟）" name="reasonableMinutes" type="number" min={1} defaultValue={row.reasonableMinutes ?? undefined} />
        : <DayInput label="重新考虑日期" name="reconsiderDate" type="date" defaultValue={row.reconsiderDate ?? undefined} />,
      submit: data => api.updateQuickFeedback(row, {
        baseVersion: row.version,
        ...(minutes ? { reasonableMinutes: data.reasonableMinutes ? Number(data.reasonableMinutes) : null } : { reconsiderDate: data.reconsiderDate || null }),
      }),
    });
  }
  return (
    <div className="day-detail-field day-quick-feedback">
      <span>快捷反馈</span>
      <div className="day-actions">
        {(Object.keys(quickFeedbackLabels) as QuickFeedbackKind[]).map(kind => {
          const active = feedback.find(r => !r.voided && r.kind === kind);
          return (
            <div key={kind}>
              <button type="button" className="day-feedback-chip" aria-pressed={!!active} disabled={commandsDisabled}
                onClick={() => toggle(kind, active)}>{active && <Check size={14} aria-hidden />}{quickFeedbackLabels[kind]}</button>
              {active && kind !== 'TIME_SHORT' && (
                <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => edit(active)}>
                  {active.reasonableMinutes != null ? `${active.reasonableMinutes} 分钟` : active.reconsiderDate || '附加信息'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
