import { useFormContext, useWatch } from 'react-hook-form';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { useDueReviewRounds } from '../../repetition/api/repetition';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { useListTasks, type useTaskDetail } from '../../task/api/tasks';
import { describeTaskPredecessors } from '../../task/components/TaskDependencyLock';
import { taskStatuses } from '../../task/types/task';
import type { FreeSlotVO } from '../types/dayplan';
import { errorMessage, RangeFields, TagField, type DayFields } from './DayDialog';
import { formatLocal } from '../../../lib/business-time';

export function PlanItemFields({ date, freeSlot, tags, zone, taskDetail }: {
  date: string;
  freeSlot?: FreeSlotVO;
  tags: ActivityTagVO[];
  zone: string;
  taskDetail: ReturnType<typeof useTaskDetail>;
}) {
  const { register, control, setValue, formState } = useFormContext<DayFields>();
  const initialKind = tags.some(tag => tag.category === 'TASK') ? 'TASK' : 'LIFE';
  const kind = useWatch({ control, name: 'kind', defaultValue: initialKind });
  const taskMode = kind === 'TASK';
  const reviewMode = kind === 'REVIEW';
  const availableTags = tags.filter(tag => tag.category === (kind === 'LIFE' ? 'LIFE' : 'TASK'));
  const taskList = useListTasks({ status: 'all', includeArchived: true, includeUnmetPredecessors: true }, { enabled: taskMode || reviewMode });
  const selectedTaskId = useWatch({ control, name: 'taskId' }) ?? '';
  const dueRounds = useDueReviewRounds(date, reviewMode && !selectedTaskId);
  const scope = taskDetail.isSuccess ? taskDetail.data.task.executionScope : undefined;
  const tasks = taskList.data?.items ?? [];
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
  const unmet = tasks.find(task => task.taskId === selectedTaskId)?.unmetPredecessors ?? [];
  return <>
    <fieldset className="plan-item-choices">
      <legend>安排内容</legend>
      <label><input type="radio" value="TASK" defaultChecked={initialKind === 'TASK'} {...register('kind')}
        onClick={() => { if (!taskMode) setValue('activityTagId', ''); }}
        disabled={!tags.some(tag => tag.category === 'TASK')} />
        <span>已有任务<small>从任务中选择，不在这里新建任务</small></span></label>
      {tags.some(tag => tag.category === 'TASK') && <label><input type="radio" value="REVIEW" defaultChecked={false} {...register('kind')}
        onClick={() => { if (!reviewMode) {
          setValue('taskId', '');
          setValue('activityTagId', tags.find(tag => tag.builtinCode === 'REVIEW')?.activityTagId ?? '');
        } }}
        disabled={!tags.some(tag => tag.category === 'TASK')} />
        <span>复习<small>选择到期轮次，或按任务查找</small></span></label>}
      <label><input type="radio" value="LIFE" defaultChecked={initialKind === 'LIFE'} {...register('kind')}
        onClick={() => { if (kind !== 'LIFE') setValue('activityTagId', ''); }}
        disabled={!tags.some(tag => tag.category === 'LIFE')} />
        <span>活动标签<small>不关联任务，例如阅读或运动</small></span></label>
    </fieldset>
    <div className="plan-item-fields">
      {(taskMode || reviewMode) && <label>{reviewMode ? '按任务查找复习' : '任务'}
        <NativeSelect className="w-full" aria-invalid={!!formState.errors.taskId} {...register('taskId', {
          onChange: event => {
            if (reviewMode) {
              setValue('reviewSequenceId', '');
              return;
            }
            const task = tasks.find(candidate => candidate.taskId === event.target.value);
            const tag = task?.activityTag;
            if (tag && availableTags.some(candidate => candidate.activityTagId === tag.activityTagId)) {
              setValue('activityTagId', tag.activityTagId);
            }
          },
        })} required={taskMode} defaultValue={''}>
          <NativeSelectOption value="" disabled={taskMode}>{taskList.isPending ? '正在读取任务…' : reviewMode ? '所有到期轮次' : '请选择任务'}</NativeSelectOption>
          {tasks.map(task => <NativeSelectOption key={task.taskId} value={task.taskId}>{task.name} · {taskStatuses[task.status]}</NativeSelectOption>)}
        </NativeSelect>
      </label>}
      {reviewMode && <label>复习轮次
        <NativeSelect className="w-full" aria-invalid={!!formState.errors.reviewSequenceId} {...register('reviewSequenceId')} required defaultValue="">
          <NativeSelectOption value="" disabled>{(selectedTaskId ? taskDetail : dueRounds).isFetching
            ? '正在读取复习轮次…' : '请选择轮次'}</NativeSelectOption>
          {reviewOptions.map(option => <NativeSelectOption key={option.id} value={option.id}>{option.label}</NativeSelectOption>)}
        </NativeSelect>
      </label>}
      <TagField tags={availableTags} value={freeSlot?.activityTag?.activityTagId} />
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
    {taskMode && unmet.length > 0 && <p role="status" className="text-sm text-muted-foreground">
      依赖锁定，等待前置任务 {describeTaskPredecessors(unmet)}
    </p>}
    {(taskMode || reviewMode) && taskList.isError && <p role="alert">{errorMessage(taskList.error)}
      <button type="button" className="day-link" onClick={() => void taskList.refetch()}>重新读取任务</button></p>}
    {reviewMode && !selectedTaskId && dueRounds.isError && <p role="alert">无法读取到期轮次。
      <button type="button" className="day-link" onClick={() => void dueRounds.refetch()}>重新读取轮次</button></p>}
    {reviewMode && selectedTaskId && taskDetail.isError && <p role="alert">无法读取复习轮次。
      <button type="button" className="day-link" onClick={() => void taskDetail.refetch()}>重新读取轮次</button></p>}
    <div className="plan-item-fields">
      <RangeFields start={freeSlot ? formatLocal(freeSlot.startAt, zone) : undefined}
        end={freeSlot ? formatLocal(freeSlot.endAt, zone) : undefined} />
    </div>
  </>;
}
