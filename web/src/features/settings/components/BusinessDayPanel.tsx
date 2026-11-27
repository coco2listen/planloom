import { ChevronDown, LoaderCircle } from 'lucide-react';
import { useRef, useState, type Ref } from 'react';
import { useMutation } from '@tanstack/react-query';
import { DesignAlert, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { FieldRow } from '../../../components/common/FieldRow';
import { Button } from '../../../components/ui/button';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import { readBusinessDaySettingsResult, updateBusinessDaySettings, useGetBusinessDaySettings, useListTimeZones } from '../api/settings';
import type { BusinessDaySettingsVO, BusinessDaySettingsOutcomeVO, UpdateBusinessDaySettingsDTO } from '../types/settings';
import { SettingsReadState } from './SettingsReadState';
import './BusinessDayPanel.css';

const wholeHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00');
const dateFormatter = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const effectiveLabel = (date: string) => dateFormatter.format(new Date(date + 'T00:00:00Z'));

type Configuration = Pick<UpdateBusinessDaySettingsDTO, 'zoneId' | 'boundaryTime'>;
type ConfigurationField = keyof Configuration;
type Choice = 'current' | 'mine';
type Conflict = { latest: BusinessDaySettingsVO; fields: ConfigurationField[]; choices: Partial<Record<ConfigurationField, Choice>> };
type Edit = { base: BusinessDaySettingsVO; value: Configuration; conflict?: Conflict };
type Notice = { title: string; dates?: string[]; readBack?: 'receipt' | 'conflict' };
type Operation = { payload: UpdateBusinessDaySettingsDTO; headers: HeadersInit };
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
  return fields.length ? { base, value, conflict: { latest, fields, choices: {} } } : { base: latest, value };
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
  const [retry, setRetry] = useState<Operation>();
  const modify = useRef<HTMLButtonElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const firstChoice = useRef<HTMLButtonElement>(null);
  const reading = useRef(false);
  const key = useIdempotencyKey();
  const { toast, showToast, dismissToast } = useDesignToast();
  const save = useMutation({
    mutationFn: ({ payload, headers }: Operation) => updateBusinessDaySettings(payload, headers),
    onSuccess: async (response) => {
      await read.refetch();
      closeEditor();
      showToast({ kind: 'success', message: outcomeMessage(response.data.data) });
    },
    onError: (error, operation) => {
      setRetry(isUncertainWrite(error) ? operation : undefined);
      setNotice(saveFailure(error));
      setNoticeOpen(true);
    },
  });
  const editable = canChange && !read.isError && data?.allowedActions.includes('CHANGE') === true;

  function closeEditor() {
    setEdit(undefined);
    setNotice(undefined);
    setNoticeOpen(false);
    setRetry(undefined);
    key.clear();
    window.requestAnimationFrame(() => modify.current?.focus({ preventScroll: true }));
  }

  async function readBack() {
    if (!edit || !notice?.readBack || reading.current || !canChange) return;
    reading.current = true;
    setReadingBack(true);
    try {
      const committed = notice.readBack === 'receipt' && retry
        ? (await readBusinessDaySettingsResult(retry.payload, retry.headers)).data.data : null;
      const latest = (await read.refetch({ throwOnError: true })).data!.data.data;
      if (committed) {
        closeEditor();
        showToast({ kind: 'success', message: outcomeMessage(committed) });
      } else {
        if (notice.readBack === 'conflict') {
          setEdit(mergeConfiguration(edit, latest));
          key.clear();
        }
        setNotice(undefined);
        setNoticeOpen(false);
      }
    } catch {
      // 保留读回入口，直到能够重新确认已保存的配置。
      setNotice({ ...notice, title: '读回失败，请重新读取' });
    } finally {
      reading.current = false;
      setReadingBack(false);
    }
  }

  function choose(field: ConfigurationField, choice: Choice) {
    setEdit(current => {
      const conflict = current?.conflict;
      if (!current || !conflict) return current;
      return { ...current, conflict: { ...conflict, choices: { ...conflict.choices, [field]: choice } } };
    });
  }

  return <>
    <div className="row between settings-business-title">
      <h2 className="section-title" aria-label="业务日界与业务时区">业务日期</h2>
      {!edit && data?.allowedActions.includes('CHANGE') && <Button type="button" variant="outline" ref={modify}
        disabled={!editable} onClick={() => {
          dismissToast();
          setEdit({ base: data, value: { boundaryTime: data.lastSaved.boundaryTime, zoneId: data.lastSaved.zoneId } });
        }}>修改</Button>}
    </div>
    <section className="panel stack settings-panel settings-business-panel">
      {!degraded && <SettingsReadState read={read} label="正在读取业务日期" rows={3}
        failure="无法读取业务日期设置。" stale="保留上次读取的业务日期配置。" />}
      {data && <>
        {edit && <BusinessDayEditor edit={edit} canChange={editable} busy={save.isPending || readingBack}
          retry={!!retry && !notice?.readBack} locked={!!retry} submitRef={submitButton} firstChoiceRef={firstChoice}
          change={(field, value) => setEdit({ ...edit, value: { ...edit.value, [field]: value } })}
          choose={choose} cancel={closeEditor}
          submit={() => {
            if (notice?.readBack) setNoticeOpen(true);
            else {
              const payload = { ...selectedConfiguration(edit), baseVersion: (edit.conflict?.latest ?? edit.base).version };
              save.mutate(retry ?? { payload, ...key.headers(payload) });
            }
          }} />}
        <dl className="details-list">
          {!edit && <>
            <FieldRow label="日界">{data.current.boundaryTime}</FieldRow>
            <FieldRow label="业务时区">{zoneLabel(data.current)}</FieldRow>
          </>}
          <FieldRow label="当前业务日">{intervalText(data)}</FieldRow>
        </dl>
      </>}
    </section>
    {notice && noticeOpen && <DesignAlert kind="error" title={notice.title}
      objects={notice.dates?.map(date => <li key={date}><time dateTime={date}>{effectiveLabel(date)}</time></li>)}
      onClose={() => setNoticeOpen(false)}
      fallbackFocus={() => {
        const target = firstChoice.current && !firstChoice.current.disabled ? firstChoice.current : submitButton.current;
        target?.focus({ preventScroll: true });
      }}
      action={notice.readBack ? '读回当前配置' : undefined} actionBusy={readingBack} confirm={() => void readBack()} />}
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}

function BusinessDayEditor({ edit, canChange, busy, retry, locked, submitRef, firstChoiceRef, change, choose, cancel, submit }: {
  edit: Edit; canChange: boolean; busy: boolean; retry: boolean; locked: boolean;
  submitRef: Ref<HTMLButtonElement>; firstChoiceRef: Ref<HTMLButtonElement>;
  change: (field: ConfigurationField, value: string) => void;
  choose: (field: ConfigurationField, choice: Choice) => void;
  cancel: () => void; submit: () => void;
}) {
  const zones = useListTimeZones();
  const items = zones.data?.data.data.items ?? [];
  const { conflict } = edit;
  const { current, lastSaved } = conflict?.latest ?? edit.base;
  const value = selectedConfiguration(edit);
  const { boundaryTime, zoneId } = value;
  const hasZone = items.some(item => item.zoneId === zoneId);
  const fractionalCurrent = current.effectiveFromDate !== lastSaved.effectiveFromDate
    && !wholeHours.includes(current.boundaryTime) && current.zoneId === zoneId ? current.boundaryTime : undefined;
  const validBoundary = wholeHours.includes(boundaryTime) || boundaryTime === fractionalCurrent;
  const awaitingChoice = conflict?.fields.some(field => !conflict.choices[field]);
  const canSave = canChange && !busy && !awaitingChoice
    && (retry || (!zones.isError && hasZone && validBoundary && !sameConfig(value, lastSaved)));

  return <>
    <form className="settings-business-editor" onSubmit={event => {
      event.preventDefault();
      if (canSave) submit();
    }}>
      <label className="field">
        <span>业务时区</span>
        <span className="settings-business-select">
          <select value={zoneId} disabled={locked || busy || conflict?.fields.includes('zoneId') || zones.isPending || zones.isError}
            onChange={event => change('zoneId', event.target.value)}>
            {!hasZone && <option value={zoneId} disabled>{zoneId}</option>}
            {items.map(zone => <option key={zone.zoneId} value={zone.zoneId}>{zone.zoneId} · {zone.displayName}</option>)}
          </select>
          {zones.isPending ? <LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            : <ChevronDown size={14} aria-hidden="true" />}
        </span>
      </label>
      <label className="field">
        <span>日界（整点）</span>
        <span className="settings-business-select">
          <select autoFocus value={boundaryTime} disabled={locked || busy || conflict?.fields.includes('boundaryTime')}
            onChange={event => change('boundaryTime', event.target.value)}>
            {!validBoundary && <option value={boundaryTime} disabled>{boundaryTime}</option>}
            {fractionalCurrent && <option value={fractionalCurrent}>{fractionalCurrent}（当前值）</option>}
            {wholeHours.map(hour => <option key={hour}>{hour}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </span>
      </label>
      {conflict && <div className="settings-business-conflicts">
        <p className="muted">请逐项选择要保留的值。当前值自 <time dateTime={lastSaved.effectiveFromDate}>
          {effectiveLabel(lastSaved.effectiveFromDate)}</time>起生效。</p>
        {conflict.fields.map((field, index) => <fieldset key={field} className="settings-business-conflict">
          <legend>{fieldLabels[field]}冲突</legend>
          <dl className="settings-business-conflict-values">
            <dt>当前值</dt><dd>{lastSaved[field]}</dd>
            <dt>我的修改</dt><dd>{edit.value[field]}</dd>
          </dl>
          <div className="row settings-business-conflict-actions">
            <Button ref={index === 0 ? firstChoiceRef : undefined} type="button" variant="outline"
              aria-pressed={conflict.choices[field] === 'current'} disabled={locked || busy}
              onClick={() => choose(field, 'current')}>使用当前值</Button>
            <Button type="button" variant="outline" aria-pressed={conflict.choices[field] === 'mine'} disabled={locked || busy}
              onClick={() => choose(field, 'mine')}>保留我的修改</Button>
          </div>
        </fieldset>)}
      </div>}
      <div className="row justify-end settings-business-actions">
        <Button type="button" variant="outline" disabled={busy} onClick={cancel}>取消</Button>
        <Button type="submit" ref={submitRef} disabled={!canSave}>
          {busy && <LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}{retry ? '按原请求重试' : '保存'}
        </Button>
      </div>
    </form>
    {zones.isError && <SettingsReadState read={zones} label="正在读取时区" rows={1} failure="无法读取时区列表。" />}
  </>;
}

function saveFailure(error: unknown): Notice {
  if (isUncertainWrite(error)) return { title: '保存结果不确定', readBack: 'receipt' };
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
    case 'SCHEDULED': return `已保存，${effectiveLabel(result.effectiveFromDate)}起生效`;
    case 'CANCELLED': return `已取消 ${effectiveLabel(result.effectiveFromDate)}起的修改`;
  }
}

function zoneLabel(config: BusinessDaySettingsVO['current']) {
  const name = config.zoneDisplayName.split(' · ')[1];
  return name ? `${config.zoneId} · ${name}` : config.zoneId;
}

function intervalText({ current, currentBusinessDay }: BusinessDaySettingsVO) {
  const format = new Intl.DateTimeFormat('zh-CN', {
    timeZone: current.zoneId, month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  return format.format(new Date(currentBusinessDay.startAt)) + ' — ' + format.format(new Date(currentBusinessDay.endAt));
}
