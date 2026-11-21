import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Feedback } from '../../../components/common/Feedback';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { ProblemError } from '../../../lib/http';
import type { Problem } from '../../../types/api';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { repetitionSettingsSchema, updateRepetitionSettings, type UpdateRepetitionSettingsDTO } from '../api/repetition';
import type { RepetitionSettingsVO } from '../types/repetition';

const rounds = ['round1Days', 'round2Days', 'round3Days', 'round4Days', 'round5Days'] as const;

export function useRepetitionFields(readLatest: () => Promise<unknown>) {
  const form = useForm({ resolver: zodResolver(repetitionSettingsSchema) });
  const key = useIdempotencyKey();
  const recovery = useWriteReadBack(readLatest);
  const { dirtyFields } = form.formState;
  const changed = rounds.filter((round) => dirtyFields[round]);
  const mutation = useMutation({
    mutationFn: (payload: UpdateRepetitionSettingsDTO) => updateRepetitionSettings(payload, key.headers(payload).headers),
    onError: recovery.requireFor,
  });
  const problem: Problem | undefined = mutation.error instanceof ProblemError ? mutation.error.problem : undefined;
  const conflict = problem?.versionConflict;
  const retry = isUncertainWrite(mutation.error) ? mutation.variables : undefined;

  function reset(settings: RepetitionSettingsVO) {
    const { version, ...intervals } = settings;
    form.reset({ ...intervals, baseVersion: version });
    mutation.reset();
    recovery.clear();
    key.clear();
  }

  function rebase(settings: RepetitionSettingsVO) {
    const values = form.getValues();
    reset(settings);
    for (const round of changed) {
      form.setValue(round, values[round], { shouldDirty: true, shouldValidate: true });
    }
  }

  function payload(): UpdateRepetitionSettingsDTO {
    return { baseVersion: form.getValues('baseVersion'),
      ...Object.fromEntries(changed.map((round) => [round, form.getValues(round)])) };
  }

  return { form, changed, mutation, reset, rebase, payload, conflict, retry, recovery };
}

export type RepetitionEditor = ReturnType<typeof useRepetitionFields>;

export function RepetitionFields({ editor, disabled, onChange }: {
  editor: RepetitionEditor; disabled?: boolean; onChange?: () => void;
}) {
  const { form, mutation, changed, conflict } = editor;
  return <fieldset className="stack schedule-repetition-fields" disabled={disabled}>
    <legend className="section-title">复习默认间隔</legend>
    <p className="schedule-caption">第 1 轮从任务完成日算起，之后按相邻间隔推导。</p>
    <div className="schedule-repetition-rounds">
      {rounds.map((round, index) => <Label key={round}>
        <span>第 {index + 1} 轮</span>
        <Input type="number" min="1" step="1" required aria-label={`第 ${index + 1} 轮（天）`}
          aria-invalid={!!form.formState.errors[round] || (mutation.isError && changed.includes(round))}
          {...form.register(round, { valueAsNumber: true, onChange })} />
      </Label>)}
    </div>
    {rounds.some((round) => form.formState.errors[round]) && <Feedback>请填写大于 0 的整数天数。</Feedback>}
    {conflict?.fields.map((field) => {
      const index = rounds.findIndex((round) => round === field.field);
      return <p className="schedule-caption" key={field.field}>
        第 {index + 1} 轮当前为 {(field.currentValue as { integer?: number } | null)?.integer} 天，本次修改为 {(field.proposedValue as { integer?: number } | null)?.integer} 天。
        {field.lastChange && `最近更新于 ${field.lastChange.changedAt}（${field.lastChange.channel}）。`}
      </p>;
    })}
    <p className="schedule-caption">修改只影响以后开启的复习序列。</p>
  </fieldset>;
}
