import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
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
const fields = ['focusMinutes', 'restMinutes', 'requireOnTimeRest', 'researchAdviceEnabled'] as const;

const preferenceLabels = {
  focusMinutes: '每段专注', restMinutes: '休息', requireOnTimeRest: '必须准点休息', researchAdviceEnabled: '深度研究建议',
};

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
    readLatest: async () => (await readLatest()).settings,
    conflictDetail: problem => problem.code === 'VERSION_CONFLICT',
  });
  const repetition = usePreferenceGroup({
    form: repetitionForm, fields: repetitionFields, toFields: repetitionValues,
    write: updateRepetitionSettings,
    readLatest: async () => (await readLatest()).repetitionSettings,
    conflictDetail: problem => problem.versionConflict,
  });
  const inFlight = useRef(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const [saving, setSaving] = useState(false);
  const [readingConflict, setReadingConflict] = useState(false);
  const [readError, setReadError] = useState<string>();
  const attempted = schedule.attempted || repetition.attempted;
  const busy = saving || readingConflict || schedule.recovery.reading || repetition.recovery.reading;
  const blocked = suspended || busy || schedule.recovery.required || repetition.recovery.required
    || !!schedule.conflict || !!repetition.conflict;
  const repetitionFailed = schedule.saved && !repetition.saved && !!repetition.error;
  const settingsFailed = repetition.saved && !schedule.saved && !!schedule.error;
  const partial = repetitionFailed || settingsFailed;
  const finish = useEffectEvent(saved);
  const bothConfirmed = schedule.saved && repetition.saved && !busy;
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

  async function submit() {
    if (blocked || inFlight.current || !attempted) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const [scheduleValid, repetitionValid] = await Promise.all([schedule.validate(), repetition.validate()]);
      if (!scheduleValid || !repetitionValid) return;
      const settings = await schedule.save();
      if (settings) cacheConfirmedPreferences('settings', settings);
      const intervals = await repetition.save();
      if (intervals) cacheConfirmedPreferences('repetitionSettings', intervals);
      if (settings || intervals) await readLatest().catch(() => {});
      if ((!schedule.attempted || settings) && (!repetition.attempted || intervals) && schedule.observed !== 'matches' && repetition.observed !== 'matches') saved();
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
      if (group === 'settings') schedule.rebase(latest.settings);
      else repetition.rebase(latest.repetitionSettings, true);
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
  const settingsMessage = schedule.conflict ? '作息设置在其他位置有更新。读回最新设置后再保存。'
    : schedule.uncertain ? '作息设置结果待核实。请读回当前设置。'
    : schedule.observed ? observedMessage('作息设置', schedule.differences.map(({ field, value }) =>
      `${preferenceLabels[field]}为${typeof value === 'boolean' ? value ? '启用' : '关闭' : `${value} 分钟`}`)) : schedule.error?.message;
  const repetitionMessage = repetition.conflict
    ? `复习默认间隔已在其他位置更新${conflictDetail ? `：${conflictDetail}` : '。'}`
    : repetition.uncertain ? `${repetitionFailed ? '作息设置已保存；' : ''}复习默认间隔结果待核实。请读回当前设置。`
    : repetition.observed ? observedMessage('复习默认间隔', repetition.differences.map(({ field, value }) =>
      `第 ${repetitionFields.indexOf(field) + 1} 轮为 ${value} 天`))
    : repetition.error?.message && (repetitionFailed
      ? `作息设置已保存；${repetition.error.message}` : repetition.error.message);
  const saveLabel = saving ? '保存中…'
    : schedule.observed === 'different' || repetition.observed === 'different' ? '按当前版本保存' : '保存';

  return <Dialog title="时长与偏好" open={open} close={close} onClosed={onClosed} restoreFocus={restoreFocus} busy={busy} design>
    <form className="schedule-preference-form" noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
      <PreferenceFields form={form} disabled={suspended || busy || schedule.saved || !!schedule.uncertain || schedule.observed === 'matches' || schedule.conflict}
        status={schedule.status && <UiStatusPill kind={schedule.status} />} />
      {settingsMessage && <PreferenceNotice message={settingsMessage}
        action={schedule.conflict ? '读回作息设置' : schedule.recovery.required ? '读回' : undefined}
        disabled={suspended || busy} onAction={schedule.conflict ? () => void resolveConflict('settings') : () => void schedule.recovery.read()} />}
      <RepetitionFields form={repetitionForm} disabled={suspended || busy || repetition.saved || !!repetition.uncertain || repetition.observed === 'matches' || !!repetition.conflict}
        status={repetition.status && <UiStatusPill kind={repetition.status} />} />
      {repetitionMessage && <PreferenceNotice message={repetitionMessage}
        action={repetition.conflict ? '采用最新版本' : repetition.recovery.required ? '读回' : undefined}
        disabled={suspended || busy}
        onAction={repetition.conflict ? () => void resolveConflict('repetition') : () => void repetition.recovery.read()} />}
      {(readError ?? schedule.recovery.error?.message ?? repetition.recovery.error?.message) &&
        <p className="schedule-preference-notice" role="alert">{readError ?? schedule.recovery.error?.message ?? repetition.recovery.error?.message}</p>}
      <div className="schedule-preference-actions">
        <Button type="button" variant="outline" ref={closeButton} onClick={close} disabled={busy}>{partial || schedule.observed || repetition.observed ? '关闭' : '取消'}</Button>
        <Button type="submit" ref={saveButton} disabled={blocked || !attempted}>{saveLabel}</Button>
      </div>
    </form>
  </Dialog>;
}

function observedMessage(group: string, differences: string[]) {
  return differences.length
    ? `当前${differences.join('、')}。原请求结果仍待核实，已保留修改供再次保存。`
    : `当前${group}已符合修改，原请求结果仍待核实。`;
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
