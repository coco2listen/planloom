import { ReviewPassFields, reviewCoveragePayload } from './ReviewPassFields';
import { TimelineResultFields, type CompletionBasis } from './TimelineResultFields';
import { UnplannedActivityDeletion } from './UnplannedActivityDeletion';
import { confirmReviewPassWrite, findReviewPassToUndo, observeReviewPass, observeReviewUndo, undoReviewPass } from '../../repetition/api/review-sequences';
import { ReviewRoundDetails } from '../../repetition/components/ReviewRoundDetails';
import { DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Link, useLocation, useParams } from '@tanstack/react-router';
import { ProblemError } from '../../../lib/http';
import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Check, ChevronDown, Circle, CircleCheck, Ellipsis, Info, PanelRightClose, Pause, Pencil, Play, Square } from 'lucide-react';
import { DropdownMenu, Popover, Tooltip } from 'radix-ui';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';
import * as api from '../api/execution';
import { DispositionField } from './DispositionField';
import {
  activityNameMax, createPlanItemSegmentSchema, createQuickFeedbackSchema, createUnplannedActivitySchema, createUnplannedActivitySegmentSchema,
  executionNoteMax, recordActivityResultSchema, startPlanItemTimerSchema, startUnplannedActivityTimerSchema, stopTimerSchema, updateExecutionSegmentSchema,
  updateExecutionStatusSchema, updatePlanItemExecutionSchema, updateQuickFeedbackSchema, updateUnplannedActivitySchema, versionedActionSchema,
} from '../api/validation';
import { readTaskDetail, useListTasks, useTaskDetail } from '../../task/api/tasks';
import { TaskCompletionDialog, type TaskCompletionAction } from '../../task/components/TaskCompletionDialog';
import { describeTaskPredecessors } from '../../task/components/TaskDependencyLock';
import { taskStatuses, type TaskPredecessor } from '../../task/types/task';
import { reviewRefSchema } from '../../dayplan/api/validation';
import type { BusinessDayVO, DayPlanItemVO, ReviewRoundVO, TaskRefVO } from '../../dayplan/types/dayplan';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { quickFeedbackLabels, statusLabels, type ExecutionSegmentVO, type ExecutionStatus, type QuickFeedbackKind, type UpdatePlanItemExecutionDTO,
  type QuickFeedbackVO, type UnplannedActivityVO } from '../types/execution';
import { DayInput, DayTextarea, RangeFields, TemporalInput, readRange, TagField, errorMessage,
  type DayFields, type DayForm, type DayObservation } from '../../dayplan/components/DayDialog';
import { PlanWorkArrangement } from '../../dayplan/components/PlanWorkArrangement';
import { displayBusinessTime, displayDuration, displayRange, displayTime, displayTimelineRange, formatLocal, matchesLocalPoint } from '../../../lib/business-time';
import type { Problem } from '../../../types/api';
import type { TimeRange } from '../../../types/business-time';
import { useGetDayPlan } from '../../dayplan/api/dayplan';
import { useGetDayReview } from '../../dayreview/api/dayreview';
import { useDayWorkspace } from '../../dayplan/hooks/useDayCommandRecovery';
import '../../../components/common/list-filters.css';
import '../../dayplan/components/day.css';
import './ExecutionDetails.css';

type Owner = { item: DayPlanItemVO; activity?: never } | { activity: UnplannedActivityVO; item?: never };

function actionVersion(baseVersion: number) {
  return versionedActionSchema.parse({ baseVersion });
}

function deleteExecutionFact(
  title: string, content: ReactNode, remove: () => Promise<unknown>, afterSave: () => void,
  date: string, type: api.ExecutionDeletionTarget, id: string,
): DayForm {
  return {
    title, content, afterSave, submitLabel: '永久删除', danger: true, refreshAfterConflict: true,
    confirmationNote: '永久删除不能撤销', dialogClassName: 'day-permanent-delete',
    submit: remove,
    readResult: async () => !!await api.readExecutionDeletion(date, type, id),
  };
}

function executionCommand<Payload>(endpoint: api.ExecutionWrite<Payload, unknown>, payload: (data: DayFields) => Payload | null,
  observe?: (body: Payload) => Promise<DayObservation>) {
  // 保留已提交的字段，后台读回仍可刷新表单的干净字段。
  let prepared: { attempt: symbol; body: Payload | null } | undefined;
  function bodyFor(attempt: symbol) {
    if (attempt !== prepared?.attempt) throw new Error('缺少本次提交的数据，请重新保存。');
    return prepared.body;
  }
  return {
    prepare: (data: DayFields, attempt: symbol) => { prepared = { attempt, body: payload(data) }; },
    submit: async (_data: DayFields, attempt: symbol) => {
      const body = bodyFor(attempt);
      if (body) return endpoint.write(body);
    },
    readResult: async (_data: DayFields, attempt: symbol) => {
      const body = bodyFor(attempt);
      return body && observe ? observe(body) : false;
    },
  };
}

function matchesSegmentRange(segment: ExecutionSegmentVO, range: ReturnType<typeof readRange>, zone: string) {
  return !!segment.endedAt && matchesLocalPoint(segment.startedAt, range.start, zone)
    && matchesLocalPoint(segment.endedAt, range.end, zone);
}

async function endedSegment(id?: string, prior?: ExecutionSegmentVO) {
  if (!id) return true;
  return !!prior && prior.segmentId === id && (await api.readStoppedSegment(prior))?.state === 'ENDED';
}

async function observePlanStatus(date: string, ownerId: string, status: ExecutionStatus, stopped?: string,
  prior?: ExecutionSegmentVO) {
  const day = await api.readExecutionDay(date);
  const current = day.items.find(row => row.planItemId === ownerId);
  return current?.execution.status === status && await endedSegment(stopped, prior)
    ? true : `当前计划项状态为「${current ? statusLabels[current.execution.status] : '未读到'}」。请核对关联任务及计时。`;
}

async function observeActivityResult(date: string, ownerId: string, status: 'COMPLETED' | 'INCOMPLETE',
  stopped?: string, prior?: ExecutionSegmentVO, taskId?: string) {
  const current = api.findActivity(await api.readExecutionDay(date), ownerId);
  const taskFinished = !taskId || (await readTaskDetail(taskId)).task.status === 'COMPLETED';
  return current?.executionResult === status && taskFinished && await endedSegment(stopped, prior)
    ? true : `当前活动结果为「${current?.executionResult ? statusLabels[current.executionResult] : '未读到'}」。请核对关联任务及计时。`;
}

async function observeExecutionFields(date: string, id: string, type: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY',
  body: UpdatePlanItemExecutionDTO) {
  const day = await api.readExecutionDay(date);
  const current = type === 'PLAN_ITEM' ? day.items.find(row => row.planItemId === id)?.execution : api.findActivity(day, id);
  if (!current) return false;
  const noteMatches = body.note === undefined || (!current.note?.voided && (current.note?.text ?? null) === (body.note?.trim() || null));
  const dispositionMatches = body.disposition === undefined || (
    current.disposition?.kind === body.disposition?.kind
      && (current.disposition?.notBeforeDate ?? null) === (body.disposition?.notBeforeDate ?? null)
  );
  return noteMatches && dispositionMatches;
}

function useLiveActivity(id: string) {
  const { date = '' } = useParams({ strict: false });
  const isReview = useLocation({ select: location => location.pathname.endsWith('/review') });
  const { data: plan } = useGetDayPlan(date, { enabled: false });
  const { data: review } = useGetDayReview(date, false);
  return (isReview ? review : plan)?.unplannedActivities.find(row => row.unplannedActivityId === id);
}

function useCleanFieldReadback(baseline: DayFields, initialVersion: number, currentVersion: number | undefined, current?: DayFields) {
  const { getValues, resetField, setValue } = useFormContext<DayFields>();
  const latestVersion = useRef(initialVersion);
  useEffect(() => {
    if (!current || currentVersion === undefined || currentVersion <= latestVersion.current) return;
    latestVersion.current = currentVersion;
    for (const field of Object.keys(current) as (keyof DayFields)[]) {
      if ((getValues(field) || '') === (baseline[field] ?? '') && current[field] !== baseline[field]) {
        baseline[field] = current[field];
        setValue(field, current[field] ?? '');
        resetField(field, { defaultValue: current[field] ?? '' });
      }
    }
  }, [baseline, current, currentVersion, getValues, resetField, setValue]);
}

function executionConflictValue(value: unknown) {
  const field = value as { text?: string; integer?: number; reference?: { id: string } } | null;
  return field?.text ?? field?.integer?.toString() ?? field?.reference?.id ?? '';
}

function stopTimerCommand(segment: ExecutionSegmentVO, payload: (data: DayFields) => ReturnType<typeof stopTimerSchema.parse>) {
  return {
    refreshAfterConflict: true,
    ...executionCommand(api.stopTimer(segment.segmentId), payload, async body => {
      const ownerDate = segment.ownerBusinessDate ?? segment.businessDate;
      const day = await api.readExecutionDay(ownerDate);
      const current = api.findSegment(day, segment.segmentId);
      if (!current) {
        const deletion = await api.readExecutionDeletion(segment.businessDate, 'EXECUTION_SEGMENT', segment.segmentId);
        return deletion ? 'segment-deleted' : '当前未找到该计时时段。';
      }
      if (current.state === 'RUNNING') return '该计时时段当前仍在运行。';
      if (body.pause) {
        const owner = current.ownerType === 'PLAN_ITEM' ? day.items.find(row => row.planItemId === current.ownerId)?.execution
          : api.findActivity(day, current.ownerId);
        if (!owner?.timerPaused) return '该计时时段已结束，当前承载对象未处于暂停计时状态。';
      }
      if (!body.endedAt) return true;
      const zone = current.businessDate === ownerDate ? day.day.zoneId : (await api.readExecutionDay(current.businessDate)).day.zoneId;
      return !!current.endedAt && matchesLocalPoint(current.endedAt, body.endedAt, zone);
    }),
  };
}

export function stopTimerAction(segment: ExecutionSegmentVO, pause?: true): DayForm {
  return {
    title: pause ? '暂停计时' : '停止计时', submitLabel: pause ? '暂停计时' : '现在停止',
    ...stopTimerCommand(segment, () => stopTimerSchema.parse({ baseVersion: segment.version, pause })),
  };
}

export function stopTimerForm(segment: ExecutionSegmentVO, zone: string, defaultEnd?: string): DayForm {
  const start = displayBusinessTime(segment.startedAt, zone);
  return {
    title: '修正结束时刻', submitLabel: '保存', variant: 'timer-correction',
    invalidRangeMessage: ({ end }) => end && end <= formatLocal(segment.startedAt, zone)
      ? `未保存：结束时刻须晚于开始时刻 ${start}。` : '未保存：结束时刻不可晚于当前时刻。',
    content: <>
      <p className="muted">{segment.ownerName} · {start.split(' ')[0]}</p>
      <div className="day-temporal-fields">
        <label>开始 <input aria-label="开始时刻" readOnly value={start} /></label>
        <TemporalInput label="结束" name="end" required defaultValue={defaultEnd} />
      </div>
    </>,
    contentAfterFeedback: <small className="muted">填写实际停止的时刻，系统不推测结束时刻。保存后计时停止，执行状态不变。</small>,
    ...stopTimerCommand(segment, data => stopTimerSchema.parse({
      baseVersion: segment.version, endedAt: { local: data.end },
    })),
  };
}

function LinkedTaskField({ task, tags }: { task?: TaskRefVO; tags: ActivityTagVO[] }) {
  const { register, setValue } = useFormContext<DayFields>();
  const query = useListTasks({ status: 'all', includeArchived: true });
  const tasks = query.data?.items ?? [];
  return <>
    <label>关联任务（选填）
      <select defaultValue={task?.taskId ?? ''} {...register('taskId', {
        onChange: event => {
          setValue('reviewMarked', '');
          setValue('reviewSequenceId', '');
          const tag = tasks.find(row => row.taskId === event.target.value)?.activityTag;
          if (tag && tags.some(row => row.activityTagId === tag.activityTagId)) {
            setValue('activityTagId', tag.activityTagId);
          }
        },
      })}>
        <option value="">{query.isPending ? '正在读取任务…' : '未关联'}</option>
        {task && !tasks.some(row => row.taskId === task.taskId) && <option value={task.taskId}>{task.name}</option>}
        {tasks.map(row => <option key={row.taskId} value={row.taskId}>{row.name} · {taskStatuses[row.status]}</option>)}
      </select>
    </label>
    {query.isError && <p role="alert">{errorMessage(query.error)}
      <button type="button" className="day-link" onClick={() => void query.refetch()}>重新读取任务</button></p>}
  </>;
}

function reviewOption(sequenceId: string, round: number) {
  return sequenceId + ':' + round;
}

function selectedReview(data: DayFields) {
  if (data.reviewMarked !== 'yes') return undefined;
  if (!data.reviewSequenceId) throw new Error('请选择复习序列与轮次。');
  const [reviewSequenceId, round] = data.reviewSequenceId.split(':');
  return reviewRefSchema.parse({ reviewSequenceId, round: Number(round) });
}

function showDate(date: string) {
  const [, month, day] = date.split('-').map(Number);
  return month + '月' + day + '日';
}

function ReviewLinkFields({ task, review }: { task?: TaskRefVO; review?: ReviewRoundVO }) {
  const { control, register, formState } = useFormContext<DayFields>();
  const taskId = useWatch({ control, name: 'taskId', defaultValue: task?.taskId ?? '' }) ?? '';
  const marked = useWatch({ control, name: 'reviewMarked', defaultValue: review ? 'yes' : undefined }) === 'yes';
  const taskQuery = useTaskDetail(taskId, marked && Boolean(taskId));
  const selected = taskId === task?.taskId && review ? reviewOption(review.reviewSequenceId, review.round) : undefined;
  const options = (taskQuery.data?.review.sequences ?? []).filter(sequence => sequence.status !== 'VOIDED')
    .flatMap(sequence => sequence.rounds.filter(round => round.dueDate != null).map(round => ({
      value: reviewOption(sequence.reviewSequenceId, round.round),
      label: sequence.baseBusinessDate + ' 开启 · 第 ' + round.round + ' 轮 · ' + showDate(round.dueDate!) + ' 到期',
    })));
  return <>
    <div className="day-review-mark-row">
      <label className="day-review-mark">
        <input type="checkbox" role="switch" value="yes" defaultChecked={Boolean(review)}
          disabled={!taskId} {...register('reviewMarked')} /> 标记为复习
      </label>
      {!taskId && <small className="muted">须先关联原任务</small>}
    </div>
    {marked && taskId && <>
      <label>复习序列与轮次
        <select required defaultValue={selected ?? ''} aria-invalid={!!formState.errors.reviewSequenceId}
          {...register('reviewSequenceId')}>
          <option value="" disabled>{taskQuery.isPending ? '正在读取复习序列…' : '请选择复习序列与轮次'}</option>
          {review && selected && !options.some(option => option.value === selected) &&
            <option value={selected}>第 {review.round} 轮 · {showDate(review.dueDate)} 到期</option>}
          {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      {taskQuery.isError && <p role="alert">{errorMessage(taskQuery.error)}
        <button type="button" className="day-link" onClick={() => void taskQuery.refetch()}>重新读取复习序列</button></p>}
      {taskQuery.isSuccess && options.length === 0 && !selected && <p className="muted">当前没有可关联的复习轮次。</p>}
    </>}
  </>;
}

type ActivityFields = Pick<DayFields, 'name' | 'activityTagId' | 'taskId' | 'reviewMarked' | 'reviewSequenceId'>;

function activityFields(activity: UnplannedActivityVO): ActivityFields {
  return {
    name: activity.name,
    activityTagId: activity.activityTag.activityTagId,
    taskId: activity.task?.taskId ?? '',
    reviewMarked: activity.review ? 'yes' : '',
    reviewSequenceId: activity.review ? reviewOption(activity.review.reviewSequenceId, activity.review.round) : '',
  };
}

function ActivityEditFields({ activity, tags, baseline }: { activity: UnplannedActivityVO; tags: ActivityTagVO[]; baseline: ActivityFields }) {
  const read = useLiveActivity(activity.unplannedActivityId);
  const current = read && 'unplannedActivityId' in read ? read : activity;
  useCleanFieldReadback(baseline, activity.version, current.version, activityFields(current));
  return <>
    <DayInput label="活动名称" name="name" required maxLength={activityNameMax} />
    <TagField tags={tags} value={current.activityTag.activityTagId} />
    <LinkedTaskField tags={tags} task={current.task ?? activity.task} />
    <ReviewLinkFields task={current.task ?? activity.task} review={current.review ?? activity.review} />
  </>;
}

export function createUnplannedForm(date: string, tags: ActivityTagVO[]): DayForm {
  return {
    title: '记录计划外活动', submitLabel: '保存', variant: 'activity-create',
    content: <>
      <DayInput label="活动名称" displayLabel="名称" name="name" required maxLength={activityNameMax} />
      <div className="day-temporal-fields">
        <TagField tags={tags} />
        <LinkedTaskField tags={tags} />
      </div>
      <ReviewLinkFields />
      <div className="day-temporal-fields">
        <TemporalInput label="开始" name="start" />
        <TemporalInput label="结束" name="end" />
      </div>
    </>,
    contentAfterFeedback: <>
      <DayTextarea label="备注（选填）" name="note" placeholder="未填写" maxLength={executionNoteMax} />
      <small className="muted">记录计划外活动不改变正式计划。</small>
    </>,
    ...executionCommand(api.createUnplannedActivity(date), data => {
      const note = data.note?.trim();
      return createUnplannedActivitySchema.parse({
        name: data.name?.trim(), activityTagId: data.activityTagId,
        taskId: data.taskId || undefined,
        review: selectedReview(data),
        ...(data.start || data.end ? { timeRange: readRange(data) } : {}),
        ...(note ? { note } : {}),
      });
    }, async body => {
      const day = await api.readExecutionDay(date);
      const candidates = day.unplannedActivities.filter(row => !row.voided && row.name === body.name
        && row.activityTag.activityTagId === body.activityTagId && row.task?.taskId === body.taskId
        && row.review?.reviewSequenceId === body.review?.reviewSequenceId && row.review?.round === body.review?.round
        && (row.note?.text ?? '') === (body.note ?? '')
        && (!body.timeRange || row.segments.some(segment => matchesSegmentRange(segment, body.timeRange!, day.day.zoneId))));
      return candidates.length ? `当前有 ${candidates.length} 条相符的活动记录。请核对现有记录。`
        : '当前未找到相符的计划外活动。';
    }),
  };
}

type ScheduleTimerOwner = {
  item?: never;
  activity?: UnplannedActivityVO;
  schedule: { name: string; activityTagId: string; range: TimeRange };
};

type ExecutionTarget = { id: string; version: number };

function scheduleActivitySession(date: string, schedule: ScheduleTimerOwner['schedule'], owner?: ExecutionTarget) {
  let current = owner;
  const workspace = getWorkspaceAdmission().workspace?.path;
  function checkWorkspace() {
    if (!workspace || getWorkspaceAdmission().workspace?.path !== workspace) throw new Error('请回到原规划空间继续操作。');
  }
  return {
    async observe() {
      const day = await api.readExecutionDay(date);
      return day.scheduleActivities?.find(activity => activity.activityTag.activityTagId === schedule.activityTagId
        && activity.scheduleTimeRange?.startAt === schedule.range.startAt && activity.scheduleTimeRange?.endAt === schedule.range.endAt);
    },
    async resolve() {
      checkWorkspace();
      if (!current) {
        const activity = await api.ensureScheduleActivity(date, {
          activityTagId: schedule.activityTagId, timeRange: schedule.range,
        });
        checkWorkspace();
        current = { id: activity.unplannedActivityId, version: activity.version };
      }
      return current;
    },
  };
}

function useExecutionNoteWorkspace(parts: readonly string[]) {
  const workspace = useDayWorkspace();
  const previousWorkspace = useRef(workspace);
  useLayoutEffect(() => { if (workspace) previousWorkspace.current = workspace; }, [workspace]);
  const retained = workspace ?? previousWorkspace.current;
  return { workspace, retained, draftKey: JSON.stringify([retained, ...parts]) };
}

type NoteSave = Parameters<typeof InlineNote>[0]['save'];

function executionNoteSave(run: (form: DayForm) => void,
  write: api.ExecutionWrite<ReturnType<typeof updatePlanItemExecutionSchema.parse>, unknown>,
  observe: (body: UpdatePlanItemExecutionDTO) => Promise<DayObservation>,
  schedule = false,
): NoteSave {
  return (text, baseVersion, handleProblem, afterSave, restoreFocus) => run({
    title: '编辑执行备注', submitLabel: '保存',
    ...(schedule ? { refreshAfterConflict: true } : {}),
    ...executionCommand(write, () => (schedule ? updateUnplannedActivitySchema : updatePlanItemExecutionSchema)
      .parse({ baseVersion, note: text || null }), observe),
    handleProblem, afterSave, restoreFocus,
  });
}

type TimerProps = (Owner & { schedule?: never } | ScheduleTimerOwner) & {
  date: string;
  dayRelation: BusinessDayVO['relation'];
  zone: string;
  running?: ExecutionSegmentVO;
  runningZone?: string;
  elapsed?: number;
  commandsDisabled: boolean;
  placement?: 'leading' | 'trailing';
  openForm: (form: DayForm) => void;
  run: (form: DayForm) => void;
};

function executionDependencyMessage(predecessors: TaskPredecessor[] = []) {
  return predecessors.length
    ? '等待前置任务 ' + describeTaskPredecessors(predecessors.map(({ task, status }) => ({ name: task.name, status })))
    : undefined;
}

export function TimerButtons({ item, activity, schedule, date, dayRelation, zone, running, runningZone, elapsed, commandsDisabled, placement, openForm, run }: TimerProps) {
  const primaryTimerButton = useRef<HTMLButtonElement>(null);
  const version = item?.execution.version ?? activity?.version;
  const ownerId = item?.planItemId ?? activity?.unplannedActivityId;
  const ownerType = item ? 'PLAN_ITEM' : 'UNPLANNED_ACTIVITY';
  const ownerRunning = running?.ownerType === ownerType && running.ownerId === ownerId;
  const actions = item?.allowedActions ?? activity?.allowedActions ?? (schedule ? ['START_TIMER'] : []);
  const blocked = item?.blockedActions ?? activity?.blockedActions ?? [];
  const resume = item?.execution.status === 'COMPLETED' || item?.execution.status === 'INCOMPLETE';
  const paused = item?.execution.timerPaused ?? activity?.timerPaused;
  const startBlock = blocked.find((entry) => entry.action === 'START_TIMER');
  const resumeRequired = startBlock?.reason === 'EXECUTION_NOT_RESUMED';
  const plannedRange = item?.timeRange ?? schedule?.range;
  const dependencies = item?.executionDependencies ?? activity?.executionDependencies;
  const stopping = actions.includes('STOP_TIMER') && ownerRunning;
  const outsideToday = !!activity && !schedule && dayRelation !== 'TODAY';
  const startBlockMessage = outsideToday ? '仅当天可计时'
    : startBlock?.reason === 'EXECUTION_DEPENDENCY_UNMET' ? executionDependencyMessage(dependencies)
    : startBlock?.reason === 'TASK_DELETED' ? '关联任务已删除'
    : resumeRequired ? '确认恢复后开始计时' : startBlock?.reason;
  function start() {
    if (!schedule && (version == null || !ownerId)) return;
    const owner = ownerId && version != null ? { id: ownerId, version } : undefined;
    const session = schedule && scheduleActivitySession(date, schedule, owner);
    const stop = running ? { stopRunningSegmentId: running.segmentId } : {};
    const resumePayload = resume ? { resumeExecution: true } : {};
    function timerAttempt({ id, version }: { id: string; version: number }) {
      const base = { baseVersion: version, ...stop };
      return item
        ? { endpoint: api.startPlanItemTimer(id), payload: startPlanItemTimerSchema.parse({ ...base, ...resumePayload }) }
        : { endpoint: api.startUnplannedActivityTimer(id), payload: startUnplannedActivityTimerSchema.parse(base) };
    }
    const previousStart = running && (runningZone ? displayBusinessTime(running.startedAt, runningZone) : running.startedAt);
    const form: DayForm = {
      title: running ? '暂停并开始' : resume ? '恢复执行并开始计时' : '开始计时',
      submitLabel: running ? '暂停并开始' : resume ? '恢复执行' : '开始计时',
      refreshAfterConflict: true,
      content: running ? <p>{`暂停「${running.ownerName}」从 ${previousStart} 开始的计时，并开始「${item?.title ?? schedule?.name ?? activity?.name}」`}
        {plannedRange && `（计划 ${displayRange(plannedRange, zone)}）`}的计时。{resume && '同时将此计划项恢复为进行中。'}</p>
        : resume ? <p>将「{item?.title}」恢复为进行中，并开始计时。</p> : undefined,
      submit: async () => {
        const target = session ? await session.resolve() : owner;
        if (!target) return;
        const { endpoint, payload } = timerAttempt(target);
        return endpoint.write(payload);
      },
      readResult: async () => {
        const day = await api.readExecutionDay(date);
        const ensured = session && await session.observe();
        const attemptedOwnerId = ensured?.unplannedActivityId ?? owner?.id;
        if (!attemptedOwnerId) return '当前未找到该作息活动。';
        const segment = day.runningTimer;
        if (segment?.ownerId === attemptedOwnerId && segment.ownerType === ownerType
          && segment.segmentId !== running?.segmentId && (segment.ownerBusinessDate ?? segment.businessDate) === date
          && await endedSegment(running?.segmentId, running)) return true;
        const current = item ? day.items.find(row => row.planItemId === attemptedOwnerId)?.execution
          : api.findActivity(day, attemptedOwnerId);
        const known = new Set((item?.execution.segments ?? activity?.segments ?? []).map(row => row.segmentId));
        const added = current?.segments.filter(row => !known.has(row.segmentId)) ?? [];
        return added.length ? `该承载对象当前有 ${added.length} 个此前未读到的执行时段。` : '当前未读到该承载对象的新计时。';
      },
    };
    if (running || resume) openForm(form);
    else run(form);
  }
  const review = item?.review ?? activity?.review;
  const requiresReview = item?.kind === 'REVIEW' || !!review;
  const canConfirmReview = actions.includes('CONFIRM_REVIEW_PASS');
  const task = item?.task ?? activity?.task;
  const canCompleteTask = !requiresReview && (item?.allowedActions.includes('COMPLETE_WITH_TASK') || activity?.allowedActions.includes('COMPLETE_TASK'));
  const result = item?.execution.status ?? activity?.executionResult;
  const confirmedReviewPass = actions.includes('UNDO_REVIEW_PASS') ||
    blocked.some(entry => entry.action === 'UNDO_REVIEW_PASS' && entry.reason === 'LATER_ROUND_PASSED');
  const visibleCompleted = !activity?.voided && (requiresReview ? confirmedReviewPass : result === 'COMPLETED');
  const canRecordResult = item ? item.allowedActions.includes('CHANGE_STATUS')
    : activity ? !activity.voided : !!schedule;

  function recordResult(completed: boolean) {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const title = primaryTimerButton.current?.closest('article')?.querySelector<HTMLElement>('.day-item-title');
    const owner = ownerId && version != null ? { id: ownerId, version } : undefined;
    const session = schedule && scheduleActivitySession(date, schedule, owner);
    const stopRunningSegmentId = ownerRunning ? running.segmentId : undefined;
    const reviewCarrier = owner && (item ? { planItemId: owner.id } : { unplannedActivityId: owner.id });
    let completion: CompletionBasis | undefined;
    let write: () => Promise<unknown>;
    let observe: () => Promise<DayObservation>;
    openForm({
      title: '记录本次结果', submitLabel: '确认', discardChangesOnCancel: true, refreshAfterConflict: true,
      restoreFocus: () => (trigger?.isConnected && trigger !== document.body ? trigger : title)?.focus({ preventScroll: true }),
      defaultValues: { executionResult: completed && (!requiresReview || canConfirmReview) ? 'COMPLETED' : 'INCOMPLETE' },
      content: <TimelineResultFields task={canCompleteTask ? task : undefined} review={review} reviewTaskId={task?.taskId}
        reviewCarrier={reviewCarrier} stopRunningSegmentId={stopRunningSegmentId} requiresReview={requiresReview}
        confirmReview={canConfirmReview} setCompletion={value => { completion = value; }} />,
      prepare: async (input) => {
        const result: 'COMPLETED' | 'INCOMPLETE' = input.executionResult === 'COMPLETED' ? 'COMPLETED' : 'INCOMPLETE';
        // 未有作息载体时，结果基于新载体的初始版本。ensure 只用于解析标识。
        const execution = { baseVersion: owner?.version ?? 0, stopRunningSegmentId };
        if (result === 'COMPLETED' && requiresReview) {
          if (!review || !task || !reviewCarrier || !canConfirmReview) throw new Error('本轮复习当前无法确认达标。');
          const detail = await readTaskDetail(task.taskId);
          const sequence = detail.review.sequences.find(row => row.reviewSequenceId === review.reviewSequenceId);
          if (!sequence) throw new Error('复习序列已更新，请刷新后重试。');
          const endpoint = confirmReviewPassWrite(review.reviewSequenceId, review.round);
          const body = { baseVersion: sequence.version, carrier: reviewCarrier, execution, additionalCoverage: reviewCoveragePayload(input.reviewCoverage) };
          write = () => endpoint.write(body);
          observe = async () => {
            const result = await observeReviewPass(task.taskId, review, reviewCarrier, body.additionalCoverage);
            if (result !== true) return result;
            return item ? observePlanStatus(date, owner!.id, 'COMPLETED', stopRunningSegmentId, running)
              : observeActivityResult(date, owner!.id, 'COMPLETED', stopRunningSegmentId, running);
          };
        } else if (item && owner) {
          const chosenCompletion = result === 'COMPLETED' ? completion : undefined;
          if (chosenCompletion) {
            const endpoint = api.completePlanItemWithTaskWrite(owner.id);
            const body = { ...execution, taskBaseVersion: chosenCompletion.baseVersion, taskPreviewBasis: chosenCompletion.impact.previewBasis };
            write = () => endpoint.write(body);
            observe = async () => {
              const result = await api.observePlanCompletion({ businessDate: date, itemId: owner.id, stopRunningSegmentId,
                stopBusinessDate: running?.ownerBusinessDate ?? running?.businessDate }, task?.taskId, chosenCompletion.impact);
              return result.reached || result.observation;
            };
          } else {
            const endpoint = api.executionStatusWrite(owner.id);
            const body = updateExecutionStatusSchema.parse({ ...execution, status: result });
            write = () => endpoint.write(body);
            observe = () => observePlanStatus(date, owner.id, result, stopRunningSegmentId, running);
          }
        } else {
          const chosenCompletion = result === 'COMPLETED' ? completion : undefined;
          function attempt(target: ExecutionTarget) {
            return {
              endpoint: api.recordActivityResult(target.id),
              body: recordActivityResultSchema.parse({
                ...execution, result, taskCompletion: chosenCompletion && {
                  baseVersion: chosenCompletion.baseVersion, previewBasis: chosenCompletion.impact.previewBasis,
                },
              }),
            };
          }
          write = async () => {
            const target = session ? await session.resolve() : owner;
            if (!target) throw new Error('无法读取当前活动。');
            const { endpoint, body } = attempt(target);
            return endpoint.write(body);
          };
          observe = async () => {
            const ensured = session && await session.observe();
            const attemptedOwnerId = ensured?.unplannedActivityId ?? owner?.id;
            return attemptedOwnerId ? observeActivityResult(date, attemptedOwnerId, result, stopRunningSegmentId, running,
              chosenCompletion ? task?.taskId : undefined) : false;
          };
        }
      },
      submit: () => write(),
      readResult: () => observe(),
    });
  }

  const showingMarker = placement === 'leading';
  const timelineEnd = placement === 'trailing' && (stopping || paused);
  if (placement === 'leading' && visibleCompleted) {
    return <span className="day-result-completed" role="img" aria-label="本次已完成"><Check aria-hidden size={16} /></span>;
  }
  if (showingMarker && !canRecordResult) return null;
  if (placement === 'trailing' && !stopping && (visibleCompleted
    || (result === 'INCOMPLETE' && item?.kind !== 'REVIEW'))) return null;
  if (!showingMarker && !timelineEnd && !actions.includes('START_TIMER') && !startBlock && !stopping) return null;
  const actionLabel = stopping ? '暂停计时' : resume ? '恢复执行' : paused ? '继续计时' : '开始计时';
  const startDisabled = outsideToday || (Boolean(startBlock) && !resumeRequired);
  const restriction = !stopping && startDisabled ? startBlockMessage : undefined;
  const plannedSeconds = schedule
    ? (Date.parse(schedule.range.endAt) - Date.parse(schedule.range.startAt)) / 1000 : (item?.plannedMinutes ?? 0) * 60;
  const label = showingMarker ? '记录本次结果' : actionLabel;
  const Icon = showingMarker ? Circle : stopping ? Pause : Play;
  const accessibleLabel = schedule ? `${label}（${schedule.name}，${displayTimelineRange(schedule.range, zone)}）` : label;
  const tooltip = showingMarker ? label : restriction ?? label;
  const endingLabel = schedule ? `结束本次（${schedule.name}，${displayTimelineRange(schedule.range, zone)}）` : '结束本次';
  return <div className="day-timer-actions">
    <Tooltip.Provider delayDuration={150} disableHoverableContent>
      <div className="day-timer-control" title={showingMarker ? undefined : restriction}>
        {!showingMarker && stopping && running && plannedSeconds > 0 && <TimerProgress plannedSeconds={plannedSeconds} elapsed={elapsed ?? 0} />}
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <Button ref={primaryTimerButton} type="button" variant="outline" className="day-timer-button" data-running={stopping && !showingMarker} data-result-marker={showingMarker || undefined}
              disabled={commandsDisabled || (!showingMarker && !stopping && startDisabled)}
              aria-label={accessibleLabel} aria-description={showingMarker ? undefined : restriction}
              onClick={showingMarker ? () => recordResult(true) : stopping && running ? () => run(stopTimerAction(running, true)) : start}>
              <Icon aria-hidden size={15} />
            </Button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content sideOffset={6} className="panel z-30 px-2 py-1 text-xs">{tooltip}</Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>
      {(timelineEnd || (!placement && stopping)) && <div className="day-timer-control">
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <Button type="button" variant="outline" className="day-timer-button" disabled={commandsDisabled}
              aria-label={timelineEnd ? endingLabel : '现在停止'} onClick={() => {
                if (timelineEnd) recordResult(false);
                else if (running) run({
                  ...stopTimerAction(running),
                  restoreFocus: () => primaryTimerButton.current?.focus({ preventScroll: true }),
                });
              }}>
              <Square aria-hidden size={15} />
            </Button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content sideOffset={6} className="panel z-30 px-2 py-1 text-xs">{timelineEnd ? '结束本次' : '现在停止'}</Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>}
    </Tooltip.Provider>
  </div>;
}

function TimerProgress({ plannedSeconds, elapsed }: { plannedSeconds: number; elapsed: number }) {
  const progress = Math.min(100, elapsed * 100 / plannedSeconds);
  const remaining = plannedSeconds - elapsed;
  return <svg className="day-timer-ring" data-overtime={remaining < 0} viewBox="0 0 44 44"
    role="progressbar" aria-label="执行时间进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}
    aria-valuetext={`已用 ${displayDuration(elapsed)} · ${remaining < 0 ? '超时' : '剩余'} ${displayDuration(Math.abs(remaining))}`}>
    <circle className="day-timer-ring-track" cx={22} cy={22} r={20} />
    <circle className="day-timer-ring-value" cx={22} cy={22} r={20} pathLength={100}
      strokeDasharray={100} strokeDashoffset={100 - progress} transform="rotate(-90 22 22)" />
  </svg>;
}

type ScheduleDetailsProps = Omit<TimerProps, 'item' | 'activity' | 'schedule'> & ScheduleTimerOwner & {
  draftId: string;
  headingRef?: Ref<HTMLHeadingElement>;
  close?: () => void;
  timerDisabled: boolean;
};

export function ScheduleActivityDetails({ schedule, activity, date, draftId, headingRef, close, timerDisabled,
  zone, running, runningZone, elapsed, dayRelation, commandsDisabled, openForm, run }: ScheduleDetailsProps) {
  const { workspace, retained: noteWorkspace, draftKey } = useExecutionNoteWorkspace(['SCHEDULE_ACTIVITY', date, draftId]);
  const noteId = useId();
  const editable = Boolean(noteWorkspace) && (!activity || activity.allowedActions.includes('EDIT')) && !activity?.note?.voided;
  const activeRunning = running?.ownerType === 'UNPLANNED_ACTIVITY' && running.ownerId === activity?.unplannedActivityId ? running : undefined;

  const saveNote: NoteSave = (...args) => {
    const session = scheduleActivitySession(date, schedule, activity && { id: activity.unplannedActivityId, version: activity.version });
    executionNoteSave(run, {
      write: async payload => api.updateUnplannedActivity((await session.resolve()).id).write(payload),
    }, async payload => {
      const current = await session.observe();
      return !!current && observeExecutionFields(date, current.unplannedActivityId, 'UNPLANNED_ACTIVITY', payload);
    }, true)(...args);
  };

  return <section className="panel day-selected-item day-compact-detail" data-day-plan="true">
    <header className="day-compact-heading">
      <h2 ref={headingRef} tabIndex={-1}>{schedule.name}</h2>
      {close && <Button variant="ghost" size="icon-sm" className="day-compact-close" type="button"
        aria-label="关闭详情" title="收起详情" onClick={close}><PanelRightClose aria-hidden /></Button>}
    </header>
    <div className="day-compact-body">
      <div className="day-compact-time">
        <span>{displayTimelineRange(schedule.range, zone)}</span>
        <TimerButtons activity={activity} schedule={schedule} date={date} zone={zone} running={running}
          runningZone={runningZone} elapsed={elapsed} dayRelation={dayRelation} commandsDisabled={timerDisabled} openForm={openForm} run={run} />
      </div>
      {activeRunning && <div className="day-row">
        <span>计时中{runningZone && ' · ' + displayBusinessTime(activeRunning.startedAt, runningZone) + ' 开始'}</span>
        <button type="button" className="day-link" disabled={timerDisabled || !runningZone}
          onClick={() => runningZone && openForm(stopTimerForm(activeRunning, runningZone))}>修正结束时刻</button>
      </div>}
      <div role="region" aria-label="备注" className="day-compact-note day-note">
        <div className="day-compact-note-heading">{editable ? <label htmlFor={noteId}>备注</label> : <span>备注</span>}</div>
        <div><InlineNote key={draftKey} draftKey={draftKey} note={activity?.note} version={activity?.version ?? 0}
          zone={zone} fieldId={noteId} editable={editable} disabled={commandsDisabled || !workspace} save={saveNote} /></div>
      </div>
      {activity && <RecordedExecution segments={activity.segments} actualSeconds={activity.actualSeconds} zone={zone} />}
    </div>
  </section>;
}

function ExecutionSegmentZone({ segment, zone, children }: {
  segment: ExecutionSegmentVO;
  zone: string;
  children: (segmentZone: string, dateLabel?: string) => ReactNode;
}) {
  const differentDate = Boolean(segment.ownerBusinessDate && segment.ownerBusinessDate !== segment.businessDate);
  const day = useGetDayPlan(segment.businessDate, { enabled: differentDate });
  if (differentDate && !day.data) return <span>{segment.businessDate}</span>;
  return children(differentDate ? day.data!.day.zoneId : zone, differentDate ? segment.businessDate : undefined);
}

function RecordedExecution({ segments, actualSeconds, zone }: { segments: ExecutionSegmentVO[]; actualSeconds: number | null; zone: string }) {
  const recorded = segments.filter(segment => segment.endedAt && !segment.voided);
  if (!recorded.length) return null;
  const actualDuration = actualSeconds == null ? '' :
    displayDuration(actualSeconds) + (actualSeconds >= 60 && actualSeconds % 60 ? ` ${actualSeconds % 60} 秒` : '');
  return <section className="day-compact-execution-summary" aria-label="实际耗时">
    <div><h3>实际耗时</h3><strong>{actualDuration}</strong></div>
    <ul aria-label="执行时段">{recorded.map(segment => <li key={segment.segmentId}>
      <ExecutionSegmentZone segment={segment} zone={zone}>{(segmentZone, dateLabel) => <>
        {dateLabel && dateLabel + ' · '}{displayTimelineRange({ startAt: segment.startedAt, endAt: segment.endedAt! }, segmentZone)}
      </>}</ExecutionSegmentZone>
    </li>)}</ul>
  </section>;
}

type DetailsProps = Owner & {
  refresh: () => Promise<unknown>;
  zone: string;
  tags: ActivityTagVO[];
  running?: ExecutionSegmentVO;
  commandsDisabled: boolean;
  openForm: (form: DayForm) => void;
  run: (form: DayForm) => void;
  future?: boolean;
  saved?: boolean;
  dayPlan?: boolean;
  taskTitle?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  close?: () => void;
  openTask?: () => void;
  reportActivityDeletion?: (title: string) => void;
  restoreActivityListFocus?: () => void;
  planActions?: { editTime: () => void; remove: () => void; disabled: boolean };
};

export function ExecutionDetails({ item, activity, zone, tags, running, commandsDisabled, openForm, run, refresh,
  future, saved, dayPlan, taskTitle, headingRef, close, openTask, planActions, reportActivityDeletion, restoreActivityListFocus }: DetailsProps) {
  const { date: routeDate = '' } = useParams({ strict: false });
  const date = activity?.businessDate ?? routeDate;
  const execution = item?.execution ?? activity!;
  const version = execution.version;
  const actions: readonly (DayPlanItemVO['allowedActions'][number] | UnplannedActivityVO['allowedActions'][number])[] =
    item?.allowedActions ?? activity?.allowedActions ?? [];
  const note = execution.note;
  const isVoid = !!activity?.voided;
  const id = item?.planItemId ?? activity!.unplannedActivityId;
  const ownerName = item?.title ?? activity!.name;
  const ownerType = item ? 'PLAN_ITEM' : 'UNPLANNED_ACTIVITY';
  const activeRunning = running?.ownerId === id && running.ownerType === ownerType ? running : undefined;
  const noteFact = api.noteFact(ownerType, id, version);
  const status = item?.execution.status;
  const executionRestrictionId = useId();
  const compactNoteId = useId();
  const executionPanelId = useId();
  const reasonTitleId = useId();
  const [showExecution, setShowExecution] = useState(false);
  const executionPanel = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const selectedMenuAction = useRef(false);
  function selectMenuAction(action: () => void) {
    selectedMenuAction.current = true;
    moreButton.current?.focus({ preventScroll: true });
    action();
  }
  const markInProgressBlock = item?.blockedActions.find(block => block.action === 'MARK_IN_PROGRESS');
  const timerStartBlock = (item?.blockedActions ?? activity?.blockedActions)?.find(block => block.action === 'START_TIMER');
  const executionRestriction = markInProgressBlock?.reason === 'TASK_DELETED' || timerStartBlock?.reason === 'TASK_DELETED'
    ? '关联任务已删除'
    : executionDependencyMessage(item?.executionDependencies ?? activity?.executionDependencies);
  const [completion, setCompletion] = useState<TaskCompletionAction>();
  const [noteDirty, setNoteDirty] = useState(false);
  const { workspace, retained: noteWorkspace, draftKey: noteDraftKey } = useExecutionNoteWorkspace([ownerType, id]);
  const { toast, showToast, dismissToast } = useDesignToast();
  const canEditNote = actions.includes('EDIT_NOTE') || (!item && actions.includes('EDIT'));
  const canAddSegment = actions.includes('ADD_SEGMENT');
  const canDelete = actions.includes('DELETE');
  const deleteBlock = item?.blockedActions.find(block => block.action === 'DELETE');
  const passBlockedDeletion = deleteBlock?.reason === 'HAS_EXECUTION_FACTS' &&
    (!deleteBlock.facts?.length || actions.includes('UNDO_REVIEW_PASS')
      || item?.blockedActions.some(block => block.action === 'UNDO_REVIEW_PASS'));
  const deleteReason = passBlockedDeletion ? '请先撤销达标，再删除计划项' : deleteBlock?.reason === 'HAS_EXECUTION_FACTS'
    ? deleteBlock.facts?.length === 1 && deleteBlock.facts.includes('NOTE')
      ? '已有执行事实（备注），不能删除' : '已有执行事实，不能删除'
    : deleteBlock?.reason === 'PLAN_LAYER_FROZEN' ? '业务日期已结束，计划层已冻结' : deleteBlock?.reason;
  const task = item?.task ?? activity?.task;
  const goalPath = task?.goalPath.join(' · ');
  const activityTag = item?.activityTag ?? activity!.activityTag;
  const executionWrite = item ? api.updatePlanItemExecution(id) : api.updateUnplannedActivity(id);

  function reportDeletion(message: string) {
    showToast({ kind: 'success', message });
  }

  const observeFields = (payload: UpdatePlanItemExecutionDTO) => observeExecutionFields(date, id, ownerType, payload);
  const editNote = executionNoteSave(run, executionWrite, observeFields);

  function noteAction() {
    const restore = note?.voided;
    run({
      title: restore ? '撤销备注作废' : '作废备注', submitLabel: restore ? '撤销作废' : '作废备注',
      submit: () => noteFact.setVoided(!restore, actionVersion(version)),
      readResult: async () => {
        const day = await api.readExecutionDay(date);
        const current = item ? day.items.find(row => row.planItemId === id)?.execution : api.findActivity(day, id);
        return current?.note?.voided === !restore;
      },
    });
  }

  const review = item?.review ?? activity?.review;
  const canConfirmReview = actions.includes('CONFIRM_REVIEW_PASS');
  const canUndoReview = actions.includes('UNDO_REVIEW_PASS');
  const laterRoundPassed = (item?.blockedActions ?? activity?.blockedActions)?.some(block =>
    block.action === 'UNDO_REVIEW_PASS' && block.reason === 'LATER_ROUND_PASSED');
  const activityPassBlocksVoid = activity?.blockedActions.some(block =>
    block.action === 'VOID' && block.reason === 'CARRIES_REVIEW_PASS');

  function reviewPassForm(undo = false) {
    if (!review || !task) return;
    const carrier = item ? { planItemId: item.planItemId } : { unplannedActivityId: id };
    let baseVersion: number | undefined;
    let undoAnchor: Awaited<ReturnType<typeof findReviewPassToUndo>>;
    const endpoint = confirmReviewPassWrite(review.reviewSequenceId, review.round);
    const payload = (input: DayFields) => ({
      baseVersion: baseVersion!, carrier, additionalCoverage: reviewCoveragePayload(input.reviewCoverage),
    });
    openForm({
      title: undo ? '撤销复习达标' : '确认复习达标', submitLabel: undo ? '确认撤销' : '确认达标',
      danger: undo,
      content: undo
        ? <p>撤销本次确认覆盖的各轮达标。确认历史和原执行记录仍可回看。</p>
        : <ReviewPassFields review={review} taskId={task.taskId} carrier={carrier} />,
      prepare: async () => {
        if (baseVersion !== undefined) return;
        const detail = await readTaskDetail(task.taskId);
        const sequence = detail.review.sequences.find(row => row.reviewSequenceId === review.reviewSequenceId);
        if (!sequence) throw new Error('复习序列已更新，请刷新后重试。');
        baseVersion = sequence.version;
        const row = sequence.rounds.find(row => row.round === review.round);
        if (undo && row) undoAnchor = await findReviewPassToUndo(task.taskId, review, carrier, row).catch(() => undefined);
      },
      submit: input => undo
        ? undoReviewPass(review.reviewSequenceId, review.round, baseVersion!)
        : endpoint.write(payload(input)),
      readResult: input => undo ? observeReviewUndo(task.taskId, carrier, undoAnchor)
        : observeReviewPass(task.taskId, review, carrier, payload(input).additionalCoverage),
      refreshAfterConflict: !undo,
      resolveConflict: undo ? async (problem) => {
        if (!problem.versionConflict) return false;
        baseVersion = undefined;
        undoAnchor = undefined;
        return true;
      } : undefined,
    });
  }

  function editActivity() {
    if (!activity) return;
    const baseline = activityFields(activity);
    let baseVersion = version;
    function resolveField(field: 'name' | 'activityTagId' | 'taskId', label: string) {
      return {
        label,
        display: (value: unknown) => {
          const raw = executionConflictValue(value);
          if (field === 'activityTagId') return tags.find(tag => tag.activityTagId === raw)?.name ?? raw;
          return raw || '未填写';
        },
        useCurrent: (value: unknown) => {
          baseline[field] = executionConflictValue(value);
          return { [field]: baseline[field] };
        },
      };
    }
    openForm({
      title: '编辑计划外活动', submitLabel: '保存',
      defaultValues: { ...baseline },
      content: <ActivityEditFields activity={activity} tags={tags} baseline={baseline} />,
      ...executionCommand(api.updateUnplannedActivity(id), data => {
        const review = selectedReview(data);
        const reviewChanged = (review ? reviewOption(review.reviewSequenceId, review.round) : '') !== baseline.reviewSequenceId;
        const name = data.name?.trim();
        const nameChanged = name !== baseline.name;
        const tagChanged = data.activityTagId !== baseline.activityTagId;
        const taskChanged = (data.taskId || '') !== baseline.taskId;
        if (!nameChanged && !tagChanged && !taskChanged && !reviewChanged) return null;
        return updateUnplannedActivitySchema.parse({
          baseVersion, name: nameChanged ? name : undefined,
          activityTagId: tagChanged ? data.activityTagId : undefined,
          taskId: taskChanged ? data.taskId || null : undefined,
          review: reviewChanged ? review ?? null : undefined,
        });
      }, async body => {
        const current = api.findActivity(await api.readExecutionDay(date), id);
        return !!current && (body.name === undefined || body.name === current.name)
          && (body.activityTagId === undefined || body.activityTagId === current.activityTag.activityTagId)
          && (body.taskId === undefined || body.taskId === (current.task?.taskId ?? null))
          && (body.review === undefined || (body.review?.reviewSequenceId === current.review?.reviewSequenceId
            && body.review?.round === current.review?.round));
      }),
      fieldResolution: {
        fields: {
          name: resolveField('name', '活动名称'), activityTagId: resolveField('activityTagId', '活动标签'), taskId: resolveField('taskId', '关联任务'),
          review: {
            label: '复习轮次',
            display: value => {
              const raw = executionConflictValue(value);
              return raw ? '第 ' + raw.split(':')[1] + ' 轮' : '未关联';
            },
            useCurrent: value => {
              baseline.reviewSequenceId = executionConflictValue(value);
              baseline.reviewMarked = baseline.reviewSequenceId ? 'yes' : '';
              return { reviewMarked: baseline.reviewMarked, reviewSequenceId: baseline.reviewSequenceId };
            },
          },
        },
        rebase: latestVersion => { baseVersion = latestVersion; },
      },
    });
  }

  function segmentEdit(segment?: ExecutionSegmentVO, segmentZone = zone) {
    let original = segment?.endedAt ? { startAt: segment.startedAt, endAt: segment.endedAt } : undefined;
    let baseVersion = segment?.version ?? version;
    const timeRange = (data: DayFields) => readRange(data, original, segmentZone);
    async function observeRange(body: { timeRange: ReturnType<typeof readRange> }) {
      if (segment) {
        const current = await api.readStoppedSegment(segment);
        return !!current && matchesSegmentRange(current, body.timeRange, segmentZone);
      }
      const day = await api.readExecutionDay(date);
      const current = item ? day.items.find(row => row.planItemId === id)?.execution : api.findActivity(day, id);
      const candidates = current?.segments.filter(row => matchesSegmentRange(row, body.timeRange, segmentZone)) ?? [];
      return candidates.length ? `当前有 ${candidates.length} 个相符的执行时段。请核对现有记录。` : '当前未找到相符的执行时段。';
    }
    const command = segment
      ? executionCommand(api.updateExecutionSegment(segment.segmentId), data =>
        original && data.start === formatLocal(original.startAt, segmentZone) && data.end === formatLocal(original.endAt, segmentZone)
          ? null : updateExecutionSegmentSchema.parse({ baseVersion, timeRange: timeRange(data) }), observeRange)
      : item
        ? executionCommand(api.createPlanItemExecutionSegment(id), data =>
          createPlanItemSegmentSchema.parse({ baseVersion, timeRange: timeRange(data) }), observeRange)
        : executionCommand(api.createUnplannedActivityExecutionSegment(id), data =>
          createUnplannedActivitySegmentSchema.parse({ timeRange: timeRange(data) }), observeRange);
    openForm({
      title: segment ? '修改执行时段' : '补录时段', submitLabel: '保存',
      content: <RangeFields start={segment ? formatLocal(segment.startedAt, segmentZone) : undefined}
        end={segment?.endedAt ? formatLocal(segment.endedAt, segmentZone) : undefined} />,
      ...command,
      fieldResolution: segment ? {
        fields: {
          timeRange: {
            label: '执行时段',
            display: value => {
              const interval = (value as { timeRange?: TimeRange } | null)?.timeRange;
              return interval ? displayRange(interval, segmentZone) : '未填写';
            },
            useCurrent: value => {
              const interval = (value as { timeRange?: TimeRange } | null)?.timeRange;
              if (!interval) return {};
              original = interval;
              return { start: formatLocal(interval.startAt, segmentZone), end: formatLocal(interval.endAt, segmentZone) };
            },
          },
        },
        rebase: latestVersion => { baseVersion = latestVersion; },
      } : undefined,
      resolveConflict: async problem => {
        if (!problem.versionConflict) return false;
        baseVersion = problem.versionConflict.currentVersion;
        return true;
      },
    });
  }

  function segmentAction(segment: ExecutionSegmentVO, segmentZone: string) {
    const restore = segment.voided;
    openForm({
      title: restore ? '撤销执行时段作废' : '作废执行时段', submitLabel: restore ? '确认撤销作废' : '确认作废',
      danger: !restore,
      content: <p>{ownerName} · {displayTime(segment.startedAt, segmentZone)}—{segment.endedAt ? displayTime(segment.endedAt, segmentZone) : '计时中'}</p>,
      submit: () => api.segmentFact(segment.segmentId, segment.version).setVoided(!restore, actionVersion(segment.version)),
      readResult: async () => (await api.readStoppedSegment(segment))?.voided === !restore,
    });
  }

  function deleteSegment(segment: ExecutionSegmentVO, segmentZone: string) {
    if (!segment.endedAt) return;
    const range = displayRange({ startAt: segment.startedAt, endAt: segment.endedAt }, segmentZone);
    const duration = displayDuration((Date.parse(segment.endedAt) - Date.parse(segment.startedAt)) / 1000);
    openForm(deleteExecutionFact(
      '永久删除执行时段？',
      <><div className="day-delete-fact"><span>执行时段</span>
        <p>{ownerName} · {showDate(segment.businessDate)} {range}（{duration}{segment.voided ? '，已作废' : ''}）</p></div>
        <p className="muted">删除该时段及其修改记录与目标归属，只保留不含被删内容的操作记录。
          {segment.voided ? '该时段已作废，实际耗时不变。' : '实际耗时与统计将重新计算。'}</p></>,
      api.segmentFact(segment.segmentId, segment.version).remove,
      () => reportDeletion('已永久删除执行时段 ' + range),
      segment.businessDate, 'EXECUTION_SEGMENT', segment.segmentId,
    ));
  }

  function deleteNote() {
    openForm(deleteExecutionFact(
      '永久删除备注？',
      <><div className="day-delete-fact"><span>备注</span><p>{note?.text}</p></div>
        <p className="muted">{item ? '只删除这条备注及其修改记录，计划项的其他记录不变。'
          : '只删除这条备注及其修改记录，活动的其他记录不变。'}只保留不含被删内容的操作记录。</p></>,
      noteFact.remove,
      () => reportDeletion('已永久删除备注'),
      date, item ? 'PLAN_ITEM_NOTE' : 'UNPLANNED_ACTIVITY_NOTE', id,
    ));
  }

  function activityAction() {
    openForm({
      title: isVoid ? '撤销活动作废' : '作废计划外活动', submitLabel: isVoid ? '确认撤销作废' : '确认作废',
      danger: !isVoid,
      content: <p>「{ownerName}」{isVoid ? '及随活动作废的时段将恢复。' : '及其有效时段将作废。'}</p>,
      submit: () => api.setActivityVoided(id, !isVoid, actionVersion(version)),
      readResult: async () => api.findActivity(await api.readExecutionDay(date), id)?.voided === !isVoid,
    });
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
      title: needsStop ? '停止计时并更新执行状态' : '更新执行状态',
      refreshAfterConflict: true,
      submitLabel: '确认', content: <p>将「{ownerName}」标为{statusLabels[next]}。{needsStop && '进行中的计时将同时结束。'}</p>,
      ...executionCommand(api.executionStatusWrite(id), () => updateExecutionStatusSchema.parse({
        baseVersion: version, status: next, ...(needsStop ? { stopRunningSegmentId: activeRunning.segmentId } : {}),
      }), body => observePlanStatus(date, id, next, body.stopRunningSegmentId, activeRunning)),
    };
    if (needsStop) openForm(form);
    else run(form);
  }

  const canEditDisposition = item ? actions.includes('EDIT_EXECUTION') : actions.includes('EDIT_DISPOSITION');
  const feedback = <div className="day-feedback-fields">
    {activity && !task ? <div className="day-detail-field"><span>处置意愿</span>
      <span className="day-feedback-hint">关联任务后才能记录处置意愿</span></div>
      : <DispositionField value={execution.disposition} source={execution.dispositionChange} zone={zone} run={run}
        disabled={commandsDisabled || !canEditDisposition}
        command={disposition => executionCommand(executionWrite,
          () => updatePlanItemExecutionSchema.parse({ disposition }), observeFields)} />}
  </div>;

  const reviewPassAction = canConfirmReview ? <button type="button" className="button-primary day-detail-action"
    disabled={commandsDisabled} onClick={() => reviewPassForm()}>确认复习达标</button>
    : canUndoReview ? <button type="button" className="day-link" disabled={commandsDisabled}
      onClick={() => reviewPassForm(true)}>撤销达标</button>
      : laterRoundPassed ? <p className="day-panel-note">后续轮次已达标，不能撤销本轮</p> : null;

  const noteEditable = Boolean(noteWorkspace) && canEditNote && !note?.voided;
  const noteField = <div role="region" aria-label="备注" className={dayPlan ? 'day-compact-note day-note' : 'day-detail-field day-note'}>
    {dayPlan ? <div className="day-compact-note-heading">
      {noteEditable ? <label htmlFor={compactNoteId}>备注</label> : <span>备注</span>}
    </div> : <span>备注</span>}
    <div>
      <InlineNote key={noteDraftKey} draftKey={noteDraftKey} note={note} version={version} zone={zone}
        fieldId={dayPlan ? compactNoteId : undefined} editable={noteEditable} disabled={commandsDisabled || !workspace}
        save={editNote} setDirty={setNoteDirty} />
      {note && !isVoid && <details className="day-note-actions">
        <summary className="day-item-icon" aria-label="备注操作"><Ellipsis aria-hidden size={16} /></summary>
        <div className="day-actions">
          <button type="button" className="day-link" disabled={commandsDisabled} onClick={noteAction}>{note.voided ? '撤销备注作废' : '作废备注'}</button>
          <button type="button" className="day-link day-delete-action" disabled={commandsDisabled}
            onClick={deleteNote}>永久删除</button>
        </div>
      </details>}
    </div>
  </div>;
  const executionDetails = <>
    {activity && <section className="day-detail-section" aria-label="活动信息">
      <h3>活动信息</h3>
      <div className="day-detail-field"><span>关联任务</span>{task
        ? <div className="day-actions">
          <Link className="day-task-link" to="/tasks/$taskId" params={{ taskId: task.taskId }}>{task.name}</Link>
          {activity.allowedActions.includes('COMPLETE_TASK') && <button type="button" className="day-link"
            disabled={commandsDisabled} onClick={() => setCompletion({ taskId: task.taskId, taskName: task.name })}>确认任务完成</button>}
        </div>
        : <span className="muted">未关联任务</span>}
      </div>
      <p className="day-panel-note">不改变正式计划；关联任务后投入仍计入计划外实际投入。</p>
      {actions.includes('EDIT') && <button type="button" className="day-link day-detail-action day-activity-edit"
        aria-label="编辑活动" disabled={commandsDisabled} onClick={editActivity}>编辑名称、标签与关联任务</button>}
      {activity.review && <section className="day-review-scope" data-passed={Boolean(activity.review.passedAt)} aria-label="复习范围与完成标准">
        <h3>复习范围与完成标准</h3>
        <dl className="day-review-requirements">
          <dt>锁定范围（原任务「{activity.review.sourceTaskName}」）</dt>
          <dd>{activity.review.lockedScope || '未填写'}</dd>
          <dt>完成标准</dt>
          <dd>{activity.review.completionCriteria || '未填写'}</dd>
        </dl>
        <p className="day-review-due">第 {activity.review.round} 轮 · {showDate(activity.review.dueDate)} 到期</p>
        {activity.review.passedAt ? <>
          <div className="day-row day-review-passed-row">
            <span className="day-review-passed"><CircleCheck size={15} aria-hidden />
              第 {activity.review.round} 轮已于 {displayBusinessTime(activity.review.passedAt, zone)} 确认达标
            </span>
            {reviewPassAction}
          </div>
          {canUndoReview && <p className="day-panel-note day-review-undo-hint">只能撤销该复习序列最近一次达标。之后的轮次已达标时，不能撤销这一轮。</p>}
        </> : null}
      </section>}
    </section>}
    {item?.review && <ReviewRoundDetails review={item.review} zone={zone} action={reviewPassAction} />}
    {activity && !activity.review?.passedAt && reviewPassAction && <div className="day-actions">{reviewPassAction}</div>}
    <section className="day-detail-section" aria-label="执行概况">
      <h3>执行概况</h3>
      {future && <p className="day-future-notice"><Info size={16} aria-hidden />
        补录时段和执行反馈将在该业务日期开放。
      </p>}
      {status && <div className="day-detail-field">
        <span>执行状态</span><StatusControl status={status}
          disabled={commandsDisabled || !actions.includes('CHANGE_STATUS')} change={changeStatus}
          inProgressBlocked={!!markInProgressBlock} describedBy={executionRestriction ? executionRestrictionId : undefined} />
      </div>}
      {executionRestriction && <p id={executionRestrictionId} className="day-panel-note">{executionRestriction}</p>}
      <div className="day-actual-summary">
        <div>
          <span className="day-panel-note">实际耗时</span>
          <strong data-unrecorded={execution.actualSeconds == null}>
            {isVoid ? '不计入' : execution.actualSeconds == null ? '未记录'
              : displayDuration(execution.actualSeconds).replace(/(小时 \d+)分钟$/, '$1分')}
          </strong>
          {activity && !isVoid && <span className="day-panel-note">计入计划外实际投入</span>}
        </div>
      </div>
      {execution.estimatedProgress != null && <div className="day-detail-field">
        <span>旧版估计进度</span><span>{execution.estimatedProgress}%</span>
      </div>}
      {execution.executionPosition != null && <div className="day-detail-field">
        <span>旧版执行位置</span><span className="day-feedback-value">{execution.executionPosition}</span>
      </div>}
      {execution.issue != null && <div className="day-detail-field">
        <span>旧版问题</span><span className="day-feedback-value">{execution.issue}</span>
      </div>}
      <div className="day-detail-field day-execution-times">
        <span>执行时段</span>
        <div>
          {!execution.segments.length && <p className="muted">暂无执行时段</p>}
          {execution.segments.map((segment) => <ExecutionSegmentZone key={segment.segmentId} segment={segment} zone={zone}>{(segmentZone, dateLabel) =>
            <div className="day-row day-segment">
            <span className={segment.voided ? 'day-voided' : undefined}>
              {dateLabel && dateLabel + ' · '}{segment.endedAt ? displayRange({ startAt: segment.startedAt, endAt: segment.endedAt }, segmentZone)
                : `${displayTime(segment.startedAt, segmentZone)}—计时中`}
            </span>
            {segment.endedAt && <span className="muted">{displayDuration(
              (new Date(segment.endedAt).getTime() - new Date(segment.startedAt).getTime()) / 1000,
            ).replace(/(小时 \d+)分钟$/, '$1分')}</span>}
            {segment.voided && <span className="day-badge">{segment.voidSource === 'ACTIVITY' ? '随活动作废' : '已作废'}</span>}
            {segment.endedAt && !isVoid && <details>
              <summary className="day-item-icon" aria-label="执行时段操作"><Ellipsis aria-hidden size={16} /></summary>
              <div className="day-actions">
                {!segment.voided && <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => segmentEdit(segment, segmentZone)}>修改时段</button>}
                <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => segmentAction(segment, segmentZone)}>
                  {segment.voided ? '撤销作废' : '作废时段'}
                </button>
                <button type="button" className="day-link day-delete-action" disabled={commandsDisabled}
                  onClick={() => deleteSegment(segment, segmentZone)}>永久删除</button>
              </div>
            </details>}
            {segment.state === 'RUNNING' && <button type="button" className="day-link" disabled={commandsDisabled}
              onClick={() => openForm(stopTimerForm(segment, segmentZone))}>修正结束时刻</button>}
          </div>}</ExecutionSegmentZone>)}
          {canAddSegment && <button type="button" className="day-link day-detail-action"
            disabled={commandsDisabled} onClick={() => segmentEdit()}>补录时段</button>}
        </div>
      </div>
    </section>
    <section className="day-detail-section" aria-label="执行反馈">
      <h3>执行反馈</h3>
      {item && item.kind !== 'LIFE' && <QuickFeedback date={date} item={item} commandsDisabled={commandsDisabled} openForm={openForm} run={run} reportDeletion={reportDeletion} />}
      {item && item.kind !== 'LIFE' && <details className="day-feedback-extra">
        <summary><span className="day-feedback-closed">处置意愿</span>
          <span className="day-feedback-open">收起反馈详情</span><ChevronDown size={16} aria-hidden /></summary>
        {feedback}
      </details>}
      {activity && feedback}
      {!dayPlan && noteField}
    </section>
    {activity && (actions.includes('VOID') || actions.includes('RESTORE') || activityPassBlocksVoid) && <section className="day-detail-section">
      {(actions.includes('VOID') || actions.includes('RESTORE')) && <button type="button" className="day-link day-detail-action" disabled={commandsDisabled}
        onClick={activityAction}>{isVoid ? '撤销活动作废' : '作废活动'}</button>}
      {canDelete && reportActivityDeletion && <UnplannedActivityDeletion activity={activity} disabled={commandsDisabled} refresh={refresh}
        restoreFocus={restoreActivityListFocus}
        onDeleted={name => reportActivityDeletion('已永久删除计划外活动「' + name + '」')} />}
      {activityPassBlocksVoid && <div>
        <button className="day-link" type="button" disabled>作废活动</button>
        <p className="day-panel-note">请先撤销达标，再作废活动</p>
      </div>}
    </section>}
  </>;
  const completionDialog = completion && <TaskCompletionDialog action={completion} close={() => setCompletion(undefined)} refresh={refresh} />;
  const feedbackToast = <DesignToast toast={toast} dismiss={dismissToast} />;

  if (dayPlan) {
    const recorded = execution.segments.flatMap(segment =>
      segment.endedAt && !segment.voided ? [{
        id: segment.segmentId, startAt: segment.startedAt, endAt: segment.endedAt,
      }] : []);
    const range = item?.timeRange ?? (recorded.length === 1 ? recorded[0] : undefined);
    return <section className="panel day-selected-item day-compact-detail" data-kind={item?.kind} data-day-plan="true">
      {completionDialog}
      <header className="day-compact-heading">
        <div>
          <h2 ref={headingRef} tabIndex={-1} className={isVoid ? 'day-voided' : undefined}>{taskTitle ?? ownerName}</h2>
          {goalPath && <span className="day-detail-goal">{goalPath}</span>}
        </div>
        {close && <Button variant="ghost" size="icon-sm" className="day-compact-close" type="button"
          aria-label="关闭详情" title="收起详情" onClick={close}><PanelRightClose aria-hidden /></Button>}
      </header>
      <div className="day-compact-body">
        {range && <div className="day-compact-time">
          <span>{displayTimelineRange(range, zone)}
            {item && <span className="day-compact-duration">{item.plannedMinutes} 分钟</span>}
          </span>
          {item && planActions && actions.includes('EDIT_TIME_RANGE') && <Button variant="ghost" size="sm" type="button"
            aria-label="修改计划时段" disabled={commandsDisabled || planActions.disabled} onClick={planActions.editTime}>修改时段</Button>}
        </div>}
        {item && <PlanWorkArrangement item={item} zone={zone} />}
        {noteField}
        <RecordedExecution segments={execution.segments} actualSeconds={execution.actualSeconds} zone={zone} />
        <footer className="day-compact-actions">
          {item?.aiReason && <Popover.Root>
            <Popover.Trigger asChild>
              <Button type="button" variant="outline" size="sm" className="day-compact-reason">AI安排</Button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content className="day-compact-reason-popup" sideOffset={6} align="start" collisionPadding={12}
                aria-labelledby={reasonTitleId}>
                <div className="day-row">
                  <h2 id={reasonTitleId}>AI 安排理由</h2>
                  <Popover.Close asChild><Button variant="ghost" type="button">关闭</Button></Popover.Close>
                </div>
                <p tabIndex={0}>{item.aiReason}</p>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>}
          <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) selectedMenuAction.current = false; }}>
            <DropdownMenu.Trigger asChild>
              <Button ref={moreButton} type="button" variant="ghost" size="icon-sm" className="day-compact-more" aria-label="更多操作">
                <Ellipsis aria-hidden />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="list-menu day-compact-menu" align="end" sideOffset={4}
                onPointerDownOutside={ignoreTriggerPointerOutside(moreButton)}
                onCloseAutoFocus={event => {
                  if (selectedMenuAction.current) event.preventDefault();
                  selectedMenuAction.current = false;
                }}>
                <DropdownMenu.Group>
                  {openTask && <DropdownMenu.Item className="list-menu-item" onSelect={() => selectMenuAction(openTask)}>
                    打开任务详情
                  </DropdownMenu.Item>}
                  <DropdownMenu.Item className="list-menu-item" aria-controls={showExecution ? executionPanelId : undefined}
                    onSelect={() => selectMenuAction(() => {
                      setShowExecution(!showExecution);
                      if (!showExecution) requestAnimationFrame(() => executionPanel.current?.focus());
                    })}>
                    {showExecution ? '收起执行记录' : '查看执行记录'}
                  </DropdownMenu.Item>
                  {planActions && canDelete && <DropdownMenu.Item className="list-menu-item day-delete-action"
                    disabled={commandsDisabled || planActions.disabled}
                    onSelect={() => selectMenuAction(planActions.remove)}>删除计划项</DropdownMenu.Item>}
                </DropdownMenu.Group>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </footer>
        {showExecution && <div ref={executionPanel} tabIndex={-1} id={executionPanelId} className="day-compact-execution"
          role="region" aria-label="执行记录">
          {item?.kind === 'LIFE' && <p className="muted day-life-note">
            生活计划项可选记录：「未开始」不视为未完成，复盘不强制处置。
          </p>}
          {executionDetails}
          {deleteReason && <p className="day-panel-note">{deleteReason}</p>}
        </div>}
      </div>
      {feedbackToast}
    </section>;
  }

  return <section className="panel day-selected-item" data-kind={item?.kind}>
    {completionDialog}
    <header className="day-detail-heading">
      <div className="day-row day-selected-heading">
        <h2 className={isVoid ? 'day-voided' : undefined}>{taskTitle ?? (item?.task
          ? <Link to="/tasks/$taskId" params={{ taskId: item.task.taskId }} className="day-task-link">{ownerName}</Link>
          : ownerName)}</h2>
        {saved && !noteDirty && <span className="day-panel-note day-saved"><CircleCheck size={14} aria-hidden />已保存</span>}
      </div>
      <div className="day-item-context">
        {activity && <span>计划外活动</span>}
        {item?.review && <span>复习 · 第 {item.review.round} 轮</span>}
        {activity?.review && <span>复习 · 第 {activity.review.round} 轮</span>}
        {item && goalPath && <span>{goalPath}</span>}
        <span className="day-panel-note day-detail-tag"
          data-tone={(activityTag.colorKey ?? activityTag.builtinCode)?.toLowerCase()}>{activityTag.name}</span>
      </div>
      {item?.kind === 'LIFE' && <p className="muted day-life-note">
        生活计划项可选记录：「未开始」不视为未完成，复盘不强制处置。
      </p>}
    </header>
    {executionDetails}
    {item && <section className="day-detail-section">
      <h3>计划安排</h3>
      <div className="day-detail-field"><span>时段</span><div className="day-row day-plan-time">
        <span>{displayRange(item.timeRange, zone)} · {displayDuration(item.plannedMinutes * 60)}</span>
        {planActions && actions.includes('EDIT_TIME_RANGE') && <button type="button" className="day-item-icon"
          aria-label="修改计划时段" title="修改计划时段" disabled={commandsDisabled || planActions.disabled} onClick={planActions.editTime}><Pencil size={16} aria-hidden /></button>}
      </div></div>
      <PlanWorkArrangement item={item} zone={zone} />
      {planActions && (canDelete || deleteBlock) && <div className="day-row">
        <button type="button" className="day-link day-detail-action" disabled={commandsDisabled || planActions.disabled || !canDelete}
          onClick={planActions.remove}>删除计划项</button>
        {deleteReason && <span className="day-panel-note">{deleteReason}</span>}
      </div>}
    </section>}
    {item?.aiReason && <section className="day-detail-section day-item-reason">
      <h3>AI 安排理由</h3><p>{item.aiReason}</p>
    </section>}
    {feedbackToast}
  </section>;
}

function StatusControl({ status, disabled, change, inProgressBlocked, describedBy }: {
  status: ExecutionStatus;
  disabled: boolean;
  change: (status: ExecutionStatus) => void;
  inProgressBlocked: boolean;
  describedBy?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const selectedStatus = useRef(false);
  return <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) selectedStatus.current = false; }}>
    <DropdownMenu.Trigger ref={trigger} className="button-secondary day-status-control" disabled={disabled}
      aria-label="执行状态" aria-describedby={describedBy}>
      <span className="day-item-status" data-status={status}>{statusLabels[status]}</span>
      <ChevronDown size={14} aria-hidden />
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content className="day-status-options" align="start" sideOffset={4}
        onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}
        onCloseAutoFocus={event => {
          if (selectedStatus.current) event.preventDefault();
          selectedStatus.current = false;
        }}>
        <DropdownMenu.RadioGroup value={status}>
          {(Object.keys(statusLabels) as ExecutionStatus[]).map(value => <DropdownMenu.RadioItem key={value} value={value}
            className="day-item-status" data-status={value} disabled={value === 'IN_PROGRESS' && inProgressBlocked}
            onSelect={() => {
              selectedStatus.current = true;
              trigger.current?.focus({ preventScroll: true });
              change(value);
            }}>
            {statusLabels[value]}
          </DropdownMenu.RadioItem>)}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>;
}

type NoteSource = NonNullable<NonNullable<Problem['versionConflict']>['fields'][number]['lastChange']>;
type NoteBaseline = { text: string; version: number; source?: NoteSource };
type NoteDraft = { value: string; base: NoteBaseline };
type NoteSelection = Pick<HTMLTextAreaElement, 'selectionStart' | 'selectionEnd' | 'selectionDirection'>;
const noteDrafts = new Map<string, { draft: NoteDraft; rejected?: NoteBaseline; selection?: NoteSelection }>();

function InlineNote({ note, version, zone, draftKey, fieldId, editable, disabled, save, setDirty }: {
  note?: { text: string; voided: boolean };
  version: number;
  zone: string;
  draftKey: string;
  fieldId?: string;
  editable: boolean;
  disabled: boolean;
  save: (value: string, baseVersion: number, handleProblem: NonNullable<DayForm['handleProblem']>, afterSave: () => void, restoreFocus: () => void) => void;
  setDirty?: (dirty: boolean) => void;
}) {
  const [saved] = useState(() => noteDrafts.get(draftKey));
  const [draft, setDraft] = useState(saved?.draft);
  const [rejected, setRejected] = useState(saved?.rejected);
  const [confirmed, setConfirmed] = useState<NoteBaseline>();
  const restoreSelection = useRef(saved?.selection);
  const selection = useRef(saved?.selection);
  const field = useRef<HTMLTextAreaElement>(null);
  const hint = useId();
  const liveText = note?.text ?? '';
  const current: NoteBaseline = rejected && rejected.version >= version ? rejected
    : { text: liveText, version, source: rejected?.text === liveText ? rejected.source : undefined };
  const changed = Boolean(draft && draft.value.trim() !== draft.base.text);
  const conflict = changed && draft && current.version > draft.base.version && (rejected?.version === current.version || current.text !== draft.base.text);

  useLayoutEffect(() => {
    setDirty?.(changed);
    if (draft && changed) noteDrafts.set(draftKey, { draft, rejected, selection: selection.current });
    else noteDrafts.delete(draftKey);
  }, [changed, draft, draftKey, rejected, setDirty]);
  useLayoutEffect(() => {
    const target = field.current;
    const previous = restoreSelection.current;
    if (!target || !previous || disabled) return;
    restoreSelection.current = undefined;
    if (document.activeElement !== document.body) return;
    target.focus({ preventScroll: true });
    target.setSelectionRange(previous.selectionStart, previous.selectionEnd, previous.selectionDirection);
  }, [disabled]);

  function rememberSelection(target: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd, selectionDirection } = target;
    selection.current = { selectionStart, selectionEnd, selectionDirection };
    const savedDraft = noteDrafts.get(draftKey);
    if (savedDraft) savedDraft.selection = selection.current;
  }

  function useCurrent() {
    field.current?.focus({ preventScroll: true });
    setDraft(undefined);
  }

  function handleProblem(problem: Problem) {
    const result = problem.versionConflict;
    const entry = result?.fields.find(({ field: name }) => name === 'note');
    if (!result || !entry) return false;
    const value = entry.currentValue as { text?: string } | null;
    setRejected({ version: result.currentVersion, text: value?.text ?? '', source: entry.lastChange });
    return true;
  }

  if (!editable && !changed) return <p className="day-note-text">
    <span className={note?.voided ? 'day-voided' : undefined}>{note?.text || '未填写'}</span>
    {note?.voided && <span className="day-badge">已作废</span>}
  </p>;

  return <form className="day-inline-note" onSubmit={event => {
    event.preventDefault();
    if (draft && changed && !conflict && editable && !disabled) {
      save(draft.value.trim(), draft.base.version, handleProblem, () => {
        if (noteDrafts.get(draftKey)?.draft === draft) noteDrafts.delete(draftKey);
        setDraft(latest => latest === draft ? undefined : latest);
        setRejected(undefined);
        setConfirmed({ text: draft.value.trim(), version: current.version });
      }, () => field.current?.focus({ preventScroll: true }));
    }
  }}>
    <textarea id={fieldId} ref={field} aria-label="备注" placeholder={fieldId ? undefined : '未填写'} maxLength={executionNoteMax}
      aria-describedby={conflict || !editable ? hint : undefined} readOnly={!editable}
      value={draft?.value ?? (confirmed && current.version <= confirmed.version ? confirmed.text : current.text)}
      onSelect={event => rememberSelection(event.currentTarget)} onKeyUp={event => rememberSelection(event.currentTarget)} onBlur={() => {
        selection.current = undefined;
        const savedDraft = noteDrafts.get(draftKey);
        if (savedDraft) savedDraft.selection = undefined;
      }} onChange={event => {
        const value = event.currentTarget.value;
        rememberSelection(event.currentTarget);
        setDraft(previous => value === current.text && (!previous || previous.base.version === current.version)
          ? undefined : { value, base: previous?.base ?? current });
      }} />
    {!editable && <p id={hint} role="status" className="day-panel-note">{note?.voided ? '当前备注已作废。恢复后可以继续保存。' : '当前记录不可编辑。'}</p>}
    {conflict && editable && <div className="day-alert" id={hint} role="status">
      <p>备注已更新，请核对当前值和你的修改。</p>
      <p>当前值</p><p className="day-note-text">{current.text || '未填写'}</p>
      {current.source && <p>{displayBusinessTime(current.source.changedAt, zone)} · {current.source.channel === 'WEB' ? 'Web' : current.source.clientLabel ?? current.source.channel}</p>}
      <div className="day-actions">
        <button type="button" className="button-secondary" onClick={useCurrent}>使用当前值</button>
        <button type="button" className="button-secondary" onClick={() => {
          field.current?.focus({ preventScroll: true });
          setDraft({ value: draft.value, base: current });
        }}>保留我的修改</button>
      </div>
    </div>}
    {changed && !conflict && <button type="submit" className="button-secondary day-detail-action" disabled={disabled || !editable}>保存备注</button>}
  </form>;
}

function QuickFeedback({ date, item, commandsDisabled, openForm, run, reportDeletion }: {
  date: string;
  item: DayPlanItemVO;
  commandsDisabled: boolean;
  openForm: (form: DayForm) => void;
  run: (form: DayForm) => void;
  reportDeletion: (title: string) => void;
}) {
  const feedback = item.execution.quickFeedback;
  const available = item.allowedActions.includes('ADD_QUICK_FEEDBACK');

  async function readFeedback() {
    const day = await api.readExecutionDay(date);
    return day.items.find(row => row.planItemId === item.planItemId)?.execution.quickFeedback ?? [];
  }

  function setVoided(row: QuickFeedbackVO, voided: boolean) {
    run({
      title: voided ? '作废快捷反馈' : '撤销反馈作废', submitLabel: voided ? '作废' : '撤销作废',
      refreshAfterConflict: true,
      ...executionCommand(api.setQuickFeedbackVoided(row.quickFeedbackId, voided), () => actionVersion(row.version),
        async () => (await readFeedback()).find(entry => entry.quickFeedbackId === row.quickFeedbackId)?.voided === voided),
    });
  }

  function deleteFeedback(row: QuickFeedbackVO) {
    const label = quickFeedbackLabels[row.kind];
    openForm(deleteExecutionFact(
      `永久删除快捷反馈「${label}」？`,
      <>
        {(row.reconsiderDate || row.reasonableMinutes != null) && <div className="day-delete-fact">
          <span>附加信息</span>
          <p>{row.reconsiderDate ? '重新考虑日期 ' + showDate(row.reconsiderDate) : `合理时长 ${row.reasonableMinutes} 分钟`}</p>
        </div>}
        <p className="muted">删除这条已作废的反馈及其附加信息，只保留不含被删内容的操作记录。</p>
      </>,
      () => api.deleteQuickFeedback(row.quickFeedbackId, row.version),
      () => reportDeletion(`已永久删除快捷反馈「${label}」`),
      date, 'QUICK_FEEDBACK', row.quickFeedbackId,
    ));
  }

  function toggle(kind: QuickFeedbackKind, active?: QuickFeedbackVO) {
    if (active) {
      setVoided(active, true);
      return;
    }
    const opposite = kind === 'TIME_SHORT' ? 'TIME_LONG' : kind === 'TIME_LONG' ? 'TIME_SHORT' : null;
    const previous = feedback.find(row => !row.voided && row.kind === opposite);
    const label = quickFeedbackLabels[kind];
    const form: DayForm = {
      title: previous ? '替换快捷反馈' : '添加快捷反馈',
      submitLabel: previous ? '确认替换' : '添加',
      refreshAfterConflict: true,
      content: previous ? <p>「{quickFeedbackLabels[previous.kind]}」与「{label}」不能同时有效。是否作废原反馈并记录「{label}」？</p> : undefined,
      ...executionCommand(api.createQuickFeedback(item.planItemId), () => createQuickFeedbackSchema.parse({
        kind, replaces: previous ? { quickFeedbackId: previous.quickFeedbackId, baseVersion: previous.version } : undefined,
      }), async () => {
        const current = await readFeedback();
        return current.some(row => !row.voided && row.kind === kind)
          && (!previous || current.some(row => row.quickFeedbackId === previous.quickFeedbackId && row.voided));
      }),
    };
    if (previous) openForm(form);
    else run(form);
  }

  function edit(row: QuickFeedbackVO) {
    const minutes = row.kind === 'TIME_LONG';
    openForm({
      title: '快捷反馈附加信息', submitLabel: '保存', refreshAfterConflict: true,
      content: minutes
        ? <DayInput label="合理时长（分钟）" name="reasonableMinutes" type="number" min={1} defaultValue={row.reasonableMinutes ?? undefined} />
        : <DayInput label="重新考虑日期" name="reconsiderDate" type="date" defaultValue={row.reconsiderDate ?? undefined} />,
      ...executionCommand(api.updateQuickFeedback(row.quickFeedbackId), data => updateQuickFeedbackSchema.parse({
        baseVersion: row.version,
        ...(minutes ? { reasonableMinutes: data.reasonableMinutes ? Number(data.reasonableMinutes) : null }
          : { reconsiderDate: data.reconsiderDate || null }),
      }), async body => {
        const latest = (await readFeedback()).find(entry => entry.quickFeedbackId === row.quickFeedbackId);
        return !!latest && (minutes ? body.reasonableMinutes === latest.reasonableMinutes : body.reconsiderDate === latest.reconsiderDate);
      }),
    });
  }

  return <div className="day-detail-field day-quick-feedback">
    <span>快捷反馈</span>
    <div>
      <div className="day-actions">
        {(Object.keys(quickFeedbackLabels) as QuickFeedbackKind[]).map(kind => {
          const active = feedback.find(row => !row.voided && row.kind === kind);
          return <div key={kind}>
            <button type="button" className="day-feedback-chip" aria-pressed={!!active} disabled={commandsDisabled || !available}
              onClick={() => toggle(kind, active)}>{active && <Check size={14} aria-hidden />}{quickFeedbackLabels[kind]}</button>
            {active && kind !== 'TIME_SHORT' && <button type="button" className="day-link"
              disabled={commandsDisabled || !available} onClick={() => edit(active)}>{active.reasonableMinutes != null
                ? `${active.reasonableMinutes} 分钟` : active.reconsiderDate || '附加信息'}</button>}
          </div>;
        })}
      </div>
      {feedback.filter(row => row.voided).map(row => <div className="day-row" key={row.quickFeedbackId}>
        <span className="day-voided">{quickFeedbackLabels[row.kind]}</span>
        <span className="day-badge">已作废</span>
        <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => setVoided(row, false)}>撤销作废</button>
        <button type="button" className="day-link day-delete-action" disabled={commandsDisabled}
          onClick={() => deleteFeedback(row)}>永久删除</button>
      </div>)}
    </div>
  </div>;
}
