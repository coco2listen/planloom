import { useFormContext, useWatch } from 'react-hook-form';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import type { DueReviewRoundVO } from '../../repetition/types/repetition';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { useListTasks } from '../../task/api/tasks';
import { describeTaskPredecessors } from '../../task/components/TaskDependencyLock';
import { taskStatuses } from '../../task/types/task';
import type { DraftItemVO, FreeSlotVO } from '../types/dayplan';
import { errorMessage, RangeFields, TagField, type DayFields } from './DayDialog';
import { displayRange, formatLocal } from '../../../lib/business-time';

export function PlanItemFields({ item, freeSlot, tags, zone, nextPlanVersion, dueRounds = [] }: {
  item?: DraftItemVO;
  freeSlot?: FreeSlotVO;
  tags: ActivityTagVO[];
  zone: string;
  nextPlanVersion?: number;
  dueRounds?: DueReviewRoundVO[];
}) {
  const { register, control, setValue, formState } = useFormContext<DayFields>();
  const initialKind = item?.kind ?? (tags.some(tag => tag.category === 'TASK') ? 'TASK' : 'LIFE');
  const kind = useWatch({ control, name: 'kind', defaultValue: initialKind });
  const taskMode = kind === 'TASK';
  const reviewMode = kind === 'REVIEW';
  const availableTags = tags.filter(tag => tag.category === (kind === 'LIFE' ? 'LIFE' : 'TASK'));
  const taskList = useListTasks({ status: 'all', includeArchived: true, includeUnmetPredecessors: true }, { enabled: taskMode });
  const initialRange = item?.timeRange ?? freeSlot;
  const selectedTask = item?.task;
  const selectedTaskId = useWatch({ control, name: 'taskId', defaultValue: selectedTask?.taskId ?? '' });
  const tasks = taskList.data?.items ?? [];
  const unmet = tasks.find(task => task.taskId === selectedTaskId)?.unmetPredecessors ?? [];
  return <>
    {item && (taskMode || reviewMode) && <p className="muted">{item.title}
      {item.review && ` · 复习第 ${item.review.round} 轮`} · 原时段 {displayRange(item.timeRange, zone)}</p>}
    {!item && <fieldset className="plan-item-choices">
      <legend>安排内容</legend>
      <label><input type="radio" value="TASK" defaultChecked={initialKind === 'TASK'} {...register('kind')}
        onClick={() => { if (!taskMode) setValue('activityTagId', ''); }}
        disabled={!tags.some(tag => tag.category === 'TASK')} />
        <span>已有任务<small>从任务中选择，不在这里新建任务</small></span></label>
      {dueRounds.length > 0 && <label><input type="radio" value="REVIEW" defaultChecked={false} {...register('kind')}
        onClick={() => setValue('activityTagId', availableTags.find(tag => tag.builtinCode === 'REVIEW')?.activityTagId ?? '')}
        disabled={!tags.some(tag => tag.category === 'TASK')} />
        <span>到期复习<small>从到期轮次中选择</small></span></label>}
      <label><input type="radio" value="LIFE" defaultChecked={initialKind === 'LIFE'} {...register('kind')}
        onClick={() => { if (kind !== 'LIFE') setValue('activityTagId', ''); }}
        disabled={!tags.some(tag => tag.category === 'LIFE')} />
        <span>{nextPlanVersion ? '活动标签' : '只用活动标签'}<small>不关联任务，例如阅读或运动</small></span></label>
    </fieldset>}
    <div className="plan-item-fields">
      {taskMode && <label>{item ? '关联任务' : '任务'}
        <NativeSelect className="w-full" aria-invalid={!!formState.errors.taskId} {...register('taskId', {
          onChange: event => {
            const task = tasks.find(candidate => candidate.taskId === event.target.value);
            const tag = task?.activityTag;
            if (tag && availableTags.some(candidate => candidate.activityTagId === tag.activityTagId)) {
              setValue('activityTagId', tag.activityTagId);
            }
          },
        })} required defaultValue={selectedTask?.taskId ?? ''}>
          <NativeSelectOption value="" disabled>{taskList.isPending ? '正在读取任务…' : '请选择任务'}</NativeSelectOption>
          {selectedTask && !tasks.some(task => task.taskId === selectedTask.taskId) && <NativeSelectOption value={selectedTask.taskId}>{selectedTask.name}</NativeSelectOption>}
          {tasks.map(task => <NativeSelectOption key={task.taskId} value={task.taskId}>{task.name} · {taskStatuses[task.status]}</NativeSelectOption>)}
        </NativeSelect>
      </label>}
      {reviewMode && !item && <label>复习轮次
        <NativeSelect className="w-full" aria-invalid={!!formState.errors.reviewSequenceId} {...register('reviewSequenceId')} required defaultValue="">
          <NativeSelectOption value="" disabled>请选择轮次</NativeSelectOption>
          {dueRounds.map(round => <NativeSelectOption key={round.reviewSequenceId} value={round.reviewSequenceId}>
            {round.task.name} · 第 {round.round} 轮
          </NativeSelectOption>)}
        </NativeSelect>
      </label>}
      <TagField tags={availableTags} value={item?.activityTag.activityTagId ?? freeSlot?.activityTag?.activityTagId} />
    </div>
    {taskMode && unmet.length > 0 && <p role="status" className="text-sm text-muted-foreground">
      依赖锁定，等待前置任务 {describeTaskPredecessors(unmet)}
    </p>}
    {taskMode && taskList.isError && <p role="alert">{errorMessage(taskList.error)}
      <button type="button" className="day-link" onClick={() => void taskList.refetch()}>重新读取任务</button></p>}
    <div className="plan-item-fields">
      <RangeFields start={initialRange ? formatLocal(initialRange.startAt, zone) : undefined}
        end={initialRange ? formatLocal(initialRange.endAt, zone) : undefined} />
    </div>
    {nextPlanVersion ? <p className="muted">保存后生成正式计划第 {nextPlanVersion} 版。强制前置未完成或占用固定时段时无法保存，其他排程冲突会显示在计划项上。</p>
      : (taskMode || reviewMode) && <p className="muted">{item ? 'AI 理由只读。强制前置未完成或占用固定时段时无法保存，解决排程冲突后才能发布。'
        : '用户新增的计划项没有 AI 理由。强制前置未完成或占用固定时段时无法保存，其他排程冲突需在发布前解决。'}</p>}
  </>;
}
