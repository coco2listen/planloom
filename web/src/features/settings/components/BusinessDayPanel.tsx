import { displayMonthDay } from '../../../lib/business-time';
import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { useMutation } from '@tanstack/react-query';
import { DesignAlert, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Button } from '../../../components/ui/button';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { ProblemError } from '../../../lib/http';
import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import { updateBusinessDaySettings, useGetBusinessDaySettings, useListTimeZones } from '../api/settings';
import type { BusinessDaySettingsVO, BusinessDaySettingsOutcomeVO, UpdateBusinessDaySettingsDTO } from '../types/settings';
import { BusinessDayConflictSegments } from './BusinessDayConflictSegments';
import { BusinessTimeZonePicker } from './BusinessTimeZonePicker';
import { SettingsReadState } from './SettingsReadState';
import './BusinessDayPanel.css';

const wholeHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00');

type Configuration = Pick<UpdateBusinessDaySettingsDTO, 'zoneId' | 'boundaryTime'>;
type ConfigurationField = keyof Configuration;
type Choice = 'current' | 'mine';
type Conflict = { latest: BusinessDaySettingsVO; fields: ConfigurationField[]; choices: Partial<Record<ConfigurationField, Choice>> };
type Edit = { base: BusinessDaySettingsVO; value: Configuration; conflict?: Conflict };
type Notice = { title: string; dates?: string[]; readBack?: 'uncertain' | 'conflict' };
const configurationFields = ['zoneId', 'boundaryTime'] as const;
const fieldLabels: Record<ConfigurationField, string> = { zoneId: '业务时区', boundaryTime: '日界' };

function sameConfig(first: Configuration, second: Configuration) {
  return first.zoneId === second.zoneId && first.boundaryTime === second.boundaryTime;
}

function selectedConfiguration({ value, conflict }: Edit): Configuration {
  const selected = { ...value };
  if (conflict) {
    for (const field of conflict.fields) {
      if (conflict.choices[field] === 'current') selected[field] = conflict.latest.lastSaved[field];
    }
  }
  return selected;
}

function mergeConfiguration(edit: Edit, latest: BusinessDaySettingsVO): Edit {
  const base = edit.conflict?.latest ?? edit.base;
  const previous = base.lastSaved;
  const next = latest.lastSaved;
  const value = selectedConfiguration(edit);
  const fields = configurationFields.filter(field =>
    value[field] !== previous[field] && next[field] !== previous[field] && value[field] !== next[field]);
  for (const field of configurationFields) {
    if (value[field] === previous[field]) value[field] = next[field];
  }
  return fields.length
    ? { ...edit, base, value, conflict: { latest, fields, choices: {} } }
    : { ...edit, base: latest, value, conflict: undefined };
}

export function BusinessDayPanel({ workspaceReady, canChange, degraded }: {
  workspaceReady: boolean; canChange: boolean; degraded: boolean;
}) {
  const read = useGetBusinessDaySettings({ enabled: workspaceReady, refetchInterval: 15_000 });
  const data = read.data?.data.data;
  const [edit, setEdit] = useState<Edit>();
  const [notice, setNotice] = useState<Notice>();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [readingBack, setReadingBack] = useState(false);
  const [observed, setObserved] = useState<string>();
  const form = useRef<HTMLFormElement>(null);
  const zoneInput = useRef<HTMLInputElement>(null);
  const boundaryInput = useRef<HTMLSelectElement>(null);
  const lastChanged = useRef<ConfigurationField>('zoneId');
  const restoreFocus = useRef(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const firstChoice = useRef<HTMLButtonElement>(null);
  const reading = useRef(false);
  const workspace = useRef(getWorkspaceAdmission().workspace?.path);
  const { toast, showToast, dismissToast } = useDesignToast();
  const save = useMutation({
    mutationFn: updateBusinessDaySettings,
    onSuccess: async (response) => {
      await read.refetch();
      clearDraft();
      showToast({ kind: 'success', message: outcomeMessage(response.data.data) });
    },
    onError: error => {
      setObserved(undefined);
      setNotice(saveFailure(error));
      setNoticeOpen(true);
    },
  });
  const editable = canChange && !read.isError && data?.allowedActions.includes('CHANGE') === true;
  const busy = save.isPending || readingBack;
  const focusLastChanged = useCallback(() => {
    const field = lastChanged.current === 'zoneId' ? zoneInput.current : boundaryInput.current;
    if (field && !field.disabled) field.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!restoreFocus.current || busy || edit || !editable) return;
    // 等选择器同步禁用状态后，再恢复被移除按钮的焦点。
    const frame = requestAnimationFrame(() => {
      restoreFocus.current = false;
      if (document.activeElement === document.body) focusLastChanged();
    });
    return () => cancelAnimationFrame(frame);
  }, [busy, edit, editable, focusLastChanged]);

  function clearDraft() {
    restoreFocus.current = document.activeElement === document.body || !!form.current?.contains(document.activeElement);
    setEdit(undefined);
    setNotice(undefined);
    setNoticeOpen(false);
    setObserved(undefined);
  }

  function change(field: ConfigurationField, value: string) {
    if (!data || !editable || busy || notice?.readBack === 'uncertain') return;
    const { zoneId, boundaryTime } = edit?.value ?? data.lastSaved;
    const next = { zoneId, boundaryTime, [field]: value };
    lastChanged.current = field;
    dismissToast();
    if (!edit?.conflict && sameConfig(next, edit?.base.lastSaved ?? data.lastSaved)) {
      clearDraft();
      return;
    }
    setEdit({ ...edit, base: edit?.base ?? data, value: next });
  }

  function stageCancellation() {
    if (!data || !editable || busy || edit) return;
    const { zoneId, boundaryTime } = data.current;
    lastChanged.current = zoneId === data.lastSaved.zoneId ? 'boundaryTime' : 'zoneId';
    dismissToast();
    setEdit({ base: data, value: { zoneId, boundaryTime } });
    focusLastChanged();
  }

  async function readBack() {
    if (!edit || !notice?.readBack || reading.current || !canChange) return;
    reading.current = true;
    setReadingBack(true);
    try {
      if (!workspace.current || getWorkspaceAdmission().workspace?.path !== workspace.current) {
        throw new Error('请切回原规划空间。');
      }
      const latest = (await read.refetch({ throwOnError: true })).data!.data.data;
      if (getWorkspaceAdmission().workspace?.path !== workspace.current) throw new Error('请切回原规划空间。');
      const merged = mergeConfiguration(edit, latest);
      if (notice.readBack === 'uncertain') {
        const requested = selectedConfiguration(edit);
        const matches = sameConfig(requested, latest.lastSaved);
        const pending = latest.lastSaved.effectiveFromDate !== latest.current.effectiveFromDate;
        const fact = pending ? `目前已安排于 ${displayMonthDay(latest.lastSaved.effectiveFromDate)}起生效` : '目前已生效';
        setObserved(matches ? `所改设置${fact}，原请求结果仍待核实。`
          : `当前日界为 ${latest.current.boundaryTime}（${latest.current.zoneId}），最后保存为 ${latest.lastSaved.boundaryTime}（${latest.lastSaved.zoneId}）。原请求结果仍待核实。`);
        setEdit(matches ? { base: latest, value: requested } : merged);
      } else {
        if (!merged.conflict && sameConfig(merged.value, latest.lastSaved)) {
          clearDraft();
          return;
        }
        setEdit(merged);
      }
      setNotice(undefined);
      setNoticeOpen(false);
    } catch {
      // 保留读回入口，直到能够重新确认已保存的配置。
      setNotice({ ...notice, title: '读回失败，请重新读取' });
    } finally {
      reading.current = false;
      setReadingBack(false);
    }
  }

  function choose(field: ConfigurationField, choice: Choice) {
    if (!edit?.conflict) return;
    const conflict = { ...edit.conflict, choices: { ...edit.conflict.choices, [field]: choice } };
    const resolved = { ...edit, conflict };
    if (conflict.fields.every(key => conflict.choices[key])
      && sameConfig(selectedConfiguration(resolved), conflict.latest.lastSaved)) {
      clearDraft();
    } else {
      setEdit(resolved);
    }
  }

  return <>
    <h2 className="section-title">业务日期</h2>
    <section className="stack settings-business-panel">
      {!degraded && <SettingsReadState read={read} label="正在读取业务日期" rows={2}
        failure="无法读取业务日期设置。" stale />}
      {data && <BusinessDayEditor data={data} edit={edit} canChange={editable} busy={busy}
        locked={notice?.readBack === 'uncertain'} submitRef={submitButton} firstChoiceRef={firstChoice}
        formRef={form} zoneInput={zoneInput} boundaryInput={boundaryInput}
        change={change} choose={choose} cancel={clearDraft} cancelScheduled={stageCancellation}
        submit={() => {
          if (!edit) return;
          if (notice?.readBack) setNoticeOpen(true);
          else {
            const payload = { ...selectedConfiguration(edit), baseVersion: (edit.conflict?.latest ?? edit.base).version };
            workspace.current = getWorkspaceAdmission().workspace?.path;
            save.mutate(payload);
          }
        }} />}
      {observed && <p role="status">{observed}</p>}
    </section>
    {notice && <DesignAlert open={noticeOpen} kind="error" className="settings-surface" title={notice.title}
      objects={notice.dates?.map(date => <li key={date}><time dateTime={date}>{displayMonthDay(date)}</time></li>)}
      onClose={() => setNoticeOpen(false)}
      fallbackFocus={() => {
        const target = firstChoice.current && !firstChoice.current.disabled ? firstChoice.current : submitButton.current;
        if (target && !target.disabled) target.focus({ preventScroll: true });
        else focusLastChanged();
      }}
      action={notice.readBack ? '读回当前配置' : undefined} actionBusy={readingBack} confirm={() => void readBack()} />}
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}

function BusinessDayEditor({ data, edit, canChange, busy, locked, submitRef, firstChoiceRef, formRef, zoneInput,
  boundaryInput, change, choose, cancel, cancelScheduled, submit }: {
  data: BusinessDaySettingsVO; edit?: Edit; canChange: boolean; busy: boolean; locked: boolean;
  submitRef: RefObject<HTMLButtonElement | null>; firstChoiceRef: RefObject<HTMLButtonElement | null>;
  formRef: RefObject<HTMLFormElement | null>; zoneInput: RefObject<HTMLInputElement | null>;
  boundaryInput: RefObject<HTMLSelectElement | null>;
  change: (field: ConfigurationField, value: string) => void;
  choose: (field: ConfigurationField, choice: Choice) => void;
  cancel: () => void; cancelScheduled: () => void; submit: () => void;
}) {
  const boundaryId = useId();
  const [zoneListOpen, setZoneListOpen] = useState(false);
  const zones = useListTimeZones();
  const items = zones.data?.data.data.items ?? [];
  const conflict = edit?.conflict;
  const { current, lastSaved } = conflict?.latest ?? edit?.base ?? data;
  const value = edit ? selectedConfiguration(edit) : lastSaved;
  const { boundaryTime, zoneId } = value;
  const hasZone = items.some(item => item.zoneId === zoneId);
  const fractionalCurrent = current.effectiveFromDate !== lastSaved.effectiveFromDate
    && !wholeHours.includes(current.boundaryTime) && current.zoneId === zoneId ? current.boundaryTime : undefined;
  const validBoundary = wholeHours.includes(boundaryTime) || boundaryTime === fractionalCurrent;
  const awaitingChoice = conflict?.fields.some(field => !conflict.choices[field]);
  const canSave = !!edit && canChange && !busy && !awaitingChoice
    && !zones.isError && hasZone && validBoundary && !sameConfig(value, lastSaved);
  const scheduledDate = data.lastSaved.effectiveFromDate !== data.current.effectiveFromDate
    ? data.lastSaved.effectiveFromDate : undefined;

  return <>
    <form ref={formRef} className="settings-business-editor" onSubmit={event => {
      event.preventDefault();
      if (canSave) {
        setZoneListOpen(false);
        submit();
      }
    }}>
      <FieldGroup className="settings-business-fields">
        <BusinessTimeZonePicker items={items} value={zoneId} loading={zones.isPending} inputRef={zoneInput}
          open={zoneListOpen} onOpenChange={setZoneListOpen}
          disabled={!canChange || locked || busy || conflict?.fields.includes('zoneId') === true || zones.isError}
          onChange={value => change('zoneId', value)}>
          <Field>
            <FieldLabel htmlFor={boundaryId}>日界</FieldLabel>
            <NativeSelect id={boundaryId} ref={boundaryInput} className="w-full" aria-label="日界（整点）"
              value={boundaryTime} disabled={!canChange || locked || busy || conflict?.fields.includes('boundaryTime')}
              onChange={event => change('boundaryTime', event.target.value)}>
              {!validBoundary && <NativeSelectOption value={boundaryTime} disabled>{boundaryTime}</NativeSelectOption>}
              {fractionalCurrent && <NativeSelectOption value={fractionalCurrent}>{fractionalCurrent}（当前值）</NativeSelectOption>}
              {wholeHours.map(hour => <NativeSelectOption key={hour}>{hour}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        </BusinessTimeZonePicker>
      </FieldGroup>
      {scheduledDate && <div className="row settings-business-scheduled">
        <span role="status"><time dateTime={scheduledDate}>{displayMonthDay(scheduledDate)}</time>起生效</span>
        {!edit && <Button type="button" variant="ghost" size="sm" disabled={!canChange || busy}
          onClick={() => { setZoneListOpen(false); cancelScheduled(); }}>取消安排</Button>}
      </div>}
      {edit && conflict && <div className="settings-business-conflicts">
        {conflict.fields.map((field, index) => <div key={field} className="settings-business-conflict">
          <span>{fieldLabels[field]}冲突</span>
          <BusinessDayConflictSegments<Choice> label={fieldLabels[field] + '冲突'} value={conflict.choices[field]}
            disabled={!canChange || locked || busy} firstChoiceRef={index === 0 ? firstChoiceRef : undefined}
            onChange={choice => choose(field, choice)} options={[
              { value: 'current', label: <><span>当前值</span> <strong>{lastSaved[field]}</strong>
                {' '}<time dateTime={lastSaved.effectiveFromDate}>{displayMonthDay(lastSaved.effectiveFromDate)}起生效</time></> },
              { value: 'mine', label: <><span>我的修改</span> <strong>{edit.value[field]}</strong></> },
            ]} />
        </div>)}
      </div>}
      {edit && <div className="row justify-end settings-business-actions">
        <Button type="button" variant="ghost" disabled={busy} onClick={() => { setZoneListOpen(false); cancel(); }}>取消</Button>
        <Button type="submit" ref={submitRef} disabled={!canSave}>
          {busy && <LoaderCircle data-icon="inline-start" aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}保存
        </Button>
      </div>}
    </form>
    {zones.isError && <SettingsReadState read={zones} label="正在读取时区" rows={1} failure="无法读取时区列表。" />}
  </>;
}

function saveFailure(error: unknown): Notice {
  if (isUncertainWrite(error)) return { title: '保存结果不确定', readBack: 'uncertain' };
  if (error instanceof ProblemError) {
    switch (error.problem.code) {
      case 'SCHEDULE_EXCEPTION_INVALID': {
        const dates = error.problem.affectedDates ?? [];
        return { title: dates.length ? `${dates.length} 条作息例外与新设置冲突` : '作息例外与新设置冲突', dates };
      }
      case 'INVALID_INTERVAL': return { title: '业务日区间不合法' };
      case 'VERSION_CONFLICT': return { title: '设置已在别处修改', readBack: 'conflict' };
      case 'NO_CHANGE': return { title: '设置没有变化' };
    }
  }
  return { title: '无法保存业务日期设置' };
}

function outcomeMessage(result: BusinessDaySettingsOutcomeVO) {
  switch (result.outcome) {
    case 'IMMEDIATE': return '已保存，立即生效';
    case 'SCHEDULED': return `已保存，${displayMonthDay(result.effectiveFromDate)}起生效`;
    case 'CANCELLED': return `已取消 ${displayMonthDay(result.effectiveFromDate)}起的修改`;
  }
}
