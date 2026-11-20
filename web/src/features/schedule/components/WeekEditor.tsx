import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { previewWeekTemplate, saveWeekTemplate, updateScheduleSettings } from '../../../api/generated/endpoints';
import type {
  SchedulePageVO, ScheduleSettingsVO, UpdateScheduleSettingsDTO, WeekTemplateDraftDTO, WeekTemplateSlotDTO,
} from '../../../api/generated/model';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { ProblemError, TransportError } from '../../../lib/http';
import { weekdayOf, weekdays } from './schedulePresentation';

export function WeekEditor({ page, nextDate, close, reload, saved }: {
  page: SchedulePageVO; nextDate: string; close: () => void; reload: () => Promise<void>; saved: () => void;
}) {
  const template = page.template ?? page.exampleTemplate;
  const [day, setDay] = useState(weekdayOf(page.selectedDay.businessDate));
  const [draft, setDraft] = useState<WeekTemplateDraftDTO>(() => ({
    baseCurrentVersionId: page.currentVersion?.versionId ?? null,
    basePendingVersionId: page.pendingVersion?.versionId ?? null,
    basePendingVersion: page.pendingVersion?.version ?? null,
    effectiveFromDate: page.pendingVersion?.effectiveFromDate ?? nextDate,
    slots: (template?.slots ?? []).map(({ weekday, start, end, activityTag, activityName, fixedOccupied }) =>
      ({ weekday, start, end, activityTagId: activityTag.activityTagId, activityName, fixedOccupied })),
  }));
  const [preferences, setPreferences] = useState(page.settings);
  const [preferencesSaved, setPreferencesSaved] = useState(false);
  const [copyTargets, setCopyTargets] = useState<number[]>([]);
  const [mustPreview, setMustPreview] = useState(false);
  const [mustRead, setMustRead] = useState(false);
  const weekKey = useIdempotencyKey();
  const preferencesKey = useIdempotencyKey();
  const preview = useMutation({ mutationFn: (data: WeekTemplateDraftDTO) => previewWeekTemplate(data) });
  const weekSave = useMutation({
    mutationFn: (basis: string) => {
      const payload = { ...draft, previewBasis: basis };
      return saveWeekTemplate(payload, weekKey.headers(payload));
    },
    onError: (error) => {
      if (error instanceof ProblemError && ['WEEK_TEMPLATE_CHANGED', 'PREVIEW_OUTDATED'].includes(error.problem.code)) setMustPreview(true);
      if (error instanceof TransportError && error.uncertain) setMustRead(true);
    },
  });
  const settingsSave = useMutation({
    mutationFn: (payload: UpdateScheduleSettingsDTO) => updateScheduleSettings(payload, preferencesKey.headers(payload)),
    onSuccess: (response) => {
      setPreferences(response.data.data);
      setPreferencesSaved(true);
    },
    onError: (error) => { if (error instanceof TransportError && error.uncertain) setMustRead(true); },
  });
  const busy = preview.isPending || weekSave.isPending || settingsSave.isPending;
  const previewData = preview.data?.data.data;
  const tags = page.activityTags.filter((tag) => !tag.disabledAt);
  const sameSettings = ['focusMinutes', 'restMinutes', 'researchAdviceEnabled'].every((field) =>
    preferences[field as keyof ScheduleSettingsVO] === page.settings[field as keyof ScheduleSettingsVO]);

  function updateDraft(value: WeekTemplateDraftDTO) {
    setDraft(value);
    preview.reset();
    weekSave.reset();
    setMustPreview(false);
  }

  function editSlot(index: number, update: Partial<WeekTemplateSlotDTO>) {
    updateDraft({ ...draft, slots: draft.slots.map((slot, offset) => offset === index ? { ...slot, ...update } : slot) });
  }

  const visibleSlots = draft.slots.map((slot, index) => ({ slot, index })).filter(({ slot }) => slot.weekday === day);
  const pendingHeader = preferencesSaved ? '规划偏好已保存' : null;
  async function save() {
    if (!previewData || busy || mustRead) return;
    const alreadySavedTemplate = weekSave.isSuccess;
    const writes = [];
    if (!alreadySavedTemplate) writes.push(weekSave.mutateAsync(previewData.previewBasis));
    if (!sameSettings && !preferencesSaved) writes.push(settingsSave.mutateAsync({
      baseVersion: preferences.version, focusMinutes: preferences.focusMinutes, restMinutes: preferences.restMinutes,
      researchAdviceEnabled: preferences.researchAdviceEnabled,
    }));
    const results = await Promise.allSettled(writes);
    await reload();
    if (results.every((result) => result.status === 'fulfilled')) saved();
    else if (results.length === 2 && results[0].status === 'rejected' && results[1].status === 'fulfilled') preview.reset();
  }

  return <Dialog title="编辑周模板" close={close} busy={busy}>
    {!page.configured && <p className="muted">从示例周模板开始，确认保存后才会建立作息配置。</p>}
    <div className="row" aria-label="编辑星期">
      {weekdays.map((name, index) => <button className={day === index + 1 ? 'button-primary' : 'button-secondary'}
        aria-pressed={day === index + 1} key={name} onClick={() => setDay(index + 1)}>{name}</button>)}
    </div>
    <fieldset className="stack" disabled={busy || mustRead || weekSave.isSuccess}>
      {visibleSlots.map(({ slot, index }, position) => <div className="schedule-slot-form" key={index}>
        <label className="field"><span>开始</span><input aria-label={`时段 ${position + 1} 开始`} type="time" value={slot.start}
          onChange={(event) => editSlot(index, { start: event.target.value })} /></label>
        <label className="field"><span>结束</span><input aria-label={`时段 ${position + 1} 结束`} type="time" value={slot.end}
          onChange={(event) => editSlot(index, { end: event.target.value })} /></label>
        <label className="field"><span>活动标签</span><select aria-label={`时段 ${position + 1} 活动标签`} value={slot.activityTagId}
          onChange={(event) => editSlot(index, { activityTagId: event.target.value })}>
          {tags.map((tag) => <option value={tag.activityTagId} key={tag.activityTagId}>{tag.name}</option>)}
        </select></label>
        <label className="field"><span>具体名称</span><input aria-label={`时段 ${position + 1} 具体名称`} value={slot.activityName ?? ''} maxLength={200}
          onChange={(event) => editSlot(index, { activityName: event.target.value || null })} /></label>
        <label className="row"><input type="checkbox" checked={slot.fixedOccupied} onChange={(event) => editSlot(index, { fixedOccupied: event.target.checked })} />固定占用</label>
        <button className="button-secondary" onClick={() => updateDraft({ ...draft, slots: draft.slots.filter((_, offset) => offset !== index) })} aria-label={`删除时段 ${position + 1}`}>删除</button>
      </div>)}
      <div className="row">
        <button className="button-secondary" disabled={!tags.length} onClick={() => updateDraft({ ...draft, slots: [...draft.slots, {
          weekday: day, start: page.dayBoundary.localTime, end: page.dayBoundary.localTime,
          activityTagId: tags[0].activityTagId, fixedOccupied: false,
        }] })}>新增时段</button>
      </div>
      <details>
        <summary>复制到其他星期</summary>
        <div className="row">
          {weekdays.map((name, index) => index + 1 !== day && <label className="row" key={name}>
            <input type="checkbox" checked={copyTargets.includes(index + 1)} onChange={(event) =>
              setCopyTargets((dates) => event.target.checked ? [...dates, index + 1] : dates.filter((value) => value !== index + 1))} />{name}
          </label>)}
          <button className="button-secondary" disabled={!copyTargets.length || !visibleSlots.length} onClick={() => {
            updateDraft({
              ...draft,
              slots: [...draft.slots.filter((slot) => !copyTargets.includes(slot.weekday)),
                ...copyTargets.flatMap((weekday) => visibleSlots.map(({ slot }) => ({ ...slot, weekday })))],
            });
            setCopyTargets([]);
          }}>确认复制</button>
        </div>
      </details>
      <label className="field"><span>生效日期</span><input type="date" min={nextDate} value={draft.effectiveFromDate}
        onChange={(event) => updateDraft({ ...draft, effectiveFromDate: event.target.value })} /></label>
    </fieldset>
    <details>
      <summary>同时编辑规划偏好</summary>
      <PreferenceFields value={preferences} onChange={(value) => {
        setPreferences(value);
        setPreferencesSaved(false);
        settingsSave.reset();
        if (!weekSave.isSuccess) preview.reset();
      }} disabled={busy || mustRead} />
    </details>
    {pendingHeader && <p role="status">{pendingHeader}</p>}
    {weekSave.isSuccess && <p role="status">周模板已保存</p>}
    {previewData && <section className="panel stack" aria-label="保存生效预览">
      <strong>生效日期　{previewData.effectiveFromDate}</strong>
      {previewData.firstEffectiveDates.map(({ weekday, date }) => <p key={weekday}>
        {weekdays[weekday - 1]}初次生效 {date} · 预算变化 {previewData.totalDeltaMinutesByWeekday[weekday - 1]} 分钟
      </p>)}
      {previewData.budgetDeltas.map(({ weekday, activityTag, deltaMinutes }) => <p key={weekday + activityTag.activityTagId}>
        {weekdays[weekday - 1]} · {activityTag.name} · {deltaMinutes > 0 ? '+' : ''}{deltaMinutes} 分钟
      </p>)}
      {!previewData.coverage.complete && <Feedback>周模板的时段存在缺口或重叠。</Feedback>}
    </section>}
    <Feedback error={preview.error ?? weekSave.error} />
    <Feedback error={settingsSave.error} />
    {mustRead && <button className="button-secondary" onClick={async () => { await reload(); setMustRead(false); }}>读回作息配置</button>}
    <div className="row justify-end">
      <button className="button-secondary" onClick={close} disabled={busy}>取消</button>
      <button className="button-secondary" disabled={busy || mustRead || !draft.effectiveFromDate || !draft.slots.length || weekSave.isSuccess}
        onClick={() => {
          if (mustPreview) {
            setDraft({ ...draft, baseCurrentVersionId: page.currentVersion?.versionId ?? null,
              basePendingVersionId: page.pendingVersion?.versionId ?? null, basePendingVersion: page.pendingVersion?.version ?? null });
            setMustPreview(false);
            weekSave.reset();
            preview.reset();
            return;
          }
          preview.mutate(draft);
        }}>{mustPreview ? '采用最新版本作为编辑依据' : '预览生效'}</button>
      <button className="button-primary" disabled={busy || mustRead || mustPreview || !previewData?.coverage.complete}
        onClick={() => void save()}>确认保存</button>
    </div>
  </Dialog>;
}

export function PreferenceFields({ value, onChange, disabled }: {
  value: ScheduleSettingsVO; onChange: (value: ScheduleSettingsVO) => void; disabled?: boolean;
}) {
  return <fieldset className="stack" disabled={disabled}>
    <div className="field-pair">
      <label className="field"><span>默认专注时长（分钟）</span><input type="number" min="1" required
        value={value.focusMinutes} onChange={(event) => onChange({ ...value, focusMinutes: Number(event.target.value) })} /></label>
      <label className="field"><span>默认休息时长（分钟）</span><input type="number" min="0" required
        value={value.restMinutes} onChange={(event) => onChange({ ...value, restMinutes: Number(event.target.value) })} /></label>
    </div>
    <label className="row"><input type="checkbox" checked={value.researchAdviceEnabled}
      onChange={(event) => onChange({ ...value, researchAdviceEnabled: event.target.checked })} />允许 AI 参考研究建议</label>
  </fieldset>;
}
