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
type Edit = { base: BusinessDaySettingsVO; value: Configuration };
type Notice = { title: string; dates?: string[]; readBack?: 'receipt' | 'conflict' };
type Operation = { payload: UpdateBusinessDaySettingsDTO; headers: HeadersInit };

function sameConfig(first: Configuration, second: Configuration) {
  return first.zoneId === second.zoneId && first.boundaryTime === second.boundaryTime;
}

export function BusinessDayPanel({ canChange, degraded }: { canChange: boolean; degraded: boolean }) {
  const read = useGetBusinessDaySettings({ refetchInterval: 15_000 });
  const data = read.data?.data.data;
  const [edit, setEdit] = useState<Edit>();
  const [notice, setNotice] = useState<Notice>();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [readingBack, setReadingBack] = useState(false);
  const [retry, setRetry] = useState<Operation>();
  const modify = useRef<HTMLButtonElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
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
          const previous = edit.base.lastSaved;
          const next = latest.lastSaved;
          setEdit({ base: latest, value: {
            zoneId: edit.value.zoneId === previous.zoneId ? next.zoneId : edit.value.zoneId,
            boundaryTime: edit.value.boundaryTime === previous.boundaryTime ? next.boundaryTime : edit.value.boundaryTime,
          } });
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
      <SettingsReadState read={read} label="正在读取业务日期" rows={3}
        failure={degraded ? '数据库暂时不可用，无法读取业务日期设置。' : '无法读取业务日期设置。'}
        stale="保留上次读取的业务日期配置。" />
      {data && <>
        {edit && <BusinessDayEditor edit={edit} canChange={editable} busy={save.isPending || readingBack}
          retry={!!retry && !notice?.readBack} locked={!!retry} submitRef={submitButton}
          change={value => setEdit({ ...edit, value })} cancel={closeEditor}
          submit={() => {
            if (notice?.readBack) setNoticeOpen(true);
            else {
              const payload = { ...edit.value, baseVersion: edit.base.version };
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
      fallbackFocus={() => submitButton.current?.focus({ preventScroll: true })}
      action={notice.readBack ? '读回当前配置' : undefined} actionBusy={readingBack} confirm={() => void readBack()} />}
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}

function BusinessDayEditor({ edit, canChange, busy, retry, locked, submitRef, change, cancel, submit }: {
  edit: Edit; canChange: boolean; busy: boolean; retry: boolean; locked: boolean;
  submitRef: Ref<HTMLButtonElement>;
  change: (value: Configuration) => void; cancel: () => void; submit: () => void;
}) {
  const zones = useListTimeZones();
  const items = zones.data?.data.data.items ?? [];
  const hasZone = items.some(item => item.zoneId === edit.value.zoneId);
  const { current, lastSaved } = edit.base;
  const { boundaryTime, zoneId } = edit.value;
  const fractionalCurrent = current.effectiveFromDate !== lastSaved.effectiveFromDate
    && !wholeHours.includes(current.boundaryTime) && current.zoneId === zoneId ? current.boundaryTime : undefined;
  const validBoundary = wholeHours.includes(boundaryTime) || boundaryTime === fractionalCurrent;
  const canSave = canChange && !busy && (retry || (!zones.isError && hasZone && validBoundary && !sameConfig(edit.value, lastSaved)));

  return <>
    <form className="settings-business-editor" onSubmit={event => {
      event.preventDefault();
      if (canSave) submit();
    }}>
      <label className="field">
        <span>业务时区</span>
        <span className="settings-business-select">
          <select value={zoneId} disabled={locked || busy || zones.isPending || zones.isError}
            onChange={event => change({ boundaryTime, zoneId: event.target.value })}>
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
          <select autoFocus value={boundaryTime} disabled={locked || busy}
            onChange={event => change({ boundaryTime: event.target.value, zoneId })}>
            {!validBoundary && <option value={boundaryTime} disabled>{boundaryTime}</option>}
            {fractionalCurrent && <option value={fractionalCurrent}>{fractionalCurrent}（当前值）</option>}
            {wholeHours.map(hour => <option key={hour}>{hour}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </span>
      </label>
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
