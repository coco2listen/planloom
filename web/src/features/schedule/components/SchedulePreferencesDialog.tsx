import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import { UiStatusPill } from '../../../components/common/DesignPills';
import { Button } from '../../../components/ui/button';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import type { ApiResponse } from '../../../types/api';
import { RepetitionFields, useRepetitionFields } from '../../repetition/components/RepetitionFields';
import { readScheduleSettingsResult, schedulePageQueryKey, updateScheduleSettings } from '../api/schedule';
import type { SchedulePageVO, UpdateScheduleSettingsDTO } from '../types/schedule';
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
  const form = usePreferenceFields(settings);
  const repetition = useRepetitionFields(readLatest, result => {
    confirmRepetition(result);
    if (!attemptedSettings) saved();
    else moveFocus();
  }, repetitionSettings);
  const queryClient = useQueryClient();
  const key = useIdempotencyKey();
  const recovery = useWriteReadBack(async () => {
    if (!settingsRetry) return;
    const result = (await readScheduleSettingsResult(settingsRetry, key.headers(settingsRetry).headers)).data.data;
    const latest = await readLatest().catch(error => {
      if (!result) throw error;
    });
    if (result) {
      confirmSettings(latest?.settings ?? result);
      if (!attemptedRepetition) saved();
      else moveFocus();
    }
  });
  const mutation = useMutation({
    mutationFn: (payload: UpdateScheduleSettingsDTO) => updateScheduleSettings(payload, key.headers(payload).headers),
    onError: (failure: Error) => recovery.requireFor(failure),
  });
  const inFlight = useRef(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const [saving, setSaving] = useState(false);
  const [readingConflict, setReadingConflict] = useState(false);
  const [readError, setReadError] = useState<string>();
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [repetitionSaved, setRepetitionSaved] = useState(false);

  const changed = fields.filter(field => form.formState.dirtyFields[field]);
  const settingsConflict = mutation.error instanceof ProblemError && mutation.error.problem.code === 'VERSION_CONFLICT';
  const settingsRetry = isUncertainWrite(mutation.error) ? mutation.variables : undefined;
  const attemptedSettings = !settingsSaved && (changed.length > 0 || !!settingsRetry);
  const attemptedRepetition = !repetitionSaved && (repetition.changed.length > 0 || !!repetition.retry);
  const busy = saving || readingConflict || recovery.reading || repetition.recovery.reading;
  const pendingRead = recovery.required || repetition.recovery.required;
  const blocked = suspended || busy || pendingRead || settingsConflict || !!repetition.conflict;
  const repetitionFailed = settingsSaved && !repetitionSaved && repetition.mutation.isError;
  const settingsFailed = repetitionSaved && !settingsSaved && mutation.isError;
  const partial = repetitionFailed || settingsFailed;
  const settingsStatus = settingsSaved ? 'saved' : settingsConflict ? 'conflict' : settingsRetry ? 'uncertain' : undefined;
  const repetitionStatus = repetitionSaved ? 'saved' : repetition.conflict ? 'conflict' : repetition.retry ? 'uncertain' : undefined;
  const finish = useEffectEvent(saved);
  const bothConfirmed = settingsSaved && repetitionSaved && !busy;
  useEffect(() => {
    if (bothConfirmed) finish();
  }, [bothConfirmed]);

  function moveFocus() {
    window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== document.body && active !== saveButton.current?.closest('[role="dialog"]')) return;
      const target = saveButton.current?.disabled ? closeButton.current : saveButton.current;
      target?.focus({ preventScroll: true });
    });
  }

  function cacheConfirmedPreferences<Group extends keyof Settings>(group: Group, confirmed: Settings[Group]) {
    const queryKey = schedulePageQueryKey();
    const updatedAt = queryClient.getQueryState(queryKey)?.dataUpdatedAt;
    queryClient.setQueryData<ApiResponse<SchedulePageVO>>(queryKey, cached => {
      if (!cached || cached.data.data[group].version >= confirmed.version) return undefined;
      return { ...cached, data: { ...cached.data, data: { ...cached.data.data, [group]: confirmed } } };
    }, { updatedAt });
  }

  function confirmSettings(confirmed: Settings['settings']) {
    form.reset(preferenceValues(confirmed));
    mutation.reset();
    recovery.clear();
    key.clear();
    cacheConfirmedPreferences('settings', confirmed);
    setSettingsSaved(true);
  }

  function confirmRepetition(confirmed: Settings['repetitionSettings']) {
    repetition.reset(confirmed);
    cacheConfirmedPreferences('repetitionSettings', confirmed);
    setRepetitionSaved(true);
  }

  async function submit() {
    if (blocked || inFlight.current || (!attemptedSettings && !attemptedRepetition)) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const [settingsValid, repetitionValid] = await Promise.all([
        !attemptedSettings || !!settingsRetry || form.trigger(),
        !attemptedRepetition || !!repetition.retry || repetition.form.trigger(),
      ]);
      if (!settingsValid || !repetitionValid) return;
      let settingsConfirmed = !attemptedSettings;
      let repetitionConfirmed = !attemptedRepetition;
      if (attemptedSettings) {
        const patch: UpdateScheduleSettingsDTO = settingsRetry ?? {
          baseVersion: form.getValues('baseVersion'),
          ...Object.fromEntries(changed.map(field => [field, form.getValues(field)])),
        };
        const response = await mutation.mutateAsync(patch).catch(() => undefined);
        if (response) {
          confirmSettings(response.data.data);
          settingsConfirmed = true;
        }
      }
      if (attemptedRepetition) {
        const response = await repetition.mutation.mutateAsync(repetition.retry ?? repetition.payload()).catch(() => undefined);
        if (response) {
          confirmRepetition(response.data.data);
          repetitionConfirmed = true;
        }
      }
      if ((attemptedSettings && settingsConfirmed) || (attemptedRepetition && repetitionConfirmed)) {
        await readLatest().catch(() => {});
      }
      if (settingsConfirmed && repetitionConfirmed) saved();
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  async function resolveConflict(group: 'settings' | 'repetition') {
    if (suspended || busy) return;
    setReadError(undefined);
    setReadingConflict(true);
    try {
      const latest = await readLatest();
      if (group === 'settings') {
        const base = form.formState.defaultValues;
        const values = form.getValues();
        const preserved = changed.filter(field => latest.settings[field] === base?.[field]);
        form.reset(preferenceValues(latest.settings));
        for (const field of preserved) {
          form.setValue(field, values[field], { shouldDirty: true, shouldValidate: true });
        }
        mutation.reset();
        recovery.clear();
        key.clear();
      } else {
        repetition.rebase(latest.repetitionSettings);
      }
    } catch {
      setReadError('读回失败。请确认服务连接后重试。');
    } finally {
      setReadingConflict(false);
      moveFocus();
    }
  }

  const conflictDetail = repetition.conflict?.fields.map(field => {
    const round = /^round([1-5])Days$/.exec(field.field)?.[1];
    const current = (field.currentValue as { integer?: number } | null)?.integer;
    const proposed = (field.proposedValue as { integer?: number } | null)?.integer;
    return round && current !== undefined && proposed !== undefined
      ? `第 ${round} 轮当前为 ${current} 天，本次修改为 ${proposed} 天。` : '';
  }).filter(Boolean).join('');
  const settingsMessage = settingsConflict ? '作息设置在其他位置有更新。读回最新设置后再保存。'
    : settingsRetry ? '作息设置结果待核实，读回后重试。' : mutation.error?.message;
  const repetitionMessage = repetition.conflict
    ? `复习默认间隔已在其他位置更新${conflictDetail ? `：${conflictDetail}` : '。'}`
    : repetition.retry ? `${repetitionFailed ? '作息设置已保存；' : ''}复习默认间隔结果待核实，读回后只重试这一组。`
    : repetition.mutation.error?.message && (repetitionFailed
      ? `作息设置已保存；${repetition.mutation.error.message}` : repetition.mutation.error.message);
  const saveLabel = saving ? '保存中…'
    : repetitionFailed || repetition.retry ? '重试复习间隔'
    : settingsRetry || (settingsFailed && !settingsConflict) ? '重试作息设置' : '保存';

  return <Dialog title="时长与偏好" open={open} close={close} onClosed={onClosed} restoreFocus={restoreFocus} busy={busy} design>
    <form className="schedule-preference-form" noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
      <PreferenceFields form={form} disabled={suspended || busy || settingsSaved || !!settingsRetry || settingsConflict}
        status={settingsStatus && <UiStatusPill kind={settingsStatus} />} />
      {settingsMessage && <PreferenceNotice message={settingsMessage}
        action={settingsConflict ? '读回作息设置' : recovery.required ? '读回' : undefined}
        disabled={suspended || busy} onAction={settingsConflict ? () => void resolveConflict('settings') : () => void recovery.read()} />}
      <RepetitionFields editor={repetition} disabled={suspended || busy || repetitionSaved || !!repetition.retry || !!repetition.conflict}
        status={repetitionStatus && <UiStatusPill kind={repetitionStatus} />} />
      {repetitionMessage && <PreferenceNotice message={repetitionMessage}
        action={repetition.conflict ? '采用最新版本' : repetition.recovery.required ? '读回' : undefined}
        disabled={suspended || busy}
        onAction={repetition.conflict ? () => void resolveConflict('repetition') : () => void repetition.recovery.read()} />}
      {(readError ?? recovery.error?.message ?? repetition.recovery.error?.message) &&
        <p className="schedule-preference-notice" role="alert">{readError ?? recovery.error?.message ?? repetition.recovery.error?.message}</p>}
      <div className="schedule-preference-actions">
        <Button type="button" variant="outline" ref={closeButton} onClick={close} disabled={busy}>{partial ? '关闭' : '取消'}</Button>
        <Button type="submit" ref={saveButton} disabled={blocked || (!attemptedSettings && !attemptedRepetition)}>{saveLabel}</Button>
      </div>
    </form>
  </Dialog>;
}

function PreferenceNotice({ message, action, disabled, onAction }: {
  message: string;
  action?: string;
  disabled: boolean;
  onAction: () => void;
}) {
  return <div className="schedule-preference-notice">
    <p role="alert">{message}</p>
    {action && <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onAction}>{action}</Button>}
  </div>;
}
