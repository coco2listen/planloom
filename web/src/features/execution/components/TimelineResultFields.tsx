import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import type { DayFields } from '../../dayplan/components/DayDialog';
import type { ReviewRoundVO, TaskRefVO } from '../../dayplan/types/dayplan';
import { previewTaskCompletion, readTaskDetail } from '../../task/api/tasks';

export type CompletionBasis = { baseVersion: number; previewBasis: string };

export function TimelineResultFields({ task, review, requiresReview, confirmReview, setCompletion }: {
  task?: TaskRefVO | null;
  review?: ReviewRoundVO | null;
  requiresReview: boolean;
  confirmReview: boolean;
  setCompletion: (value?: CompletionBasis) => void;
}) {
  const id = useId();
  const { register, control } = useFormContext<DayFields>();
  const completed = useWatch({ name: 'executionResult', control }) === 'COMPLETED';
  const preview = useQuery({
    queryKey: ['timeline-result-task-preview', id, task?.taskId],
    enabled: !!task,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      const taskId = task!.taskId;
      const { version } = (await readTaskDetail(taskId, signal)).task;
      return { version, impact: await previewTaskCompletion(taskId, version, signal) };
    },
  });
  return <div className="day-result-fields">
    <fieldset>
      <legend>本次结果</legend>
      <label><input type="radio" value="COMPLETED" disabled={requiresReview && !confirmReview}
        {...register('executionResult', { onChange: () => setCompletion(undefined) })} />本次已完成</label>
      <label><input type="radio" value="INCOMPLETE" {...register('executionResult', { onChange: () => setCompletion(undefined) })} />本次未完成</label>
    </fieldset>
    {requiresReview && !confirmReview && <p className="muted">本轮复习当前无法确认达标。</p>}
    {completed && confirmReview && review && <section aria-label="确认复习达标">
      <p>确认「{review.sourceTaskName}」第 {review.round} 轮已覆盖完整复习范围并符合完成标准。</p>
      {review.lockedScope && <p>锁定范围 · {review.lockedScope}</p>}
      {review.completionCriteria && <p>完成标准 · {review.completionCriteria}</p>}
    </section>}
    {completed && task && <fieldset>
      <label><input type="checkbox" disabled={!preview.data}
        onChange={event => setCompletion(event.target.checked && preview.data
          ? { baseVersion: preview.data.version, previewBasis: preview.data.impact.previewBasis }
          : undefined)} />同时完成整个任务</label>
      {preview.data && <>
        <p>任务完成标准 · {preview.data.impact.completionCriteria ?? '未填写'}</p>
        {preview.data.impact.incompleteDescendants.length > 0 && <p>未完成的子任务仍保持待办。</p>}
        {preview.data.impact.firstReviewDueDate && <p>第 1 轮复习到期于 {preview.data.impact.firstReviewDueDate}。</p>}
      </>}
      {preview.isFetching && <p role="status">正在读取任务完成标准…</p>}
      {preview.isError && <p role="status">暂时无法读取任务完成标准。</p>}
    </fieldset>}
  </div>;
}
