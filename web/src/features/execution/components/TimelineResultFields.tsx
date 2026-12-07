import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { ReviewPassFields } from './ReviewPassFields';
import type { DayFields } from '../../dayplan/components/DayDialog';
import type { ReviewPassCarrier } from '../../repetition/api/review-sequences';
import type { ReviewRoundVO, TaskRefVO } from '../../dayplan/types/dayplan';
import type { TaskCompletionPreview } from '../../task/types/task';
import { previewTaskCompletion } from '../../task/api/tasks';

export type CompletionBasis = { baseVersion: number; impact: TaskCompletionPreview };

export function TimelineResultFields({ task, review, reviewTaskId, reviewCarrier, stopRunningSegmentId, requiresReview, confirmReview, setCompletion }: {
  task?: TaskRefVO | null;
  review?: ReviewRoundVO | null;
  reviewTaskId?: string;
  reviewCarrier?: ReviewPassCarrier;
  stopRunningSegmentId?: string;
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
    queryFn: async ({ signal }) => ({ version: 0, impact: await previewTaskCompletion(task!.taskId, signal) }),
  });

  return (
    <div className="grid gap-2">
      <fieldset className="grid gap-2">
        <legend>本次结果</legend>
        <label className="flex items-center gap-2">
          <input type="radio" value="COMPLETED" disabled={requiresReview && !confirmReview}
            {...register('executionResult', { onChange: () => setCompletion(undefined) })} />本次已完成
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" value="INCOMPLETE" {...register('executionResult', { onChange: () => setCompletion(undefined) })} />本次未完成
        </label>
      </fieldset>
      {requiresReview && !confirmReview && <p className="muted">本轮复习当前无法确认达标。</p>}
      {completed && confirmReview && review && reviewCarrier && (
        <ReviewPassFields review={review} taskId={reviewTaskId} carrier={reviewCarrier} stopRunningSegmentId={stopRunningSegmentId} />
      )}
      {completed && task && (
        <fieldset className="grid gap-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" disabled={!preview.data}
              onChange={e => setCompletion(e.target.checked && preview.data
                ? { baseVersion: preview.data.version, impact: preview.data.impact }
                : undefined)} />同时完成整个任务
          </label>
          {preview.data && <>
            <p>任务完成标准 · {preview.data.impact.completionCriteria ?? '未填写'}</p>
            {preview.data.impact.incompleteDescendants.length > 0 && <p>未完成的子任务仍保持待办。</p>}
            {preview.data.impact.firstReviewDueDate && <p>第 1 轮复习到期于 {preview.data.impact.firstReviewDueDate}。</p>}
          </>}
          {preview.isFetching && <p role="status">正在读取任务完成标准…</p>}
          {preview.isError && <p role="status">暂时无法读取任务完成标准。</p>}
        </fieldset>
      )}
    </div>
  );
}
