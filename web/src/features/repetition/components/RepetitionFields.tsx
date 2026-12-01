import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { NumberUnitField } from '../../../components/common/NumberUnitField';
import { repetitionSettingsSchema } from '../api/repetition';
import type { RepetitionSettingsVO } from '../types/repetition';

export const repetitionFields = ['round1Days', 'round2Days', 'round3Days', 'round4Days', 'round5Days'] as const;

export function repetitionValues({ version, ...intervals }: RepetitionSettingsVO) {
  return { ...intervals, baseVersion: version };
}

export function useRepetitionForm(settings: RepetitionSettingsVO) {
  return useForm({ resolver: zodResolver(repetitionSettingsSchema), defaultValues: repetitionValues(settings) });
}

export function RepetitionFields({ form, disabled, status }: {
  form: ReturnType<typeof useRepetitionForm>; disabled?: boolean; status?: ReactNode;
}) {
  return <fieldset className="schedule-preference-group" disabled={disabled}>
    <legend>复习默认间隔{status}</legend>
    <div className="schedule-preference-rounds">
      {repetitionFields.map((round, index) => <NumberUnitField key={round} label={`第 ${index + 1} 轮`} unit="天" min={1}
        {...form.register(round, { valueAsNumber: true })}
        error={form.formState.errors[round] && `第 ${index + 1} 轮请填写大于 0 的整数天数。`} />)}
    </div>
  </fieldset>;
}
