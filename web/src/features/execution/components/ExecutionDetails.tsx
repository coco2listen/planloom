import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { Ellipsis, Play, Square } from 'lucide-react';
import * as api from '../api/execution';
import {
  activityNameMax, createPlanItemSegmentSchema, createQuickFeedbackSchema, createUnplannedActivitySchema, createUnplannedActivitySegmentSchema,
  executionNoteMax, startPlanItemTimerSchema, startUnplannedActivityTimerSchema, stopTimerSchema, updateExecutionSegmentSchema,
  updateExecutionStatusSchema, updatePlanItemExecutionSchema, updateQuickFeedbackSchema, updateUnplannedActivitySchema, versionedActionSchema,
} from '../api/validation';
import { useListTasks } from '../../task/api/tasks';
import { TaskCompletionDialog, type TaskCompletionAction } from '../../task/components/TaskCompletionDialog';
import { taskStatuses } from '../../task/types/task';
import type { DayPlanItemVO, TaskRefVO } from '../../dayplan/types/dayplan';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { quickFeedbackLabels, statusLabels, type ExecutionSegmentVO, type ExecutionStatus, type QuickFeedbackKind,
  type QuickFeedbackVO, type UnplannedActivityVO } from '../types/execution';
import { DayInput, DayTextarea, RangeFields, readRange, idempotencyHeaders, TagField, errorMessage, type DayFields, type DayForm } from '../../dayplan/components/DayDialog';
import { displayDuration, displayRange, displayTime, formatLocal } from '../../dayplan/components/DayFrame';

type Owner = { item: DayPlanItemVO; activity?: never } | { activity: UnplannedActivityVO; item?: never };

function actionVersion(baseVersion: number) {
  return versionedActionSchema.parse({ baseVersion });
}

export function stopTimerForm(segment: ExecutionSegmentVO, zone: string, defaultEnd?: string): DayForm {
  return {
    title: '修正结束时刻', submitLabel: '停止计时',
    content: <>
      <label>开始时刻 <input readOnly value={formatLocal(segment.startedAt, zone).replace('T', ' ')} /></label>
      <DayInput label="结束时刻" name="end" type="datetime-local" required defaultValue={defaultEnd} />
    </>,
    submit: (data, key) => api.stopTimer(segment.segmentId, stopTimerSchema.parse({
      baseVersion: segment.version, endedAt: { local: data.end },
    }), idempotencyHeaders(key)),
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
          const tag = tasks.find(row => row.taskId === event.target.value)?.activityTag;
          if (tag && tags.some(row => row.activityTagId === tag.activityTagId)) {
            setValue('activityTagId', tag.activityTagId);
          }
        },
      })}>
        <option value="">{query.isPending ? '正在读取任务…' : '不关联任务'}</option>
        {task && !tasks.some(row => row.taskId === task.taskId) && <option value={task.taskId}>{task.name}</option>}
        {tasks.map(row => <option key={row.taskId} value={row.taskId}>{row.name} · {taskStatuses[row.status]}</option>)}
      </select>
    </label>
    {query.isError && <p role="alert">{errorMessage(query.error)}
      <button type="button" className="day-link" onClick={() => void query.refetch()}>重新读取任务</button></p>}
  </>;
}

export function createUnplannedForm(date: string, tags: ActivityTagVO[]): DayForm {
  return {
    title: '记录计划外活动', submitLabel: '保存',
    content: <>
      <DayInput label="活动名称" name="name" required maxLength={activityNameMax} />
      <TagField tags={tags} />
      <LinkedTaskField tags={tags} />
      <RangeFields required={false} />
      <DayTextarea label="备注（选填）" name="note" maxLength={executionNoteMax} />
    </>,
    submit: (data, key) => {
      const note = data.note?.trim();
      return api.createUnplannedActivity(date, createUnplannedActivitySchema.parse({
        name: data.name?.trim(), activityTagId: data.activityTagId,
        taskId: data.taskId || undefined,
        ...(data.start || data.end ? { timeRange: readRange(data) } : {}),
        ...(note ? { note } : {}),
      }), idempotencyHeaders(key));
    },
  };
}

type TimerProps = Owner & {
  running?: ExecutionSegmentVO;
  commandsDisabled: boolean;
  openForm: (form: DayForm) => void;
  run: (form: DayForm) => void;
};

export function TimerButtons({ item, activity, running, commandsDisabled, openForm, run }: TimerProps) {
  const version = item?.execution.version ?? activity?.version;
  const ownerId = item?.planItemId ?? activity?.unplannedActivityId;
  const actions = item?.allowedActions ?? activity?.allowedActions ?? [];
  const blocked = item?.blockedActions ?? activity?.blockedActions ?? [];
  const resume = item?.execution.status === 'COMPLETED' || item?.execution.status === 'INCOMPLETE';
  const startBlock = blocked.find((entry) => entry.action === 'START_TIMER');
  const resumeRequired = startBlock?.reason === 'EXECUTION_NOT_RESUMED';
  function start() {
    if (version == null) return;
    const form: DayForm = {
      title: running ? '停止并开始' : resume ? '恢复执行并开始计时' : '开始计时',
      submitLabel: running ? '停止并开始' : resume ? '恢复执行' : '开始计时',
      content: running ? <p>停止「{running.ownerName}」的计时并开始「{item?.title ?? activity?.name}」的计时。{resume && '同时将此计划项恢复为进行中。'}</p>
        : resume ? <p>将「{item?.title}」恢复为进行中，并开始计时。</p> : undefined,
      submit: (_, key) => {
        const payload = { baseVersion: version, ...(running ? { stopRunningSegmentId: running.segmentId } : {}) };
        return item ? api.startPlanItemTimer(item.planItemId, startPlanItemTimerSchema.parse({ ...payload, ...(resume ? { resumeExecution: true } : {}) }), idempotencyHeaders(key))
          : api.startUnplannedActivityTimer(activity!.unplannedActivityId, startUnplannedActivityTimerSchema.parse(payload), idempotencyHeaders(key));
      },
    };
    if (running || resume) openForm(form);
    else run(form);
  }
  if (actions.includes('STOP_TIMER') && running && running.ownerId === ownerId) {
    return <button className="button-secondary day-icon day-stop" type="button" aria-label="现在停止" title="现在停止" disabled={commandsDisabled} onClick={() => run({
      title: '停止计时', submitLabel: '现在停止',
      submit: (_, key) => api.stopTimer(running.segmentId, stopTimerSchema.parse({ baseVersion: running.version }), idempotencyHeaders(key)),
    })}><Square aria-hidden size={15} /></button>;
  }
  if (!actions.includes('START_TIMER') && !startBlock) return null;
  return <button type="button" className="button-secondary day-icon" disabled={commandsDisabled || (!!startBlock && !resumeRequired)}
    aria-label={resumeRequired ? '恢复执行' : '开始计时'}
    title={resumeRequired ? '确认恢复后开始计时' : startBlock?.reason ?? '开始计时'} onClick={start}>
    <Play aria-hidden size={15} />
  </button>;
}

type DetailsProps = Owner & {
  refresh: () => Promise<unknown>;
  zone: string;
  tags: ActivityTagVO[];
  running?: ExecutionSegmentVO;
  commandsDisabled: boolean;
  openForm: (form: DayForm) => void;
  run: (form: DayForm) => void;
};

export function ExecutionDetails({ item, activity, zone, tags, running, commandsDisabled, openForm, run, refresh }: DetailsProps) {
  const execution = item?.execution ?? activity!;
  const version = execution.version;
  const actions: readonly (DayPlanItemVO['allowedActions'][number] | UnplannedActivityVO['allowedActions'][number])[] =
    item?.allowedActions ?? activity?.allowedActions ?? [];
  const note = execution.note;
  const isVoid = !!activity?.voided;
  const id = item?.planItemId ?? activity!.unplannedActivityId;
  const ownerName = item?.title ?? activity!.name;
  const activeRunning = running?.ownerId === id ? running : undefined;
  const status = item?.execution.status;
  const [completion, setCompletion] = useState<TaskCompletionAction>();
  const [canEditNote, canAddSegment] = [actions.includes('EDIT_NOTE') || (!item && actions.includes('EDIT')), actions.includes('ADD_SEGMENT')];

  function editNote() {
    let baseVersion = version;
    openForm({
      title: '编辑执行备注', submitLabel: '保存',
      content: <DayTextarea label="备注" name="note" defaultValue={note?.text} maxLength={executionNoteMax} />,
      submit: (data, key) => {
        const payload = { baseVersion, note: data.note?.trim() || null };
        return item ? api.updatePlanItemExecution(id, updatePlanItemExecutionSchema.parse(payload), idempotencyHeaders(key)) : api.updateUnplannedActivity(id, updateUnplannedActivitySchema.parse(payload), idempotencyHeaders(key));
      },
      resolveConflict: async (problem) => {
        if (!problem.versionConflict) return false;
        baseVersion = problem.versionConflict.currentVersion;
        return true;
      },
    });
  }

  function noteAction() {
    const restore = note?.voided;
    run({
      title: restore ? '撤销备注作废' : '作废备注', submitLabel: restore ? '撤销作废' : '作废备注',
      submit: (_, key) => {
        const request = idempotencyHeaders(key);
        const payload = actionVersion(version);
        if (item) return restore ? api.restorePlanItemNote(id, payload, request) : api.voidPlanItemNote(id, payload, request);
        return restore ? api.restoreUnplannedActivityNote(id, payload, request) : api.voidUnplannedActivityNote(id, payload, request);
      },
    });
  }

  function editActivity() {
    if (!activity) return;
    openForm({
      title: '编辑计划外活动', submitLabel: '保存',
      content: <>
        <DayInput label="活动名称" name="name" defaultValue={activity.name} required maxLength={activityNameMax} />
        <TagField tags={tags} value={activity.activityTag.activityTagId} />
        <LinkedTaskField tags={tags} task={activity.task} />
      </>,
      submit: (data, key) => api.updateUnplannedActivity(id, updateUnplannedActivitySchema.parse({
        baseVersion: version, name: data.name?.trim(), activityTagId: data.activityTagId,
        taskId: (data.taskId || undefined) === activity.task?.taskId ? undefined : data.taskId || null,
      }), idempotencyHeaders(key)),
    });
  }

  function editExecution() {
    let baseVersion = version;
    openForm({
      title: '编辑执行反馈', submitLabel: '保存',
      content: <>
        <DayInput label="估计进度（%）" name="estimatedProgress" type="number" min={0} max={100}
          defaultValue={execution.estimatedProgress ?? undefined} />
        <DayTextarea label="执行位置" name="executionPosition" defaultValue={execution.executionPosition ?? undefined} maxLength={2000} />
        <DayTextarea label="问题" name="issue" defaultValue={execution.issue ?? undefined} maxLength={2000} />
      </>,
      submit: (data, key) => {
        const payload = {
          baseVersion, estimatedProgress: data.estimatedProgress ? Number(data.estimatedProgress) : null,
          executionPosition: data.executionPosition?.trim() || null, issue: data.issue?.trim() || null,
        };
        const request = idempotencyHeaders(key);
        return item ? api.updatePlanItemExecution(id, updatePlanItemExecutionSchema.parse(payload), request)
          : api.updateUnplannedActivity(id, updateUnplannedActivitySchema.parse(payload), request);
      },
      resolveConflict: async problem => {
        if (!problem.versionConflict) return false;
        baseVersion = problem.versionConflict.currentVersion;
        return true;
      },
    });
  }

  function segmentEdit(segment?: ExecutionSegmentVO) {
    openForm({
      title: segment ? '修改执行时段' : '补录时段', submitLabel: '保存',
      content: <RangeFields start={segment ? formatLocal(segment.startedAt, zone) : undefined}
        end={segment?.endedAt ? formatLocal(segment.endedAt, zone) : undefined} />,
      submit: (data, key) => {
        const original = segment?.endedAt ? { startAt: segment.startedAt, endAt: segment.endedAt } : undefined;
        const timeRange = readRange(data, original, zone);
        if (segment) return api.updateExecutionSegment(segment.segmentId, updateExecutionSegmentSchema.parse({ baseVersion: segment.version, timeRange }), idempotencyHeaders(key));
        return item ? api.createPlanItemExecutionSegment(id, createPlanItemSegmentSchema.parse({ baseVersion: version, timeRange }), idempotencyHeaders(key))
          : api.createUnplannedActivityExecutionSegment(id, createUnplannedActivitySegmentSchema.parse({ timeRange }), idempotencyHeaders(key));
      },
    });
  }

  function segmentAction(segment: ExecutionSegmentVO) {
    const restore = segment.voided;
    openForm({
      title: restore ? '撤销执行时段作废' : '作废执行时段', submitLabel: restore ? '确认撤销作废' : '确认作废',
      danger: !restore,
      content: <p>{ownerName} · {displayTime(segment.startedAt, zone)}—{segment.endedAt ? displayTime(segment.endedAt, zone) : '计时中'}</p>,
      submit: (_, key) => restore ? api.restoreExecutionSegment(segment.segmentId, actionVersion(segment.version), idempotencyHeaders(key))
        : api.voidExecutionSegment(segment.segmentId, actionVersion(segment.version), idempotencyHeaders(key)),
    });
  }

  function activityAction() {
    openForm({
      title: isVoid ? '撤销活动作废' : '作废计划外活动', submitLabel: isVoid ? '确认撤销作废' : '确认作废',
      danger: !isVoid,
      content: <p>「{ownerName}」{isVoid ? '及随活动作废的时段将恢复。' : '及其有效时段将作废。'}</p>,
      submit: (_, key) => isVoid ? api.restoreUnplannedActivity(id, actionVersion(version), idempotencyHeaders(key))
        : api.voidUnplannedActivity(id, actionVersion(version), idempotencyHeaders(key)),
    });
  }

  function changeStatus(next: ExecutionStatus) {
    if (next === status) return;
    if (next === 'COMPLETED' && item?.task && item.allowedActions.includes('COMPLETE_WITH_TASK')) {
      setCompletion({ taskId: item.task.taskId, taskName: item.task.name, plan: {
        itemId: id, version, stopRunningSegmentId: activeRunning?.segmentId,
      } });
      return;
    }
    const needsStop = activeRunning && (next === 'COMPLETED' || next === 'INCOMPLETE');
    const form: DayForm = {
      title: needsStop ? '停止计时并更新执行状态' : '更新执行状态',
      submitLabel: '确认', content: <p>将「{ownerName}」标为{statusLabels[next]}。{needsStop && '进行中的计时将同时结束。'}</p>,
      submit: (_, key) => api.updatePlanItemExecutionStatus(id, updateExecutionStatusSchema.parse({
        baseVersion: version, status: next, ...(needsStop ? { stopRunningSegmentId: activeRunning.segmentId } : {}),
      }), idempotencyHeaders(key)),
    };
    if (needsStop) openForm(form);
    else run(form);
  }

  return <>
    {completion && <TaskCompletionDialog action={completion} close={() => setCompletion(undefined)} refresh={refresh} />}
    <section className="day-detail-section stack" aria-label="执行概况">
      <h3>执行概况</h3>
      {item && status && <label className="day-row">执行状态
        <select aria-label="执行状态" value={status} disabled={commandsDisabled || !actions.includes('CHANGE_STATUS')}
          onChange={(event) => changeStatus(event.currentTarget.value as ExecutionStatus)}>
          {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>}
      {activity?.task && <p className="day-panel-note">关联任务
        <Link className="day-task-link" to="/tasks/$taskId" params={{ taskId: activity.task.taskId }}> {activity.task.name}</Link>
        {activity.allowedActions.includes('COMPLETE_TASK') && <button type="button" className="day-link"
          disabled={commandsDisabled} onClick={() => setCompletion({
            taskId: activity.task!.taskId, taskName: activity.task!.name,
          })}>确认任务完成</button>}
      </p>}
      <div className="day-actual-summary">
        <span className="day-panel-note">实际耗时</span>
        <strong>{isVoid ? '不计入' : displayDuration(execution.actualSeconds)}</strong>
        {(item?.kind === 'TASK' || activity?.task || execution.estimatedProgress != null) &&
          <span className="day-panel-note">估计进度 {execution.estimatedProgress == null ? '—' : execution.estimatedProgress + '%'}</span>}
      </div>
      <div className="day-actions">
        {activity && actions.includes('EDIT') && <button type="button" className="button-secondary"
          disabled={commandsDisabled} onClick={editActivity}>编辑活动</button>}
        {activity && (actions.includes('VOID') || actions.includes('RESTORE')) && <button type="button" className="button-secondary"
          disabled={commandsDisabled} onClick={activityAction}>{isVoid ? '撤销活动作废' : '作废活动'}</button>}
      </div>
      <h3>执行时段</h3>
      {execution.segments.map((segment) => <div className="day-row" key={segment.segmentId}>
        <span className={segment.voided ? 'day-voided' : undefined}>
          {segment.endedAt ? displayRange({ startAt: segment.startedAt, endAt: segment.endedAt }, zone)
            : `${displayTime(segment.startedAt, zone)}—计时中`}
        </span>
        {segment.voided && <span className="day-badge">{segment.voidSource === 'ACTIVITY' ? '随活动作废' : '已作废'}</span>}
        {segment.endedAt && !isVoid && <details>
          <summary className="day-item-icon" aria-label="执行时段操作"><Ellipsis aria-hidden size={16} /></summary>
          <div className="day-actions">
            {!segment.voided && <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => segmentEdit(segment)}>修改时段</button>}
            <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => segmentAction(segment)}>
              {segment.voided ? '撤销作废' : '作废时段'}
            </button>
          </div>
        </details>}
        {segment.state === 'RUNNING' && <button type="button" className="day-link" disabled={commandsDisabled}
          onClick={() => openForm(stopTimerForm(segment, zone))}>修正结束时刻</button>}
      </div>)}
      {canAddSegment && <button type="button" className="day-link" disabled={commandsDisabled} onClick={() => segmentEdit()}>补录时段</button>}
    </section>
    {(item?.kind === 'TASK' || activity?.task || execution.executionPosition != null || execution.issue != null) &&
      <section className="day-detail-section stack" aria-label="执行反馈">
        <h3>执行反馈</h3>
        {item?.kind === 'TASK' && <QuickFeedback item={item} commandsDisabled={commandsDisabled} openForm={openForm} run={run} />}
        {execution.executionPosition && <p><span className="day-panel-note">执行位置 </span>{execution.executionPosition}</p>}
        {execution.issue && <p><span className="day-panel-note">问题 </span>{execution.issue}</p>}
        {(actions.includes('EDIT_EXECUTION') || (!item && actions.includes('EDIT'))) &&
          <button type="button" className="day-link" disabled={commandsDisabled} onClick={editExecution}>编辑执行反馈</button>}
      </section>}
    <section className="day-detail-section stack" aria-label="备注">
      <h3>备注</h3>
      {note && <p className="day-note-text"><span className={note.voided ? 'day-voided' : undefined}>{note.text}</span>
        {note.voided && <span className="day-badge">已作废</span>}</p>}
      {canEditNote && !note?.voided && <button type="button" className="day-link" disabled={commandsDisabled} onClick={editNote}>编辑备注</button>}
      {note && !isVoid && <details>
        <summary className="day-item-icon" aria-label="备注操作"><Ellipsis aria-hidden size={16} /></summary>
        <button type="button" className="day-link" disabled={commandsDisabled} onClick={noteAction}>{note.voided ? '撤销备注作废' : '作废备注'}</button>
      </details>}
    </section>
  </>;
}

function QuickFeedback({ item, commandsDisabled, openForm, run }: {
  item: DayPlanItemVO;
  commandsDisabled: boolean;
  openForm: (form: DayForm) => void;
  run: (form: DayForm) => void;
}) {
  const feedback = item.execution.quickFeedback;
  const available = item.allowedActions.includes('ADD_QUICK_FEEDBACK');

  function setVoided(row: QuickFeedbackVO, voided: boolean) {
    run({
      title: voided ? '作废快捷反馈' : '撤销反馈作废', submitLabel: voided ? '作废' : '撤销作废',
      refreshAfterConflict: true,
      submit: (_, key) => api.setQuickFeedbackVoided(row.quickFeedbackId, voided,
        actionVersion(row.version), idempotencyHeaders(key)),
    });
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
      submit: (_, key) => api.createQuickFeedback(item.planItemId, createQuickFeedbackSchema.parse({
        kind, replaces: previous ? { quickFeedbackId: previous.quickFeedbackId, baseVersion: previous.version } : undefined,
      }), idempotencyHeaders(key)),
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
      submit: (data, key) => api.updateQuickFeedback(row.quickFeedbackId, updateQuickFeedbackSchema.parse({
        baseVersion: row.version,
        ...(minutes ? { reasonableMinutes: data.reasonableMinutes ? Number(data.reasonableMinutes) : null }
          : { reconsiderDate: data.reconsiderDate || null }),
      }), idempotencyHeaders(key)),
    });
  }

  return <div className="stack">
    <span className="day-panel-note">快捷反馈</span>
    <div className="day-actions">
      {(Object.keys(quickFeedbackLabels) as QuickFeedbackKind[]).map(kind => {
        const active = feedback.find(row => !row.voided && row.kind === kind);
        return <div key={kind}>
          <label><input type="checkbox" checked={!!active} disabled={commandsDisabled || !available}
            onChange={() => toggle(kind, active)} /> {quickFeedbackLabels[kind]}</label>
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
    </div>)}
  </div>;
}
