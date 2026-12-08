import { useQueries } from '@tanstack/react-query';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { goalDetailQuery, useListGoals } from '../../goal/api/goals';
import { distinctGoalLabels } from '../../goal/types/goal';
import { useDueReviewRounds } from '../../repetition/api/repetition';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { useListTasks, type useTaskDetail } from '../../task/api/tasks';
import { goalPrecedenceMessage, phasePrecedenceMessage, taskDependencyMessage } from '../../task/components/TaskDependencyLock';
import { taskStatuses, type TaskListItem } from '../../task/types/task';
import type { FreeSlotVO } from '../types/dayplan';
import { ActiveTaskPicker, type ActiveTaskGoal } from './ActiveTaskPicker';
import { errorMessage, RangeFields, TagField, type DayFields } from './DayDialog';

function taskLockMessage(task?: TaskListItem) {
  return [goalPrecedenceMessage(task?.unmetPredecessorGoals), phasePrecedenceMessage(task?.unmetPredecessorPhases),
    taskDependencyMessage(task?.unmetPredecessors ?? [])].filter(Boolean).join(' · ');
}

function useActiveTaskGoals(tasks: readonly TaskListItem[], enabled: boolean) {
  const goalList = useListGoals({ status: 'active,paused' }, enabled);
  const lockedGoals = enabled ? goalList.data?.items.filter(goal => !goal.archived
    && (goal.status === 'ACTIVE' || goal.status === 'PAUSED') && goal.unmetPredecessorGoals.length) ?? [] : [];
  const goalIds = new Set<string>();
  const phaseTasks = new Map<string, TaskListItem[]>();
  for (const task of tasks) {
    if (task.archived || task.status !== 'TODO') continue;
    for (const { goal, phase } of task.attributions) {
      goalIds.add(goal.id);
      let members = phaseTasks.get(phase.id);
      if (!members) {
        members = [];
        phaseTasks.set(phase.id, members);
      }
      members.push(task);
    }
  }
  lockedGoals.forEach(goal => goalIds.add(goal.goalId));
  const details = useQueries({ queries: Array.from(goalIds, goalDetailQuery) });
  const goals: ActiveTaskGoal[] = [];
  for (const { data } of details) {
    if (!data || data.goal.archivedAt != null) continue;
    const goalLock = goalPrecedenceMessage(data.goal.unmetPredecessorGoals) ?? undefined;
    if (data.goal.status !== 'ACTIVE' && !(data.goal.status === 'PAUSED' && goalLock)) continue;
    const phases = data.phases.flatMap(phase => {
      const members = phaseTasks.get(phase.phaseId);
      const lockMessage = [goalPrecedenceMessage(phase.unmetPredecessorGoals),
        phasePrecedenceMessage(phase.unmetPredecessorPhases)].filter(Boolean).join(' · ') || undefined;
      if ((phase.status !== 'NOT_STARTED' && phase.status !== 'IN_PROGRESS') || (!members?.length && !lockMessage)) return [];
      return [{
        id: phase.phaseId,
        name: phase.name,
        lockMessage,
        tasks: (members ?? []).map(task => ({ id: task.taskId, name: task.name, lockMessage: taskLockMessage(task) })),
      }];
    });
    if (phases.length || goalLock) goals.push({ id: data.goal.goalId, name: data.goal.name, lockMessage: goalLock, phases });
  }
  const labels = distinctGoalLabels(new Map(goals.map(goal => [goal.id, goal.name])));
  return {
    goals: goals.map(goal => ({ ...goal, name: labels.get(goal.id) ?? goal.name })),
    loading: (enabled && goalList.isPending) || details.some(query => query.isPending),
    error: goalList.isError || details.some(query => query.isError),
    retry: () => {
      if (goalList.isError) void goalList.refetch();
      details.filter(query => query.isError).forEach(query => { void query.refetch(); });
    },
  };
}

export function PlanItemFields({ date, allowEmpty, activeTasksOnly, freeSlot, tags, taskDetail }: {
  date: string;
  allowEmpty?: boolean;
  activeTasksOnly?: boolean;
  freeSlot?: FreeSlotVO;
  tags: ActivityTagVO[];
  taskDetail: ReturnType<typeof useTaskDetail>;
}) {
  const { register, control, setValue, formState } = useFormContext<DayFields>();
  const initialKind = !tags.length && allowEmpty ? 'EMPTY' : tags.some(tag => tag.category === 'TASK') ? 'TASK' : 'LIFE';
  const kind = useWatch({ control, name: 'kind', defaultValue: initialKind });
  const emptyPlan = allowEmpty && kind === 'EMPTY';
  const taskMode = kind === 'TASK';
  const reviewMode = kind === 'REVIEW';
  const availableTags = tags.filter(tag => tag.category === (kind === 'LIFE' ? 'LIFE' : 'TASK'));
  const activeTaskMode = activeTasksOnly && taskMode;
  const taskList = useListTasks({
    status: activeTaskMode ? 'TODO' : 'all',
    includeArchived: activeTaskMode ? undefined : true,
    includeUnmetPredecessors: true,
  }, { enabled: taskMode || reviewMode });
  const selectedTaskId = useWatch({ control, name: 'taskId' }) ?? '';
  const dueRounds = useDueReviewRounds(date, reviewMode && !selectedTaskId);
  const scope = taskDetail.isSuccess ? taskDetail.data.task.executionScope : undefined;
  const tasks = taskList.data?.items ?? [];
  const active = useActiveTaskGoals(activeTaskMode ? tasks : [], Boolean(activeTaskMode));
  const setTaskTag = (taskId: string) => {
    const tag = tasks.find(candidate => candidate.taskId === taskId)?.activityTag;
    if (tag && availableTags.some(candidate => candidate.activityTagId === tag.activityTagId)) {
      setValue('activityTagId', tag.activityTagId);
    }
  };
  const reviewOptions = selectedTaskId
    ? (taskDetail.data?.review.sequences ?? []).flatMap(sequence => {
      const next = sequence.rounds.find(round => !round.passBusinessDate);
      if (!next) return [];
      return [{ id: `${sequence.reviewSequenceId}:${next.round}`,
        label: `${sequence.learningCompletion?.topic ?? '整项'} · 第 ${next.round} 轮` }];
    })
    : (dueRounds.data?.items ?? []).map(round => ({
      id: `${round.reviewSequenceId}:${round.round}`,
      label: `${round.task.name}${round.topic ? ` · ${round.topic}` : ''} · 第 ${round.round} 轮`,
    }));
  const selectedLock = taskMode ? taskLockMessage(tasks.find(task => task.taskId === selectedTaskId)) : '';
  return <>
    <fieldset className="plan-item-choices">
      <legend>安排内容</legend>
      <label><input type="radio" value="TASK" defaultChecked={initialKind === 'TASK'} {...register('kind')}
        onClick={() => {
          if (taskMode) return;
          setValue('activityTagId', '');
          if (activeTasksOnly) setValue('taskId', '');
        }}
        disabled={!tags.some(tag => tag.category === 'TASK')} />
        <span>已有任务</span></label>
      {tags.some(tag => tag.category === 'TASK') && <label><input type="radio" value="REVIEW" defaultChecked={false} {...register('kind')}
        onClick={() => { if (!reviewMode) {
          setValue('taskId', '');
          setValue('activityTagId', tags.find(tag => tag.builtinCode === 'REVIEW')?.activityTagId ?? '');
        } }}
        disabled={!tags.some(tag => tag.category === 'TASK')} />
        <span>复习</span></label>}
      {tags.some(tag => tag.category === 'LIFE') && <label><input type="radio" value="LIFE" defaultChecked={initialKind === 'LIFE'} {...register('kind')}
        onClick={() => { if (kind !== 'LIFE') setValue('activityTagId', ''); }} />
        <span>活动标签</span></label>}
      {allowEmpty && <label><input type="radio" value="EMPTY" defaultChecked={initialKind === 'EMPTY'} {...register('kind')} />暂不安排计划项</label>}
    </fieldset>
    {!emptyPlan && <>
      <div className="plan-item-fields">
        {activeTaskMode && <Controller name="taskId" control={control} defaultValue=""
          rules={{
            validate: (id, values) => values.kind !== 'TASK'
              || active.goals.some(goal => !goal.lockMessage && goal.phases.some(phase => !phase.lockMessage
                && phase.tasks.some(task => task.id === id && !task.lockMessage)))
              || '请选择可用任务',
          }}
          render={({ field, fieldState }) => <div className="min-w-0">
            <ActiveTaskPicker
              goals={active.goals}
              value={field.value ?? ''}
              valueLabel={tasks.find(task => task.taskId === field.value)?.name ?? taskDetail.data?.task.name}
              onChange={taskId => { field.onChange(taskId); setTaskTag(taskId); }}
              triggerRef={field.ref}
              invalid={fieldState.invalid}
              loading={taskList.isPending || active.loading}
              error={taskList.isError || active.error}
              onRetry={() => {
                if (taskList.isError) void taskList.refetch();
                active.retry();
              }}
            />
            {fieldState.error?.message && <small className="day-inline-error" role="alert">{fieldState.error.message}</small>}
          </div>} />}
        {((taskMode && !activeTaskMode) || reviewMode) && <label>{reviewMode ? '按任务查找复习' : '任务'}
          <NativeSelect className="w-full" aria-invalid={!!formState.errors.taskId} {...register('taskId', {
            validate: (id, values) => values.kind !== 'TASK'
              || !taskLockMessage(tasks.find(task => task.taskId === id)) || '该任务处于依赖锁定',
            onChange: event => {
              if (reviewMode) {
                setValue('reviewSequenceId', '');
                return;
              }
              setTaskTag(event.target.value);
            },
          })} required={taskMode} defaultValue={''}>
            <NativeSelectOption value="" disabled={taskMode}>{taskList.isPending ? '正在读取任务…' : reviewMode ? '所有到期轮次' : '请选择任务'}</NativeSelectOption>
            {tasks.map(task => {
              const reason = taskMode ? taskLockMessage(task) : '';
              return <NativeSelectOption key={task.taskId} value={task.taskId} disabled={Boolean(reason)}>
                {task.name} · {taskStatuses[task.status]}{reason && ` · ${reason}`}
              </NativeSelectOption>;
            })}
          </NativeSelect>
        </label>}
        {reviewMode && <label>复习轮次
          <NativeSelect className="w-full" aria-invalid={!!formState.errors.reviewSequenceId} {...register('reviewSequenceId')} required defaultValue="">
            <NativeSelectOption value="" disabled>{(selectedTaskId ? taskDetail : dueRounds).isFetching
              ? '正在读取复习轮次…' : '请选择轮次'}</NativeSelectOption>
            {reviewOptions.map(option => <NativeSelectOption key={option.id} value={option.id}>{option.label}</NativeSelectOption>)}
          </NativeSelect>
        </label>}
        {!reviewMode && <TagField tags={availableTags} value={freeSlot?.activityTag?.activityTagId} />}
      </div>
      {taskMode && scope && <div className="text-sm">
        <p className="font-medium">工作范围与开工条件</p>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{scope}</p>
      </div>}
      {taskMode && selectedTaskId && taskDetail.isFetching && <p role="status" className="text-sm text-muted-foreground">
        正在读取任务范围和开工条件…
      </p>}
      {taskMode && selectedTaskId && !taskDetail.isFetching && taskDetail.isError && <p role="alert">无法读取任务范围和开工条件。
        <button type="button" className="day-link" onClick={() => void taskDetail.refetch()}>重新读取范围</button></p>}
      {selectedLock && <p role="status" className="text-sm text-muted-foreground">{selectedLock}</p>}
      {!activeTaskMode && (taskMode || reviewMode) && taskList.isError && <p role="alert">{errorMessage(taskList.error)}
        <button type="button" className="day-link" onClick={() => void taskList.refetch()}>重新读取任务</button></p>}
      {reviewMode && !selectedTaskId && dueRounds.isError && <p role="alert">无法读取到期轮次。
        <button type="button" className="day-link" onClick={() => void dueRounds.refetch()}>重新读取轮次</button></p>}
      {reviewMode && selectedTaskId && taskDetail.isError && <p role="alert">无法读取复习轮次。
        <button type="button" className="day-link" onClick={() => void taskDetail.refetch()}>重新读取轮次</button></p>}
      <div className="plan-item-fields">
        <RangeFields businessDate={date} />
      </div>
    </>}
  </>;
}
