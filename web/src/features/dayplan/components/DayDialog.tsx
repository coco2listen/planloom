import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import type { ActivityTagVO, LocalDateTimeDTO, Problem, TimeRange, TimeRangeDTO } from '../../../api/generated/model';
import { ProblemError, TransportError } from '../../../lib/http';
import { displayTime, formatLocal } from './DayFrame';

export function requestOptions(key: string): RequestInit {
  return { headers: { 'Idempotency-Key': key } };
}

export function errorMessage(error: unknown) {
  return error instanceof TransportError ? '连接已中断，请检查本地服务。'
    : error instanceof Error ? error.message : '操作失败，请重试。';
}

export type DayForm = {
  title: string;
  submitLabel: string;
  danger?: boolean;
  content?: ReactNode;
  submit: (data: FormData, key: string) => Promise<unknown>;
  resolveConflict?: (problem: Problem) => Promise<boolean>;
  afterSave?: () => void;
  initialError?: unknown;
  retryKey?: string;
};

export function DayDialog({ action, close, refresh, zone, correctTimer }: {
  action: DayForm;
  close: () => void;
  refresh: (throwOnError?: boolean) => Promise<unknown>;
  zone: string;
  correctTimer?: (segmentId: string) => Promise<boolean>;
}) {
  const form = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  const retry = useRef<{ data: FormData; key: string; signature: string } | null>(
    action.retryKey && action.initialError instanceof TransportError && action.initialError.uncertain
      ? { data: new FormData(), key: action.retryKey, signature: '[]' } : null,
  );
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [readBack, setReadBack] = useState(false);
  const [timerReadMessage, setTimerReadMessage] = useState('');
  const [error, setError] = useState<unknown>(action.initialError ?? null);
  const problem: Problem | undefined = error instanceof ProblemError ? error.problem : undefined;
  const segmentOverlap = problem?.code === 'SEGMENT_OVERLAP';

  useEffect(() => {
    for (const name of ['start', 'end']) {
      const field = form.current?.querySelector(`input[name="${name}"]`);
      if (segmentOverlap) field?.setAttribute('aria-invalid', 'true');
      else field?.removeAttribute('aria-invalid');
    }
  }, [segmentOverlap]);

  function cancel() {
    if (busy.current) return;
    if (dirty && !discard) setDiscard(true);
    else close();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || (retry.current && !readBack)) return;
    const input = new FormData(event.currentTarget);
    const signature = JSON.stringify([...input.entries()]);
    const request = retry.current?.signature === signature ? retry.current : { data: input, key: crypto.randomUUID(), signature };
    busy.current = true;
    setSaving(true);
    setError(null);
    setTimerReadMessage('');
    try {
      await action.submit(request.data, request.key);
      await refresh();
      close();
      action.afterSave?.();
    } catch (cause) {
      if (cause instanceof TransportError && cause.uncertain) {
        retry.current = request;
        setReadBack(false);
      } else {
        retry.current = null;
      }
      setError(cause);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function readLatest() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await refresh(true);
      setReadBack(true);
      return true;
    } catch {
      setReadBack(false);
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function openTimerCorrection(segmentId: string) {
    if (busy.current || !correctTimer) return;
    busy.current = true;
    setSaving(true);
    setTimerReadMessage('');
    try {
      if (!(await correctTimer(segmentId))) setTimerReadMessage('该计时已结束，请重新提交本次修改以核对重叠时段。');
    } catch (cause) {
      setTimerReadMessage(errorMessage(cause));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const uncertain = error instanceof TransportError && error.uncertain;
  const draftChanged = problem?.code === 'DRAFT_CHANGED';
  const overlaps = [...(problem?.segmentConflicts ?? [])].sort((a, b) => Number(b.state === 'RUNNING') - Number(a.state === 'RUNNING'));
  return <Dialog title={action.title} close={cancel} busy={saving}>
    <form className="day-dialog-form" ref={form} onSubmit={(event) => void submit(event)}
      onChange={() => { setDirty(true); setDiscard(false); }}>
      {action.content}
      {discard && <div role="status" className="day-alert">有尚未保存的修改。再次取消将丢弃本次输入。</div>}
      {error != null && <section role="alert" className={segmentOverlap ? "day-alert day-conflict" : "day-alert"}>
        <div>{uncertain ? '结果待核实。请先读取最新数据。' : segmentOverlap ? '未保存：执行时段重叠。' : errorMessage(error)}</div>
        {overlaps.length > 0 && <ul>{overlaps.map((segment) => <li key={segment.segmentId}>
          {segment.state === 'RUNNING'
            ? `「${segment.ownerName}」的计时从 ${formatLocal(segment.startedAt, zone).replace('T', ' ')} 起仍在运行，与本次记录的时段重叠。`
            : `与${segment.ownerType === 'PLAN_ITEM' ? '计划项' : '计划外活动'}「${segment.ownerName}」的执行时段 ${displayTime(segment.startedAt, zone)}—${segment.endedAt ? displayTime(segment.endedAt, zone) : ''} 重叠。首尾相接不算重叠。`}
          {segmentOverlap && segment.state === 'RUNNING' && correctTimer && <button type="button" className="day-link" disabled={saving}
            onClick={() => void openTimerCorrection(segment.segmentId)}>修正结束时刻</button>}
        </li>)}</ul>}
        {timerReadMessage && <p role="status">{timerReadMessage}</p>}
        {problem?.versionConflict?.fields.map((field) => <p key={field.field}>
          {field.field} · 当前值 {JSON.stringify(field.currentValue)} · 提交值 {JSON.stringify(field.proposedValue)}
          {field.lastChange && ` · ${field.lastChange.clientLabel ?? field.lastChange.channel}`}
        </p>)}
        {problem?.versionConflict && action.resolveConflict ? <div className="day-actions">
          <button type="button" disabled={saving} onClick={() => { void readLatest().then((success) => { if (success) close(); }); }}>使用当前值</button>
          <button type="button" disabled={saving} onClick={() => {
            void action.resolveConflict?.(problem).then((resolved) => { if (resolved) setError(null); });
          }}>保留我的修改</button>
        </div> : null}
        {uncertain && <button type="button" className="day-link" disabled={saving} onClick={() => void readLatest()}>
          {readBack ? '已读取，可手动重试' : '读取最新结果'}
        </button>}
        {draftChanged && <button type="button" className="day-link" disabled={saving} onClick={() => {
          void readLatest().then((success) => { if (success) close(); });
        }}>重新审核</button>}
      </section>}
      {segmentOverlap && <p className="day-inline-error">有未保存的修改</p>}
      <footer>
        <button type="button" className="button-secondary" onClick={cancel} disabled={saving}>{discard ? '放弃修改' : '取消'}</button>
        <button type="submit" className={action.danger ? 'button-danger' : 'button-primary'}
          disabled={saving || (!!retry.current && !readBack) || draftChanged || !!problem?.versionConflict}>
          {saving ? '提交中…' : action.submitLabel}
        </button>
      </footer>
    </form>
  </Dialog>;
}

export function TagField({ tags, value }: { tags: ActivityTagVO[]; value?: string }) {
  return <label>活动标签
    <select aria-label="活动标签" name="activityTagId" required defaultValue={value ?? ''}>
      <option value="" disabled>请选择活动标签</option>
      {tags.map((tag) => <option key={tag.activityTagId} value={tag.activityTagId}>{tag.name}</option>)}
    </select>
  </label>;
}

export function RangeFields({ start, end, required = true }: { start?: string; end?: string; required?: boolean }) {
  return <>
    <label>开始时刻<input name="start" type="datetime-local" required={required} defaultValue={start} /></label>
    <label>结束时刻<input name="end" type="datetime-local" required={required} defaultValue={end} /></label>
  </>;
}

function timeInput(local: string, instant?: string, zone?: string): LocalDateTimeDTO {
  if (!instant || !zone || local !== formatLocal(instant, zone)) return { local };
  const offsetMinutes = Date.parse(local + ':00Z') / 60_000 - Math.floor(Date.parse(instant) / 60_000);
  return { local, offsetMinutes };
}

export function readRange(data: FormData, original?: TimeRange, zone?: string): TimeRangeDTO {
  const start = String(data.get('start') ?? '');
  const end = String(data.get('end') ?? '');
  if (!start || !end) throw new Error('请填写完整的起止时刻。');
  return { start: timeInput(start, original?.startAt, zone), end: timeInput(end, original?.endAt, zone) };
}
