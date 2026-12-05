import { zodResolver } from '@hookform/resolvers/zod';
import { useId, type ReactNode } from 'react';
import { Controller, useForm, type UseFormReturn } from 'react-hook-form';
import type { ScheduleSettingsVO, UpdateScheduleSettingsDTO } from '../types/schedule';
import { updateScheduleSettingsSchema } from '../api/validation';
import { NumberUnitField } from '../../../components/common/NumberUnitField';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Switch } from '../../../components/ui/switch';

type PreferenceValues = Required<UpdateScheduleSettingsDTO>;
const preferencesSchema = updateScheduleSettingsSchema.required();

export function preferenceValues(settings: ScheduleSettingsVO): PreferenceValues {
  return settings;
}

export function usePreferenceFields(settings: ScheduleSettingsVO) {
  return useForm<PreferenceValues>({
    defaultValues: preferenceValues(settings),
    resolver: zodResolver(preferencesSchema),
  });
}

export function PreferenceFields({ form, disabled, status }: {
  form: UseFormReturn<PreferenceValues>;
  disabled?: boolean;
  status?: ReactNode;
}) {
  const adviceId = useId();
  const errors = form.formState.errors;
  return <fieldset className="schedule-preference-group" disabled={disabled}>
    <legend>专注节奏{status}</legend>
    <div className="schedule-preference-minutes">
      <NumberUnitField label="每段专注" unit="分钟" inline min={1} {...form.register('focusMinutes', { valueAsNumber: true })}
        error={errors.focusMinutes && '请输入大于 0 的整数分钟。'} />
      <NumberUnitField label="休息" unit="分钟" inline min={0} {...form.register('restMinutes', { valueAsNumber: true })}
        error={errors.restMinutes && '请输入大于或等于 0 的整数分钟。'} />
    </div>
    <FieldGroup className="gap-2">
      <Field orientation="horizontal" className="schedule-preference-switch" data-disabled={disabled || undefined}>
        <Controller name="researchAdviceEnabled" control={form.control} render={({ field }) =>
          <Switch id={adviceId} ref={field.ref} name={field.name} checked={field.value}
            onCheckedChange={field.onChange} onBlur={field.onBlur} disabled={disabled} />} />
        <FieldLabel htmlFor={adviceId}>深度研究建议：允许 AI 参考研究建议安排学习任务</FieldLabel>
      </Field>
    </FieldGroup>
  </fieldset>;
}
