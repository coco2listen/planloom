import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { UiStatusPill } from '../../../components/common/DesignPills';
import { Button } from '../../../components/ui/button';
import type { ApiResponse } from '../../../types/api';
import { updateRepetitionSettings } from '../../repetition/api/repetition';
import { RepetitionFields, repetitionFields, repetitionValues, useRepetitionForm } from '../../repetition/components/RepetitionFields';
import { schedulePageQueryKey, updateScheduleSettings } from '../api/schedule';
import { usePreferenceGroup } from '../hooks/usePreferenceGroup';
import type { SchedulePageVO } from '../types/schedule';
import { PreferenceFields, preferenceValues, usePreferenceFields } from './PreferenceFields';
import './SchedulePreferencesDialog.css';

type Settings = Pick<SchedulePageVO, 'settings' | 'repetitionSettings'>;
const fields = ['focusMinutes', 'restMinutes', 'researchAdviceEnabled'] as const;

export function SchedulePreferencesDialog({ settings, repetitionSettings, suspended, readLatest, open, close, onClosed, restoreFocus, saved }: Settings & {
  suspended: boolean;
  readLatest: () => Promise<Settings>;
  open: boolean;
  close: () => void;
  onClosed: () => void;
  restoreFocus: () => boolean;
  saved: () => void;
}) {
  const queryClient = useQueryClient();
  const form = usePreferenceFields(settings);
  const repetitionForm = useRepetitionForm(repetitionSettings);
  const schedule = usePreferenceGroup({
    form, fields, toFields: preferenceValues, write: updateScheduleSettings,
    buildPatch: (_values, changed) => changed,
  });
  const repetition = usePreferenceGroup({
    form: repetitionForm, fields: repetitionFields, toFields: repetitionValues,
    write: updateRepetitionSettings,
    buildPatch: (values, changed) => ({ ...changed, baseVersion: values.baseVersion }),
  });
  const inFlight = useRef(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const [saving, setSaving] = useState(false);
  const attempted = schedule.attempted || repetition.attempted;
  const busy = saving;
  const blocked = suspended || busy;
  const repetitionFailed = schedule.saved && !repetition.saved && !!repetition.error;
  const settingsFailed = repetition.saved && !schedule.saved && !!schedule.error;
  const partial = repetitionFailed || settingsFailed;
  function cacheConfirmedPreferences<Group extends keyof Settings>(group: Group, confirmed: Settings[Group]) {
    const queryKey = schedulePageQueryKey();
    const updatedAt = queryClient.getQueryState(queryKey)?.dataUpdatedAt;
    queryClient.setQueryData<ApiResponse<SchedulePageVO>>(queryKey, cached => {
      if (!cached) return undefined;
      return { ...cached, data: { ...cached.data, data: { ...cached.data.data, [group]: confirmed } } };
    }, { updatedAt });
  }

  async function submit() {
    if (blocked || inFlight.current || !attempted) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const [scheduleValid, repetitionValid] = await Promise.all([schedule.validate(), repetition.validate()]);
      if (!scheduleValid || !repetitionValid) return;
      const settings = await schedule.save();
      if (settings) await queryClient.cancelQueries({ queryKey: schedulePageQueryKey() });
      if (settings) cacheConfirmedPreferences('settings', settings);
      const intervals = await repetition.save();
      if (intervals) await queryClient.cancelQueries({ queryKey: schedulePageQueryKey() });
      if (intervals) cacheConfirmedPreferences('repetitionSettings', intervals);
      if (settings || intervals) await readLatest().catch(() => {});
      if ((!schedule.attempted || settings) && (!repetition.attempted || intervals)) saved();
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return <Dialog title="时长与偏好" open={open} close={close} onClosed={onClosed} restoreFocus={restoreFocus} busy={busy} design>
    <form className="schedule-preference-form" noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
      <PreferenceFields form={form} disabled={suspended || busy || schedule.saved}
        status={schedule.saved && <UiStatusPill kind="saved" />} />
      <Feedback error={schedule.error} />
      <RepetitionFields form={repetitionForm} disabled={suspended || busy || repetition.saved}
        status={repetition.saved && <UiStatusPill kind="saved" />} />
      <Feedback error={repetition.error} />
      <div className="schedule-preference-actions">
        <Button type="button" variant="outline" ref={closeButton} onClick={close} disabled={busy}>{partial ? '关闭' : '取消'}</Button>
        <Button type="submit" ref={saveButton} disabled={blocked || !attempted}>{saving ? '保存中…' : '保存'}</Button>
      </div>
    </form>
  </Dialog>;
}
