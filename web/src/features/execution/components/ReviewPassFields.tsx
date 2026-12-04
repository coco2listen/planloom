import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import type { DayFields } from '../../dayplan/components/DayDialog';
import type { ReviewRoundVO } from '../../dayplan/types/dayplan';
import { displayMonthDay } from '../../../lib/business-time';
import { readTaskDetail } from '../../task/api/tasks';

export function reviewCoveragePayload(value?: string) {
  return value?.split(',').filter(Boolean).map(key => {
    const [reviewSequenceId, round, baseVersion] = key.split(':');
    return { reviewSequenceId, round: Number(round), baseVersion: Number(baseVersion) };
  });
}

export function ReviewPassFields({ review, taskId }: { review: ReviewRoundVO; taskId: string }) {
  const id = useId();
  const { control, setValue } = useFormContext<DayFields>();
  const selected = (useWatch({ control, name: 'reviewCoverage' }) ?? '').split(',').filter(Boolean);
  const detail = useQuery({
    queryKey: ['review-pass-coverage', taskId, id],
    queryFn: ({ signal }) => readTaskDetail(taskId, signal),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const options = detail.data?.review.sequences.flatMap(sequence => {
    if (sequence.status !== 'ACTIVE' || sequence.reviewSequenceId === review.reviewSequenceId) return [];
    const next = sequence.rounds.find(round => !round.passBusinessDate);
    if (!next?.dueDate) return [];
    const topic = sequence.learningCompletion?.topic;
    return [{
      key: [sequence.reviewSequenceId, next.round, sequence.version].join(':'),
      label: `${topic ? `主题「${topic}」` : '整项'} · 第 ${next.round} 轮（${displayMonthDay(next.dueDate)}到期）`,
    }];
  }) ?? [];
  const scope = review.topic ? `${review.sourceTaskName} · ${review.topic}` : review.sourceTaskName;

  return <section aria-label="确认复习达标">
    <p>确认「{scope}」第 {review.round} 轮已覆盖完整复习范围并符合完成标准。</p>
    {review.lockedScope && <p>锁定范围 · {review.lockedScope}</p>}
    {review.completionCriteria && <p>完成标准 · {review.completionCriteria}</p>}
    {detail.isError && <p role="status">暂时无法读取其他复习范围。</p>}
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
