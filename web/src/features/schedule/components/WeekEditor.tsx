import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { previewWeekTemplate, saveWeekTemplate, updateScheduleSettings } from '../api/schedule';
import { weekTemplateDraftSchema, saveWeekTemplateSchema } from '../api/validation';
import type {
  SaveWeekTemplateDTO, SchedulePageVO, UpdateScheduleSettingsDTO, WeekTemplateDraftDTO, WeekTemplateSlotDTO,
} from '../types/schedule';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { ProblemError } from '../../../lib/http';
import type { CoverageIssueVO } from '../../../types/api';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { Button } from '../../../components/ui/button';
import { PreferenceFields, preferenceValues, usePreferenceFields } from './PreferenceFields';
import { RepetitionFields, type RepetitionEditor } from '../../repetition/components/RepetitionFields';
import { weekdayOf, weekdays } from './schedulePresentation';

export function WeekEditor({ page, nextDate, close, reload, readLatest, saved, suspended, repetition, partiallySaved }: {
  suspended: boolean;
  repetition: RepetitionEditor;
  partiallySaved: (result: { weekEffectiveFrom?: string; preferences: boolean }) => void;
  page: SchedulePageVO; nextDate: string; close: () => void; reload: () => Promise<void>; readLatest: () => Promise<unknown>; saved: () => void;
}) {
  const template = page.template ?? page.exampleTemplate;
  const [day, setDay] = useState(weekdayOf(page.selectedDay.businessDate));
  const draftFields = useForm<WeekTemplateDraftDTO>({
    resolver: zodResolver(weekTemplateDraftSchema),
    defaultValues: {
    baseCurrentVersionId: page.currentVersion?.versionId ?? null,
    basePendingVersionId: page.pendingVersion?.versionId ?? null,
    basePendingVersion: page.pendingVersion?.version ?? null,
    effectiveFromDate: page.pendingVersion?.effectiveFromDate ?? nextDate,
    slots: (template?.slots ?? []).map(({ weekday, start, end, activityTag, activityName, fixedOccupied }) =>
      ({ weekday, start, end, activityTagId: activityTag.activityTagId, activityName, fixedOccupied })),
    },
  });
  const draft = draftFields.watch();
  const { isDirty: weekEdited } = draftFields.formState;
  const preferenceFields = usePreferenceFields(page.settings);
  const { dirtyFields: preferenceEdits } = preferenceFields.formState;
  const [repetitionSaved, setRepetitionSaved] = useState(false);
  const [preferencesSaved, setPreferencesSaved] = useState(false);
  const [copyTargets, setCopyTargets] = useState<number[]>([]);
  const [mustPreview, setMustPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const recovery = useWriteReadBack(readLatest);
  const weekKey = useIdempotencyKey();
  const preferencesKey = useIdempotencyKey();
  const preview = useMutation({ mutationFn: (data: WeekTemplateDraftDTO) => previewWeekTemplate(data) });
  const weekSave = useMutation({
    mutationFn: (payload: SaveWeekTemplateDTO) => saveWeekTemplate(saveWeekTemplateSchema.parse(payload), weekKey.headers(payload).headers),
    onError: (error) => {
      if (error instanceof ProblemError && ['WEEK_TEMPLATE_CHANGED', 'PREVIEW_OUTDATED'].includes(error.problem.code)) setMustPreview(true);
      recovery.requireFor(error);
    },
  });
  const settingsSave = useMutation({
    mutationFn: (payload: UpdateScheduleSettingsDTO) => updateScheduleSettings(payload, preferencesKey.headers(payload).headers),
    onSuccess: (response) => {
      preferenceFields.reset(preferenceValues(response.data.data));
      setPreferencesSaved(true);
    },
    onError: recovery.requireFor,
  });
  const settingsConflict = settingsSave.error instanceof ProblemError
    && settingsSave.error.problem.code === 'VERSION_CONFLICT';
  const weekRetry = isUncertainWrite(weekSave.error) ? weekSave.variables : undefined;
  const preferencesRetry = isUncertainWrite(settingsSave.error) ? settingsSave.variables : undefined;
  const retrying = !!weekRetry || !!preferencesRetry || !!repetition.retry;
  const readRequired = recovery.required || repetition.recovery.required;
  const weekCompleted = weekSave.isSuccess;
  const busy = saving || preview.isPending || recovery.reading || repetition.recovery.reading;
  const previewData = preview.data?.data.data;
  const coverageIssues: CoverageIssueVO[] | undefined = preview.error instanceof ProblemError ? preview.error.problem.coverageIssues : undefined;
  const tags = page.activityTags.filter((tag) => !tag.disabledAt);
  function preferencesPatch(): UpdateScheduleSettingsDTO {
    const values = preferenceFields.getValues();
    return {
      baseVersion: values.baseVersion,
      ...(preferenceEdits.focusMinutes && { focusMinutes: values.focusMinutes }),
      ...(preferenceEdits.restMinutes && { restMinutes: values.restMinutes }),
      ...(preferenceEdits.researchAdviceEnabled && { researchAdviceEnabled: values.researchAdviceEnabled }),
    };
  }

  function rebasePreferences() {
    const edits = preferencesPatch();
    preferenceFields.reset(preferenceValues(page.settings));
    if (edits.focusMinutes !== undefined) preferenceFields.setValue('focusMinutes', edits.focusMinutes, { shouldDirty: true });
    if (edits.restMinutes !== undefined) preferenceFields.setValue('restMinutes', edits.restMinutes, { shouldDirty: true });
    if (edits.researchAdviceEnabled !== undefined) {
      preferenceFields.setValue('researchAdviceEnabled', edits.researchAdviceEnabled, { shouldDirty: true });
    }
    settingsSave.reset();
  }

  function updateDraft(value: WeekTemplateDraftDTO) {
    draftFields.reset(value, { keepDefaultValues: true });
    preview.reset();
    weekSave.reset();
    setMustPreview(false);
  }

  function editSlot(index: number, update: Partial<WeekTemplateSlotDTO>) {
    updateDraft({ ...draft, slots: draft.slots.map((slot, offset) => offset === index ? { ...slot, ...update } : slot) });
  }

  const visibleSlots = draft.slots.map((slot, index) => ({ slot, index })).filter(({ slot }) => slot.weekday === day);
  const editingPreferences = Object.keys(preferenceEdits).length > 0 && !preferencesSaved;
  const editingRepetition = repetition.changed.length > 0 && !repetitionSaved;
  const configureExample = !page.configured && !editingPreferences && !editingRepetition
    && !preferencesSaved && !repetitionSaved;
  const needsWeek = !weekCompleted && (weekEdited || configureExample);

  async function save() {
    if (suspended || busy || readRequired || (!previewData && !retrying && needsWeek)) return;
    setSaving(true);
    try {
      if (!retrying && editingPreferences && !await preferenceFields.trigger()) return;
      if (!retrying && editingRepetition && !await repetition.form.trigger()) return;
      const weekRequest = weekRetry ?? (!retrying && needsWeek && previewData
        ? { ...draft, previewBasis: previewData.previewBasis } : undefined);
      const settingsRequest = preferencesRetry ?? (!retrying && editingPreferences ? preferencesPatch() : undefined);
      const repetitionRequest = repetition.retry ?? (!retrying && editingRepetition ? repetition.payload() : undefined);
      const [weekResult, settingsResult, repetitionResult] = await Promise.allSettled([
        weekRequest && weekSave.mutateAsync(weekRequest),
        settingsRequest && settingsSave.mutateAsync(settingsRequest),
        repetitionRequest && repetition.mutation.mutateAsync(repetitionRequest),
      ]);
      await reload();
      const weekFailed = weekResult.status === 'rejected' || (!weekRequest && weekSave.isError);
      const settingsFailed = settingsResult.status === 'rejected' || (!settingsRequest && settingsSave.isError);
      if (repetitionResult.status === 'fulfilled' && repetitionResult.value) {
        repetition.reset(repetitionResult.value.data.data);
        setRepetitionSaved(true);
      }
      if (!weekFailed && !settingsFailed) {
        const weekEffectiveFrom = (weekResult.status === 'fulfilled' && weekResult.value)
          ? weekResult.value.data.data.effectiveFromDate : weekSave.data?.data.data.effectiveFromDate;
        const committedPreferences = preferencesSaved || (settingsResult.status === 'fulfilled' && !!settingsResult.value);
        if (repetitionResult.status === 'rejected' && (weekEffectiveFrom || committedPreferences)) {
          partiallySaved({ weekEffectiveFrom, preferences: committedPreferences });
        } else if (repetitionResult.status === 'fulfilled' && (repetitionRequest || !repetition.mutation.isError)) {
          saved();
        }
      } else if (settingsRequest && settingsResult.status === 'fulfilled' && weekFailed
        && !(weekResult.status === 'rejected' && isUncertainWrite(weekResult.reason))) {
        preview.reset();
      }
    } finally {
      setSaving(false);
    }
  }

  return <Dialog title="编辑周模板" close={close} busy={busy}>
    {!page.configured && <p className="muted">从示例周模板开始，确认保存后才会建立作息配置。</p>}
    <div className="row" aria-label="编辑星期">
      {weekdays.map((name, index) => <button className={day === index + 1 ? 'button-primary' : 'button-secondary'}
        aria-pressed={day === index + 1} key={name} onClick={() => setDay(index + 1)}>{name}</button>)}
    </div>
    <fieldset className="stack" disabled={suspended || busy || retrying || weekSave.isSuccess}>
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
      <PreferenceFields form={preferenceFields} onChange={() => {
        setPreferencesSaved(false);
        settingsSave.reset();
        if (!weekSave.isSuccess) preview.reset();
      }} disabled={suspended || busy || retrying || preferencesSaved} />
      <RepetitionFields editor={repetition} disabled={suspended || busy || retrying || repetitionSaved}
        onChange={() => { if (!repetition.conflict) repetition.mutation.reset(); }} />
    </details>
    {preferencesSaved && <p role="status">规划偏好已保存</p>}
    {repetitionSaved && <p role="status">复习默认间隔已保存</p>}
    {weekSave.isError && <p role="status">周模板{isUncertainWrite(weekSave.error) ? '结果待核实' : '保存失败'}</p>}
    {settingsSave.isError && <p role="status">规划偏好{isUncertainWrite(settingsSave.error) ? '结果待核实' : '保存失败'}</p>}
    {repetition.mutation.isError && <p role="status">复习默认间隔{isUncertainWrite(repetition.mutation.error) ? '结果待核实' : '保存失败'}</p>}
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
    <ContractFormFeedback errors={draftFields.formState.errors} labels={{ slots: '时段', effectiveFromDate: '生效日期' }} />
    <Feedback error={preview.error ?? weekSave.error}>
      {!!coverageIssues?.length && <ul>
        {coverageIssues.map(({ weekday, start, end, kind }) => <li key={`${weekday}-${start}-${end}-${kind}`}>
          {weekday ? weekdays[weekday - 1] + ' ' : ''}{start}–{end} {kind === 'GAP' ? '未覆盖' : '存在重叠'}
        </li>)}
      </ul>}
    </Feedback>
    <Feedback error={settingsSave.error} />
    {settingsConflict && <button className="button-secondary" disabled={suspended || busy || retrying}
      onClick={rebasePreferences}>采用最新规划偏好作为编辑依据</button>}
    <Feedback error={repetition.mutation.error} />
    <Feedback error={repetition.recovery.error} />
    {repetition.conflict && <button className="button-secondary" disabled={suspended || busy}
      onClick={() => repetition.rebase(page.repetitionSettings)}>采用最新间隔作为编辑依据</button>}
    {repetition.recovery.required && <button className="button-secondary" disabled={busy}
      onClick={() => void repetition.recovery.read()}>读回复习默认间隔</button>}
    <Feedback error={recovery.error} />
    {recovery.required && <button className="button-secondary" disabled={recovery.reading}
      onClick={() => void recovery.read()}>读回作息配置</button>}
    <div className="row justify-end">
      <button className="button-secondary" onClick={close} disabled={busy}>取消</button>
      <button className="button-secondary" disabled={suspended || busy || retrying || !draft.effectiveFromDate || !draft.slots.length || weekSave.isSuccess}
        onClick={() => {
          if (mustPreview) {
            updateDraft({ ...draft, baseCurrentVersionId: page.currentVersion?.versionId ?? null,
              basePendingVersionId: page.pendingVersion?.versionId ?? null, basePendingVersion: page.pendingVersion?.version ?? null });
            return;
          }
          void draftFields.handleSubmit((payload) => preview.mutate(payload))();
        }}>{mustPreview ? '采用最新版本作为编辑依据' : '预览生效'}</button>
      <Button disabled={suspended || busy || readRequired || (!retrying && (settingsConflict || !!repetition.conflict || (needsWeek && (mustPreview || !previewData?.coverage.complete))))}
        onClick={() => void save()}>{retrying ? '按原请求重试' : '确认保存'}</Button>
    </div>
  </Dialog>;
}
