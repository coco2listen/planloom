import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import type { DayFields } from '../../dayplan/components/DayDialog';
import type { ReviewRoundVO } from '../../dayplan/types/dayplan';
import { displayMonthDay } from '../../../lib/business-time';
import { readTaskDetail } from '../../task/api/tasks';
import { previewReviewPassDate, type ReviewPassCarrier } from '../../repetition/api/review-sequences';

export function reviewCoveragePayload(value?: string) {
  if (!value) return undefined;
  return value.split(',').map(key => {
    const [reviewSequenceId, round] = key.split(':');
    return { reviewSequenceId, round: Number(round) };
  });
}

export function ReviewPassFields({ review, taskId, carrier, stopRunningSegmentId }: {
  review: ReviewRoundVO;
  taskId?: string;
  carrier: ReviewPassCarrier;
  stopRunningSegmentId?: string;
}) {
  const id = useId();
  const { control, setValue } = useFormContext<DayFields>();
  const selected = (useWatch({ control, name: 'reviewCoverage' }) ?? '').split(',').filter(Boolean);
  const detail = useQuery({
    queryKey: ['review-pass-coverage', taskId, id],
    enabled: !!taskId,
    queryFn: async ({ signal }) => {
      const [task, preview] = await Promise.all([
        readTaskDetail(taskId!, signal),
        previewReviewPassDate(review.reviewSequenceId, review.round, carrier, stopRunningSegmentId, signal),
      ]);
      return { sequences: task.review.sequences, completionDate: preview.data.data.completionBusinessDate };
    },
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const completionDate = detail.data?.completionDate;
  const options = detail.data?.sequences.flatMap(sequence => {
    if (sequence.status !== 'ACTIVE' || sequence.reviewSequenceId === review.reviewSequenceId) return [];
    const next = sequence.rounds.find(round => !round.passBusinessDate);
    if (!next?.dueDate || !completionDate || next.dueDate > completionDate) return [];
    const topic = sequence.learningCompletion?.topic;
    return [{
      key: [sequence.reviewSequenceId, next.round].join(':'),
      label: `${topic ? `主题「${topic}」` : '整项'} · 第 ${next.round} 轮（${displayMonthDay(next.dueDate)}到期）`,
    }];
  }) ?? [];
  const scope = review.topic ? `${review.sourceTaskName} · ${review.topic}` : review.sourceTaskName;

  return <section aria-label="确认复习达标">
    <p>确认「{scope}」第 {review.round} 轮已覆盖完整复习范围并符合完成标准。</p>
    {review.lockedScope && <p>锁定范围 · {review.lockedScope}</p>}
    {review.completionCriteria && <p>完成标准 · {review.completionCriteria}</p>}
    {taskId && detail.isFetching && <p role="status">正在读取其他复习范围…</p>}
    {detail.isError && <p role="status">暂时无法读取其他复习范围。
      <button type="button" className="day-link" onClick={() => void detail.refetch()}>重新读取范围</button></p>}
    {options.length > 0 && <FieldSet>
      <FieldLegend variant="label">本次还完整覆盖了</FieldLegend>
      <FieldGroup>
        {options.map(({ key, label }) => <Field key={key} orientation="horizontal">
          <input type="checkbox" id={id + key} checked={selected.includes(key)} onChange={event => {
            const next = event.target.checked ? [...selected, key] : selected.filter(value => value !== key);
            setValue('reviewCoverage', next.join(','), { shouldDirty: true });
          }} />
          <FieldLabel htmlFor={id + key}>{label}</FieldLabel>
        </Field>)}
      </FieldGroup>
    </FieldSet>}
  </section>;
}
