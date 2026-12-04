import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { useServiceUnavailable } from '../../../app/service-health';
import { RuleHistoryDialog } from '../components/RuleHistoryDialog';
import { scopeSummary } from '../components/RuleScope';
import { useRules, type RuleApprovalEvidence } from '../api/rules';
import { RuleCard } from '../components/RuleCard';
import { RuleProposalCard } from '../components/RuleProposalCard';
import type { Rule, RuleProposal } from '../types/rule';
import './rules.css';

const filters = [
  ['ACTIVE', '生效中'],
  ['EXPIRED', '已过期'],
  ['DISABLED', '已停用'],
] as const;

export function RulesPage() {
  const [status, setStatus] = useState<Rule['displayStatus']>('ACTIVE');
  const [resolved, setResolved] = useState<Record<string, RuleProposal>>({});
  const [reviewing, setReviewing] = useState<Record<string, RuleProposal>>({});
  const [recovered, setRecovered] = useState<Record<string, RuleApprovalEvidence>>({});
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string }>();
  const focusAfter = useRef(false);
  const records = useRef<HTMLElement>(null);
  const query = useRules(true);
  const readOnly = useServiceUnavailable() || query.isError;
  const data = query.data;
  const items = data?.items ?? [];
  const proposals = new Map<string, RuleProposal>();
  for (const proposal of [...(data?.newRuleProposals ?? []), ...items.flatMap(rule => rule.pendingChanges)]) {
    proposals.set(proposal.pendingChangeId, proposal);
  }
  for (const proposal of Object.values(reviewing)) {
    if (!proposals.has(proposal.pendingChangeId)) proposals.set(proposal.pendingChangeId, proposal);
  }
  for (const result of Object.values(resolved)) {
    if (result.status === 'INVALIDATED') proposals.set(result.pendingChangeId, result);
    else proposals.delete(result.pendingChangeId);
  }

  useLayoutEffect(() => {
    if (!focusAfter.current) return;
    focusAfter.current = false;
    queueMicrotask(() => {
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) return;
      (document.querySelector<HTMLElement>('#review [data-proposal-detail]') ??
        records.current?.querySelector<HTMLElement>('input:checked'))?.focus();
    });
  }, [resolved]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(undefined), 4000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function trackReview(change: RuleProposal, working: boolean) {
    setReviewing(previous => {
      if (working) return { ...previous, [change.pendingChangeId]: change };
      const next = { ...previous };
      delete next[change.pendingChangeId];
      return next;
    });
  }

  function applyResult(result: RuleProposal, restoreFocus: boolean, evidence?: RuleApprovalEvidence) {
    trackReview(result, false);
    if (result.status === 'PENDING') return;
    focusAfter.current = restoreFocus;
    setResolved(previous => ({ ...previous, [result.pendingChangeId]: result }));
    if (evidence) setRecovered(previous => ({ ...previous, [result.pendingChangeId]: evidence }));
    if (result.status === 'APPLIED' && !evidence) setNotice({ message: result.changeType === 'RULE_CREATE' ? '新规则已生效' : '规则变更已生效' });
    if (result.status === 'REJECTED') setNotice({ message: '已拒绝待确认变更' });
    if (result.status === 'SUPERSEDED') setNotice({ message: '待确认变更已被取代' });
  }

  const visible = items.filter(rule => rule.displayStatus === status);
  return <>
    <ConnectionReadStatus time={query.dataUpdatedAt} />
    {query.isPending && <div className="rule-loading" role="status" aria-label="正在读取规则"><span /><span /><span /></div>}
    {query.isError && <Feedback error={query.error} retry={() => void query.refetch()} />}
    {proposals.size > 0 && <section id="review" aria-label="提议审核">
      <h2>待审核提议</h2>
      {[...proposals.values()].map(change => <RuleProposalCard key={change.pendingChangeId} change={change}
        rule={items.find(item => item.ruleId === change.target.id)} readOnly={readOnly}
        onResult={applyResult} onReviewing={working => trackReview(change, working)} onDismiss={() => {
          focusAfter.current = true;
          setResolved(previous => ({ ...previous, [change.pendingChangeId]: { ...change, status: 'SUPERSEDED' } }));
        }} />)}
    </section>}
    <div role="status" className={notice ? 'rule-review-result' : 'sr-only'}>{notice?.message}</div>
    {Object.entries(recovered).map(([id, evidence]) => <div key={id} className="rule-form-value">
      <div role="status">
        <p>{evidence.approved ? '审批历史：已批准并执行。' : '审批历史：提议已处理，执行记录待核实。'}</p>
        <p>{evidence.current
          ? `当前规则：${evidence.current.body} · ${filters.find(([value]) => value === evidence.current?.displayStatus)?.[1]} · ${scopeSummary(evidence.current.scope)}。`
          : '当前规则：未能读取目标规则。'}</p>
        {evidence.matches !== undefined && <p>{evidence.matches ? '当前规则符合当时批准的变更。' : '当前规则与当时批准的变更有差异。'}</p>}
      </div>
      {evidence.ruleId && <button type="button" className="quiet" onClick={() => setHistoryId(evidence.ruleId)}>变更历史</button>}
      <button type="button" className="quiet" onClick={() =>
        setRecovered(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== id)))}>知道了</button>
    </div>)}
    {historyId && <RuleHistoryDialog id={historyId} onClose={() => setHistoryId(null)} />}
    <section ref={records} id="rule-records" aria-label="规则列表">
      <h2>规则目录</h2>
      <fieldset className="record-filters">
        <legend className="sr-only">按规则状态查看</legend>
        {filters.map(([value, label]) => <label className="record-filter" key={value}>
          <input type="radio" name="rule-status" checked={status === value} onChange={() => setStatus(value)} />
          <span>{label}</span>
        </label>)}
      </fieldset>
      <div className="record-list">
        {items.map(rule => <RuleCard key={rule.ruleId} rule={rule} visible={rule.displayStatus === status} readOnly={readOnly}
          proposal={[...proposals.values()].find(item => item.status === 'PENDING' && item.target.id === rule.ruleId)} />)}
        {data && visible.length === 0 && <p className="muted">没有{filters.find(([value]) => value === status)?.[1]}的规则</p>}
      </div>
    </section>
  </>;
}
