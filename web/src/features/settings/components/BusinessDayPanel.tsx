import { displayMonthDay } from '../../../lib/business-time';
import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { useMutation } from '@tanstack/react-query';
import { DesignAlert, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Button } from '../../../components/ui/button';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { ProblemError } from '../../../lib/http';
import { updateBusinessDaySettings, useGetBusinessDaySettings, useListTimeZones } from '../api/settings';
import type { BusinessDaySettingsVO, BusinessDaySettingsOutcomeVO, UpdateBusinessDaySettingsDTO } from '../types/settings';
import { BusinessTimeZonePicker } from './BusinessTimeZonePicker';
import { SettingsReadState } from './SettingsReadState';
import './BusinessDayPanel.css';

const wholeHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00');

type Configuration = Pick<UpdateBusinessDaySettingsDTO, 'zoneId' | 'boundaryTime'>;
type ConfigurationField = keyof Configuration;
type Edit = { base: BusinessDaySettingsVO; value: Configuration };
type Notice = { title: string; dates?: string[] };

function sameConfig(first: Configuration, second: Configuration) {
  return first.zoneId === second.zoneId && first.boundaryTime === second.boundaryTime;
}

export function BusinessDayPanel({ canChange }: { canChange: boolean }) {
  const read = useGetBusinessDaySettings();
  const data = read.data?.data.data;
  const [edit, setEdit] = useState<Edit>();
  const [notice, setNotice] = useState<Notice>();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const zoneInput = useRef<HTMLInputElement>(null);
  const boundaryInput = useRef<HTMLSelectElement>(null);
  const lastChanged = useRef<ConfigurationField>('zoneId');
  const restoreFocus = useRef(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const { toast, showToast, dismissToast } = useDesignToast();
  const save = useMutation({
    mutationFn: updateBusinessDaySettings,
    onSuccess: async (response) => {
      await read.refetch();
      clearDraft();
      showToast({ kind: 'success', message: outcomeMessage(response.data.data) });
    },
    onError: error => {
      setNotice(saveFailure(error));
      setNoticeOpen(true);
    },
  });
  const editable = canChange && !read.isError && data?.allowedActions.includes('CHANGE') === true;
  const busy = save.isPending;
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
  }

  function change(field: ConfigurationField, value: string) {
    if (!data || !editable || busy) return;
    const { zoneId, boundaryTime } = edit?.value ?? data.lastSaved;
    const next = { zoneId, boundaryTime, [field]: value };
    lastChanged.current = field;
    dismissToast();
    if (sameConfig(next, edit?.base.lastSaved ?? data.lastSaved)) {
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

  return <>
    <h2 className="section-title">业务日期</h2>
    <section className="stack settings-business-panel">
      <SettingsReadState read={read} label="正在读取业务日期" rows={2}
        failure="无法读取业务日期设置。" stale />
      {data && <BusinessDayEditor data={data} edit={edit} canChange={editable} busy={busy}
        submitRef={submitButton} formRef={form} zoneInput={zoneInput} boundaryInput={boundaryInput}
        change={change} cancel={clearDraft} cancelScheduled={stageCancellation}
        submit={() => {
          if (!edit) return;
          save.mutate({ ...edit.value, baseVersion: edit.base.version });
        }} />}
    </section>
    {notice && <DesignAlert open={noticeOpen} kind="error" className="settings-surface" title={notice.title}
      objects={notice.dates?.map(date => <li key={date}><time dateTime={date}>{displayMonthDay(date)}</time></li>)}
      onClose={() => setNoticeOpen(false)}
      fallbackFocus={() => {
        if (submitButton.current && !submitButton.current.disabled) submitButton.current.focus({ preventScroll: true });
        else focusLastChanged();
      }} />}
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}

function BusinessDayEditor({ data, edit, canChange, busy, submitRef, formRef, zoneInput,
  boundaryInput, change, cancel, cancelScheduled, submit }: {
  data: BusinessDaySettingsVO; edit?: Edit; canChange: boolean; busy: boolean;
  submitRef: RefObject<HTMLButtonElement | null>;
  formRef: RefObject<HTMLFormElement | null>; zoneInput: RefObject<HTMLInputElement | null>;
  boundaryInput: RefObject<HTMLSelectElement | null>;
  change: (field: ConfigurationField, value: string) => void;
  cancel: () => void; cancelScheduled: () => void; submit: () => void;
}) {
  const boundaryId = useId();
  const [zoneListOpen, setZoneListOpen] = useState(false);
  const zones = useListTimeZones();
  const items = zones.data?.data.data.items ?? [];
  const { current, lastSaved } = edit?.base ?? data;
  const value = edit ? edit.value : lastSaved;
  const { boundaryTime, zoneId } = value;
  const hasZone = items.some(item => item.zoneId === zoneId);
  const fractionalCurrent = current.effectiveFromDate !== lastSaved.effectiveFromDate
    && !wholeHours.includes(current.boundaryTime) && current.zoneId === zoneId ? current.boundaryTime : undefined;
  const validBoundary = wholeHours.includes(boundaryTime) || boundaryTime === fractionalCurrent;
  const canSave = !!edit && canChange && !busy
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
          disabled={!canChange || busy || zones.isError}
          onChange={value => change('zoneId', value)}>
          <Field>
            <FieldLabel htmlFor={boundaryId}>日界</FieldLabel>
            <NativeSelect id={boundaryId} ref={boundaryInput} className="w-full" aria-label="日界（整点）"
              value={boundaryTime} disabled={!canChange || busy}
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
  if (error instanceof ProblemError) {
    switch (error.problem.code) {
      case 'SCHEDULE_EXCEPTION_INVALID': {
        const dates = error.problem.affectedDates ?? [];
        return { title: dates.length ? `${dates.length} 条作息例外与新设置冲突` : '作息例外与新设置冲突', dates };
      }
      case 'INVALID_INTERVAL': return { title: '业务日区间不合法' };
      case 'VERSION_CONFLICT': return { title: '设置已在别处修改' };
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
