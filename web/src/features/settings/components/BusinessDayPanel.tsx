import { useId, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { UnsavedChanges, useUnsavedChanges } from '../../../components/common/UnsavedChanges';
import { Feedback } from '../../../components/common/Feedback';
import { ProblemError } from '../../../lib/http';
import { useDebouncedSave } from '../../../hooks/useDebouncedSave';
import { businessDaySettingsQueryKey, updateBusinessDaySettings, useGetBusinessDaySettings, useListTimeZones } from '../api/settings';
import { schedulePageQueryKey } from '../../schedule/api/schedule';
import type { UpdateBusinessDaySettingsDTO } from '../types/settings';
import { BusinessTimeZonePicker } from './BusinessTimeZonePicker';
import { SettingsReadState } from './SettingsReadState';

const wholeHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00');

export function BusinessDayPanel({ canChange }: { canChange: boolean }) {
  const queryClient = useQueryClient();
  const read = useGetBusinessDaySettings();
  const zones = useListTimeZones();
  const saved = read.data?.data.data.configuration;
  const [draft, setDraft] = useState<UpdateBusinessDaySettingsDTO>();
  const blocker = useUnsavedChanges(!!draft);
  const [zoneListOpen, setZoneListOpen] = useState(false);
  const zoneInput = useRef<HTMLInputElement>(null);
  const boundaryId = useId();
  const items = zones.data?.data.data.items ?? [];
  const value = draft ?? saved;
  const editable = canChange && !!saved;
  const valid = value !== undefined && wholeHours.includes(value.boundaryTime)
    && items.some(item => item.zoneId === value.zoneId);
  const save = useDebouncedSave({
    scope: 'business-day-settings',
    draft,
    enabled: editable && valid,
    write: updateBusinessDaySettings,
    confirm: async (receipt, submitted) => {
      await queryClient.cancelQueries({ queryKey: businessDaySettingsQueryKey });
      queryClient.setQueryData(businessDaySettingsQueryKey, receipt);
      setDraft(latest => latest === submitted ? undefined : latest);
      void queryClient.invalidateQueries({ queryKey: schedulePageQueryKey() });
    },
  });

  const affectedDates: string[] | undefined = save.error instanceof ProblemError ? save.error.problem.affectedDates : undefined;

  function change(field: keyof UpdateBusinessDaySettingsDTO, changed: string) {
    if (!value || value[field] === changed) return;
    const { boundaryTime, zoneId } = value;
    setDraft({ boundaryTime, zoneId, [field]: changed });
  }

  return <>
    <h2 className="section-title">业务日期</h2>
    <section className="stack @container min-w-0 gap-3">
      <SettingsReadState read={read} label="正在读取业务日期" rows={2}
        failure="无法读取业务日期设置。" stale />
      {value && <form className="grid gap-3 min-w-0" onSubmit={event => event.preventDefault()}>
        <FieldGroup className="grid grid-cols-1 @[28rem]:grid-cols-[minmax(0,3fr)_minmax(7rem,1fr)] items-end gap-3 [&_[data-slot=field]]:gap-1 [&_[data-slot=field-label]]:text-[var(--color-ui-secondary)] [&_[data-slot=field-label]]:text-[var(--text-ui-caption)] [&_[data-slot=native-select]]:min-h-9">
          <BusinessTimeZonePicker items={items} value={value.zoneId} loading={zones.isPending} inputRef={zoneInput}
            open={zoneListOpen} onOpenChange={setZoneListOpen}
            disabled={!editable || zones.isError}
            onChange={zoneId => change('zoneId', zoneId)}>
            <Field>
              <FieldLabel htmlFor={boundaryId}>日界</FieldLabel>
              <NativeSelect id={boundaryId} className="w-full" aria-label="日界（整点）"
                value={value.boundaryTime} disabled={!editable}
                onChange={event => change('boundaryTime', event.target.value)}>
                {!wholeHours.includes(value.boundaryTime) && <NativeSelectOption disabled>{value.boundaryTime}</NativeSelectOption>}
                {wholeHours.map(hour => <NativeSelectOption key={hour}>{hour}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
          </BusinessTimeZonePicker>
        </FieldGroup>
        {draft && !save.error && <p className="text-[var(--color-ui-secondary)] text-[var(--text-ui-caption)]" role="status">
          {!editable ? '暂时无法保存改动。' : valid ? '正在保存…' : '请选择有效的业务时区和整点日界。'}
        </p>}
        {!draft && save.isSuccess && <p className="text-[var(--color-ui-secondary)] text-[var(--text-ui-caption)]" role="status">已保存</p>}
        <Feedback error={save.error}>
          {!!affectedDates?.length && <ul>
            {affectedDates.map(date => <li key={date}><time dateTime={date}>{date}</time></li>)}
          </ul>}
        </Feedback>
        {draft && (save.error || !editable || !valid) && <div className="row justify-end [&_button]:min-h-9">
          <Button type="button" variant="ghost" onClick={() => setDraft(undefined)}>放弃改动</Button>
          {save.error && <Button type="button" disabled={!editable || !valid} onClick={save.retry}>重试</Button>}
        </div>}
      </form>}
      {zones.isError && <SettingsReadState read={zones} label="正在读取时区" rows={1} failure="无法读取时区列表。" />}
    </section>
    <UnsavedChanges blocker={blocker} discard={() => setDraft(undefined)} />
  </>;
}
