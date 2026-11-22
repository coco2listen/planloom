import { useFormContext, useWatch } from 'react-hook-form';
import type { DueReviewRoundVO } from '../../repetition/types/repetition';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { useListTasks } from '../../task/api/tasks';
import { taskStatuses } from '../../task/types/task';
import type { DraftItemVO, FreeSlotVO } from '../types/dayplan';
import { errorMessage, RangeFields, TagField, type DayFields } from './DayDialog';
import { displayRange, formatLocal } from './DayFrame';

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
  const taskList = useListTasks({ status: 'all', includeArchived: true }, taskMode);
  const initialRange = item?.timeRange ?? freeSlot;
  const selectedTask = item?.task;
  const tasks = taskList.data?.items ?? [];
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
        <select aria-invalid={!!formState.errors.taskId} {...register('taskId', {
          onChange: event => {
            const task = tasks.find(candidate => candidate.taskId === event.target.value);
            const tag = task?.activityTag;
            if (tag && availableTags.some(candidate => candidate.activityTagId === tag.activityTagId)) {
              setValue('activityTagId', tag.activityTagId);
            }
          },
        })} required defaultValue={selectedTask?.taskId ?? ''}>
          <option value="" disabled>{taskList.isPending ? '正在读取任务…' : '请选择任务'}</option>
          {selectedTask && !tasks.some(task => task.taskId === selectedTask.taskId) && <option value={selectedTask.taskId}>{selectedTask.name}</option>}
          {tasks.map(task => <option key={task.taskId} value={task.taskId}>{task.name} · {taskStatuses[task.status]}</option>)}
        </select>
      </label>}
      {reviewMode && !item && <label>复习轮次
        <select aria-invalid={!!formState.errors.reviewSequenceId} {...register('reviewSequenceId')} required defaultValue="">
          <option value="" disabled>请选择轮次</option>
          {dueRounds.map(round => <option key={round.reviewSequenceId} value={round.reviewSequenceId}>
            {round.task.name} · 第 {round.round} 轮
          </option>)}
        </select>
      </label>}
      <TagField tags={availableTags} value={item?.activityTag.activityTagId ?? freeSlot?.activityTag?.activityTagId} />
    </div>
    {taskMode && taskList.isError && <p role="alert">{errorMessage(taskList.error)}
      <button type="button" className="day-link" onClick={() => void taskList.refetch()}>重新读取任务</button></p>}
    <div className="plan-item-fields">
      <RangeFields start={initialRange ? formatLocal(initialRange.startAt, zone) : undefined}
        end={initialRange ? formatLocal(initialRange.endAt, zone) : undefined} />
    </div>
    {nextPlanVersion ? <p className="muted">保存后生成正式计划第 {nextPlanVersion} 版。固定占用时段无法保存，其他排程冲突会显示在计划项上。</p>
      : (taskMode || reviewMode) && <p className="muted">{item ? 'AI 理由只读。固定占用时段无法保存，解决排程冲突后才能发布。'
        : '用户新增的计划项没有 AI 理由。固定占用时段无法保存，其他排程冲突需在发布前解决。'}</p>}
  </>;
}
