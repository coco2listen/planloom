import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { NumberUnitField } from '../../../components/common/NumberUnitField';
import { ProblemError } from '../../../lib/http';
import type { Problem } from '../../../types/api';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { readRepetitionSettingsResult, repetitionSettingsSchema, updateRepetitionSettings, type UpdateRepetitionSettingsDTO } from '../api/repetition';
import type { RepetitionSettingsVO } from '../types/repetition';

const rounds = ['round1Days', 'round2Days', 'round3Days', 'round4Days', 'round5Days'] as const;

export function useRepetitionFields(readLatest: () => Promise<{ repetitionSettings: RepetitionSettingsVO }>,
  onConfirmed: (result: RepetitionSettingsVO) => void, settings: RepetitionSettingsVO) {
  const form = useForm({ resolver: zodResolver(repetitionSettingsSchema), defaultValues: settings && fieldValues(settings) });
  const key = useIdempotencyKey();
  const recovery = useWriteReadBack(async () => {
    if (!retry) return;
    const result = (await readRepetitionSettingsResult(retry, key.headers(retry).headers)).data.data;
    const latest = await readLatest().catch(error => {
      if (!result) throw error;
    });
    if (result) onConfirmed(latest?.repetitionSettings ?? result);
  });
  const { dirtyFields } = form.formState;
  const changed = rounds.filter((round) => dirtyFields[round]);
  const mutation = useMutation({
    mutationFn: (payload: UpdateRepetitionSettingsDTO) => updateRepetitionSettings(payload, key.headers(payload).headers),
    onError: (failure: Error) => recovery.requireFor(failure),
  });
  const problem: Problem | undefined = mutation.error instanceof ProblemError ? mutation.error.problem : undefined;
  const conflict = problem?.versionConflict;
  const retry = isUncertainWrite(mutation.error) ? mutation.variables : undefined;

  function reset(settings: RepetitionSettingsVO) {
    form.reset(fieldValues(settings));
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

function fieldValues({ version, ...intervals }: RepetitionSettingsVO) {
  return { ...intervals, baseVersion: version };
}

export type RepetitionEditor = ReturnType<typeof useRepetitionFields>;

export function RepetitionFields({ editor, disabled, status }: {
  editor: RepetitionEditor; disabled?: boolean; status?: ReactNode;
}) {
  const { form } = editor;
  return <fieldset className="schedule-preference-group" disabled={disabled}>
    <legend>复习默认间隔{status}</legend>
    <div className="schedule-preference-rounds">
      {rounds.map((round, index) => <NumberUnitField key={round} label={`第 ${index + 1} 轮`} unit="天" min={1}
        {...form.register(round, { valueAsNumber: true })}
        error={form.formState.errors[round] && `第 ${index + 1} 轮请填写大于 0 的整数天数。`} />)}
    </div>
  </fieldset>;
}
