import { useOnServiceRecovery, useServiceUnavailable } from '../../settings/api/health';
import { CircleCheck, CircleX, Clock3, LoaderCircle, TriangleAlert } from 'lucide-react';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { ProblemError, TransportError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { usePendingChangeReview } from '../api/pending-changes';
import type { PendingChange, PendingChangeAction } from '../types/pending-change';
import './pending-change.css';

export function PendingChangeCard<T extends PendingChange>({ change, label, onResult, onDismiss, children, appliedMessage, heading: headingText, readOnly = false }: {
  change: T;
  label: string;
  onResult: (result: T) => void;
  onDismiss: () => void;
  children: ReactNode;
  appliedMessage?: ReactNode;
  heading?: string;
  readOnly?: boolean;
}) {
  const [busy, setBusy] = useState<PendingChangeAction>();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<unknown>();
  const [checking, setChecking] = useState(false);
  const [hideToast, setHideToast] = useState(false);
  const heading = useId();
  const rejection = useId();
  const key = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const api = usePendingChangeReview<T>(change.pendingChangeId);
  const pending = change.status === 'PENDING';
  const invalid = change.status === 'INVALIDATED';
  const mayRetry = !(error instanceof TransportError && error.uncertain);
  const disabled = disconnected || readOnly || Boolean(busy) || checking || !mayRetry;
  const confirmBlock = change.blockedActions.find(item => item.action === 'CONFIRM')?.reason;

  useEffect(() => {
    if (change.status !== 'APPLIED') return;
    const timeout = window.setTimeout(() => setHideToast(true), 7000);
    return () => window.clearTimeout(timeout);
  }, [change.status]);

  function accept(result: T) {
    onResult(result);
    api.refresh();
    setError(undefined);
    setRejecting(false);
  }

  async function submit(action: PendingChangeAction) {
    if (disabled) return;
    setBusy(action);
    setError(undefined);
    try {
      const { headers } = key.headers([action, reason]);
      accept(await api.review(action, reason, headers));
      key.clear();
    } catch (failure) {
      setError(failure);
      if (failure instanceof ProblemError && failure.problem.status === 409) api.refresh();
    } finally {
      setBusy(undefined);
    }
  }

  async function read() {
    setChecking(true);
    try {
      accept(await api.read());
    } catch (failure) {
      setError(error instanceof TransportError && error.uncertain ? error : failure);
    } finally {
      setChecking(false);
    }
  }

  useOnServiceRecovery(() => { if (!mayRetry) void read(); });

  function actionLabel(action: PendingChangeAction, regular: string, working: string) {
    return busy === action ? <><LoaderCircle size={14} className="pending-change-spinner" aria-hidden="true" />{working}</> : regular;
  }

  if (change.status === 'APPLIED') {
    return hideToast ? null : <div className="pending-change-toast" role="status">
      <CircleCheck size={16} aria-hidden="true" />{appliedMessage ?? '已确认执行'}
    </div>;
  }
  if (change.status === 'REJECTED' || change.status === 'SUPERSEDED') {
    return <div className="pending-change-result" role="status">
      <div>{change.status === 'REJECTED' ? '已拒绝待确认变更' : '待确认变更已被取代'}
        {change.rejectReason && <p>{change.rejectReason}</p>}
      </div>
      <button type="button" className="button-secondary" onClick={onDismiss}>知道了</button>
    </div>;
  }

  return <section className="panel pending-change-card" data-status={change.status} aria-labelledby={heading} aria-busy={Boolean(busy) || checking}>
    <header>
      <Clock3 size={17} aria-hidden="true" />
      <h2 id={heading}>{headingText ?? "待确认变更"}</h2>
      {!headingText && <span className="pending-change-badge">{label}</span>}
      {invalid && <span className="pending-change-badge pending-change-invalid">已失效</span>}
      <small className="muted">
        {change.proposedBy.channel === 'MCP' ? 'AI 经 MCP 提议' : 'Web 提议'}
        {change.proposedBy.clientLabel && ' · ' + change.proposedBy.clientLabel}{' · '}
        {new Intl.DateTimeFormat('zh-CN', {
          month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        }).format(new Date(change.proposedBy.changedAt))}
      </small>
    </header>
    {children}
    {change.aiNote && <div className="pending-change-note"><strong>AI 说明</strong><p>{change.aiNote}</p></div>}
    {pending && change.possiblyStale && <div className="pending-change-alert" role="status">
      <TriangleAlert size={16} aria-hidden="true" />{change.target.name && '「' + change.target.name + '」在提议后有修改，'}这条待确认变更可能已失效。请重新校验。
    </div>}
    {pending && confirmBlock && <div className="pending-change-alert" role="status">
      <TriangleAlert size={16} aria-hidden="true" />
      {confirmBlock === 'GOAL_NOT_ACTIVE' ? '目标恢复进行中后可以确认。' : '成果证明补齐后可以确认。'}
    </div>}
    {invalid && <div className="pending-change-alert pending-change-invalid" role="alert">
      <CircleX size={16} aria-hidden="true" />
      <p>确认未执行：待确认变更已失效。{change.invalidReason?.replace(/[。]$/, '')}。</p>
    </div>}
    {Boolean(error) && <div className={'pending-change-alert' + (mayRetry ? ' pending-change-invalid' : '')} role="alert">
      {mayRetry ? <CircleX size={16} aria-hidden="true" /> : <TriangleAlert size={16} aria-hidden="true" />}
      <p>{mayRetry
        ? '保存失败：' + (error instanceof ProblemError ? error.message : '服务暂时不可用。')
        : '结果待核实：请求可能已被处理，但没有收到结果。'}</p>
      {!mayRetry && <button type="button" className="pending-change-read" onClick={() => void read()} disabled={readOnly || checking}>重新读取</button>}
    </div>}
    {invalid && <footer><button type="button" className="button-secondary" onClick={onDismiss}>知道了</button></footer>}
    {pending && (rejecting ? <form onSubmit={event => { event.preventDefault(); void submit('REJECT'); }}>
      <label htmlFor={rejection}>拒绝理由（选填）</label>
      <textarea id={rejection} value={reason} maxLength={2000} rows={2} disabled={disabled}
        onChange={event => setReason(event.target.value)} />
      <footer>
        <button type="button" className="button-secondary" disabled={disabled} onClick={() => setRejecting(false)}>返回</button>
        <button type="submit" className="button-primary" disabled={disabled}>{actionLabel('REJECT', '确认拒绝', '正在拒绝')}</button>
      </footer>
    </form> : <footer>
      {change.allowedActions.includes('REVALIDATE') && <button type="button" className="button-secondary pending-change-revalidate"
        disabled={disabled} onClick={() => void submit('REVALIDATE')}>{actionLabel('REVALIDATE', '重新校验', '校验中…')}</button>}
      {change.allowedActions.includes('REJECT') && <button type="button" disabled={disabled} className="button-secondary"
        onClick={() => setRejecting(true)}>拒绝</button>}
      <button type="button" className="button-primary" disabled={disabled || !change.allowedActions.includes('CONFIRM')}
        onClick={() => void submit('CONFIRM')}>{actionLabel('CONFIRM', '确认执行', '执行中…')}</button>
    </footer>)}
  </section>;
}
