import { ArrowRight, Info } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { RulesDialog } from '../../../components/rules/RulesDialog';
import { ProblemError, TransportError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { usePendingChangeReview } from '../../pendingchange/api/pending-changes';
import type { PendingChangeAction } from '../../pendingchange/types/pending-change';
import { useOnServiceRecovery, useServiceUnavailable } from '../../../app/service-health';
import type { Rule, RuleProposal, RuleScope, RuleScopePreview } from '../types/rule';
import { scopeSummary, shortDate } from './RuleScope';

const actions = {
  RULE_CREATE: '确认创建',
  RULE_SCOPE_CHANGE: '确认调整范围',
  RULE_DISABLE: '确认停用',
  RULE_ENABLE: '确认恢复',
};

export function ScopeComparison({ before, after }: { before: string; after: string }) {
  return <div className="rule-scope-comparison">
    <div><small>当前</small><p>{before}</p></div>
    <ArrowRight size={18} aria-hidden="true" />
    <div><small>提议</small><p>{after}</p></div>
  </div>;
}

function scopeImpact({ before, after, addedGoals, removedGoals }: RuleScopePreview) {
  if (before.dateTo && !after.dateTo && after.goals.length && !addedGoals.length && !removedGoals.length) {
    const next = new Date(before.dateTo);
    next.setUTCDate(next.getUTCDate() + 1);
    const date = shortDate(next.toISOString());
    const names = after.goals.map(({ goal }) => goal.name ?? '已永久删除').join('、');
    return `从 ${date} 起，${names}的后续业务日期都按此规则规划。已有正式计划与执行记录保留。`;
  }
  return '确认后按提议的目标与日期范围使用规则。';
}

function describe(change: RuleProposal, rule: Rule | undefined) {
  if (change.changeType === 'RULE_CREATE') return {
    body: change.ruleCreate.body, scope: change.ruleCreate.scope,
    impact: '确认后创建这条规则并立即生效。',
  };
  const body = rule?.body ?? change.target.name ?? '规则';
  if (change.changeType === 'RULE_DISABLE') return {
    body, scope: change.ruleDisable.scopeAfter, impact: '停用后，后续计划将停止应用这条规则。',
  };
  if (change.changeType === 'RULE_ENABLE') return {
    body, scope: change.ruleEnable.scopeAfter, impact: '恢复后按此适用范围使用规则。',
  };
  return { body, scope: change.ruleScopeChange.after, impact: scopeImpact(change.ruleScopeChange) };
}

function inScope(scope: RuleScope, body: string) {
  if (scope.kind === 'GLOBAL') return '全局规则：' + body;
  if (scope.kind === 'GOAL_SCOPE_EMPTIED') return '目标范围已清空的规则：' + body;
  const goals = scope.goals.map(({ goal }) => '「' + (goal.name ?? '已永久删除') + '」').join('、');
  const dates = scope.dateFrom && scope.dateTo
    ? shortDate(scope.dateFrom) + (scope.dateFrom === scope.dateTo ? '' : '至' + shortDate(scope.dateTo))
    : '';
  const context = [goals ? '在' + goals + '目标下' : '', dates].filter(Boolean).join('，');
  return context ? context + '，' + body : body;
}

export function RuleProposalCard({ change, rule, onResult, onDismiss, readOnly }: {
  change: RuleProposal;
  rule?: Rule;
  readOnly: boolean;
  onResult: (result: RuleProposal, restoreFocus: boolean) => void;
  onDismiss: () => void;
}) {
  const [dialog, setDialog] = useState<'details' | 'reject' | 'confirm'>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<PendingChangeAction | 'READ'>();
  const [error, setError] = useState<unknown>();
  const [feedback, setFeedback] = useState('');
  const inFlight = useRef(false);
  const card = useRef<HTMLElement>(null);
  const heading = useId();
  const rejection = useId();
  const consequence = useId();
  const api = usePendingChangeReview<RuleProposal>(change.pendingChangeId);
  const key = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const uncertain = error instanceof TransportError && error.uncertain;
  const unavailable = disconnected || readOnly || uncertain;
  const confirmBlock = change.blockedActions.find(item => item.action === 'CONFIRM')?.reason;
  const isPending = change.status === 'PENDING';
  const { body, scope, impact } = describe(change, rule);
  const restoreFocus = () => Boolean(card.current?.contains(document.activeElement));
  const actionLabel = actions[change.changeType];
  const needsConfirm = change.changeType === 'RULE_DISABLE';
  const original = change.changeType === 'RULE_SCOPE_CHANGE' ? change.ruleScopeChange.before : undefined;

  function accept(result: RuleProposal, hadFocus: boolean) {
    onResult(result, restoreFocus() || (hadFocus && document.activeElement === document.body));
    api.refresh();
    setError(undefined);
  }

  async function submit(action: PendingChangeAction) {
    if (inFlight.current || unavailable) return;
    inFlight.current = true;
    const hadFocus = restoreFocus();
    setBusy(action);
    setError(undefined);
    setFeedback('');
    try {
      const { headers } = key.headers([action, reason]);
      const result = await api.review(action, reason, headers);
      accept(result, hadFocus);
      key.clear();
      if (action === 'REVALIDATE' && result.status === 'PENDING') setFeedback('校验通过');
      if (result.status !== 'PENDING') setDialog(undefined);
    } catch (failure) {
      setError(failure);
      if (failure instanceof ProblemError && failure.problem.status === 409) api.refresh();
    } finally {
      inFlight.current = false;
      setBusy(undefined);
    }
  }

  async function read() {
    if (inFlight.current || readOnly) return;
    inFlight.current = true;
    const hadFocus = restoreFocus();
    setBusy('READ');
    try {
      const result = await api.read();
      accept(result, hadFocus);
      if (result.status !== 'PENDING') setDialog(undefined);
    } catch (failure) {
      setError((previous: unknown) => previous instanceof TransportError && previous.uncertain ? previous : failure);
    } finally {
      inFlight.current = false;
      setBusy(undefined);
    }
  }

  useOnServiceRecovery(() => { if (uncertain) void read(); });

  const failure = !!error && <div className="pending-change-alert" role="alert">
    <p>{uncertain ? '结果待核实：请求可能已被处理，但没有收到结果。'
      : '保存失败：' + (error instanceof ProblemError ? error.message : '服务暂时不可用。')}</p>
    {uncertain && <button type="button" className="quiet" disabled={readOnly || !!busy} onClick={() => void read()}>重新读取</button>}
  </div>;
  return <article className="row" ref={card} aria-labelledby={heading} aria-busy={!!busy}
    id={'proposal-' + change.pendingChangeId} tabIndex={-1}>
    <div>
      <p className="text" id={heading}>{inScope(scope, body)}</p>
      {isPending && <p className="rule-proposal-impact" id={consequence}>{impact}</p>}
      {isPending && change.possiblyStale && <p role="status">规则在提议后有修改，请重新校验。</p>}
      {isPending && confirmBlock && <p role="status">
        {confirmBlock === 'GOAL_NOT_ACTIVE' ? '目标恢复进行中后可以确认。' : '成果证明补齐后可以确认。'}
      </p>}
      {change.status === 'INVALIDATED' && <p role="alert">确认未执行：待确认变更已失效。{change.invalidReason}</p>}
      {!dialog && failure}
    </div>
    <div className="actions">
      <button type="button" className="quiet proposal-info" data-proposal-detail aria-label="查看提议详情" aria-haspopup="dialog"
        onClick={() => setDialog('details')}><Info size={16} aria-hidden="true" /></button>
      {isPending ? <>
        {change.allowedActions.includes('REJECT') && <button type="button" className="quiet" disabled={unavailable || !!busy}
          onClick={() => setDialog('reject')}>拒绝</button>}
        <button type="button" className="primary" aria-describedby={consequence} disabled={unavailable || !!busy || !change.allowedActions.includes('CONFIRM')}
          onClick={() => needsConfirm ? setDialog('confirm') : void submit('CONFIRM')}>{busy === 'CONFIRM' ? '执行中…' : actionLabel}</button>
      </> : <button type="button" className="quiet" onClick={onDismiss}>知道了</button>}
    </div>
    {dialog === 'details' && <RulesDialog title="提议详情" onClose={() => setDialog(undefined)} busy={!!busy}>
      <p>{body}</p>
      {original ? <ScopeComparison before={scopeSummary(original)} after={scopeSummary(scope)} /> : <p>{scopeSummary(scope)}</p>}
      <p>{impact}</p>
      {change.aiNote && <p>{change.aiNote}</p>}
      <p className="muted">{change.proposedBy.channel === 'MCP' ? 'AI 经 MCP 提议' : 'Web 提议'}
        {change.proposedBy.clientLabel && ' · ' + change.proposedBy.clientLabel}{' · '}
        <time dateTime={change.proposedBy.changedAt}>{new Date(change.proposedBy.changedAt).toLocaleString('zh-CN')}</time>
      </p>
      {failure}
      <output role="status">{feedback}</output>
      {isPending && change.allowedActions.includes('REVALIDATE') && <button type="button" className="quiet"
        disabled={unavailable || !!busy} onClick={() => void submit('REVALIDATE')}>{busy === 'REVALIDATE' ? '校验中…' : '重新校验'}</button>}
    </RulesDialog>}
    {isPending && needsConfirm && <RulesDialog open={dialog === 'confirm'} confirm title={actionLabel} onClose={() => setDialog(undefined)} busy={!!busy}>
      <p>{body}</p>
      <p>{scopeSummary(scope)}</p>
      <p>{impact}</p>
      {failure}
      <div className="actions">
        <button type="button" className="quiet" disabled={!!busy} onClick={() => setDialog(undefined)}>取消</button>
        <button type="button" className="primary" disabled={unavailable || !!busy} onClick={() => void submit('CONFIRM')}>
          {busy === 'CONFIRM' ? '执行中…' : actionLabel}
        </button>
      </div>
    </RulesDialog>}
    {isPending && change.allowedActions.includes('REJECT') && <RulesDialog open={dialog === 'reject'} confirm title="拒绝提议" onClose={() => setDialog(undefined)} busy={!!busy}>
      <form onSubmit={event => { event.preventDefault(); void submit('REJECT'); }}>
        <label htmlFor={rejection}>拒绝理由（选填）</label>
        <textarea id={rejection} value={reason} maxLength={2000} rows={2} disabled={unavailable || !!busy}
          onChange={event => setReason(event.target.value)} />
        {failure}
        <div className="actions">
          <button type="button" className="quiet" disabled={!!busy} onClick={() => setDialog(undefined)}>取消</button>
          <button type="submit" className="primary" disabled={unavailable || !!busy}>{busy ? '正在拒绝' : '确认拒绝'}</button>
        </div>
      </form>
    </RulesDialog>}
  </article>;
}
