import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type UseFormReturn } from 'react-hook-form';
import type { ScheduleSettingsVO, UpdateScheduleSettingsDTO } from '../../../api/generated/model';
import { UpdateScheduleSettingsBody } from '../../../api/generated/validation';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';

type PreferenceValues = Required<UpdateScheduleSettingsDTO>;
const preferencesSchema = UpdateScheduleSettingsBody.required();

export function preferenceValues(settings: ScheduleSettingsVO): PreferenceValues {
  const { version, focusMinutes, restMinutes, researchAdviceEnabled } = settings;
  return { baseVersion: version, focusMinutes, restMinutes, researchAdviceEnabled };
}

export function usePreferenceFields(settings: ScheduleSettingsVO) {
  return useForm<PreferenceValues>({
    defaultValues: preferenceValues(settings),
    resolver: zodResolver(preferencesSchema),
  });
}

export function PreferenceFields({ form, disabled, onChange }: {
  form: UseFormReturn<PreferenceValues>;
  disabled?: boolean;
  onChange?: () => void;
}) {
  const errors = form.formState.errors;
  return <fieldset className="stack" disabled={disabled}>
    <div className="field-pair">
      <Label><span>默认专注时长（分钟）</span><Input type="number" min="1" required
        aria-invalid={!!errors.focusMinutes}
        {...form.register('focusMinutes', { valueAsNumber: true, onChange })} /></Label>
      <Label><span>默认休息时长（分钟）</span><Input type="number" min="0" required
        aria-invalid={!!errors.restMinutes}
        {...form.register('restMinutes', { valueAsNumber: true, onChange })} /></Label>
    </div>
    <label className="row"><input type="checkbox"
      {...form.register('researchAdviceEnabled', { onChange })} />允许 AI 参考研究建议</label>
    <ContractFormFeedback errors={errors} labels={{
      focusMinutes: '默认专注时长', restMinutes: '默认休息时长', researchAdviceEnabled: '研究建议',
    }} />
  </fieldset>;
}
