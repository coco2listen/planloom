import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useState, type ReactNode } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { useGetHealth } from '../../settings/api/health';
import { useRules } from '../api/rules';
import { RuleCard } from '../components/RuleCard';
import { RuleProposalCard } from '../components/RuleProposalCard';
import type { Rule, RuleProposal } from '../types/rule';
import './rules.css';

export function RulesPage({ children }: { children?: ReactNode }) {
  const [includeDisabled, setIncludeDisabled] = useState(false);
  const [results, setResults] = useState<RuleProposal[]>([]);
  const query = useRules(includeDisabled);
  const data = query.data;
  const counts = data?.statusCounts;
  const health = useGetHealth();
  const readOnly = health.isError || query.isError;

  function update(result: RuleProposal) {
    setResults(current => [...current.filter(item => item.pendingChangeId !== result.pendingChangeId), result]);
  }

  function proposals(current: RuleProposal[], target: string | null) {
    const visible = [...current.filter(item => !results.some(result =>
      result.pendingChangeId === item.pendingChangeId && result.status !== 'PENDING')),
    ...results.filter(item => item.status !== 'PENDING' && (item.changeType === 'RULE_CREATE' ? target === null : item.target.id === target))];
    return visible.map(result => <RuleProposalCard key={result.pendingChangeId} change={result} readOnly={readOnly}
      onResult={update}
      onDismiss={() => setResults(old => old.filter(item => item.pendingChangeId !== result.pendingChangeId))} />);
  }

  function group(title: string, rules: Rule[]) {
    if (!rules.length) return null;
    return <section className="rule-group" aria-label={title}>
      {rules.map(rule => <RuleCard key={rule.ruleId} rule={rule} readOnly={readOnly}
        proposal={proposals(rule.pendingChanges, rule.ruleId)} />)}
    </section>;
  }

  const items = data?.items ?? [];
  const active = items.filter(rule => rule.displayStatus === 'ACTIVE');
  const draftItems = data?.newRuleProposals ?? [];
  const newProposals = proposals(draftItems, null);
  const pendingCount = draftItems.filter(item => !results.some(result =>
    result.pendingChangeId === item.pendingChangeId && result.status !== 'PENDING')).length;
  const showProposals = pendingCount > 0 || results.some(result =>
    result.changeType === 'RULE_CREATE' && result.status !== 'APPLIED' && result.status !== 'PENDING');

  return <main className="page-frame rules-page">
    <h1 className="page-title">规则与决策</h1>
    <section className="rules-list" aria-labelledby="rules-heading">
      <header className="rules-header">
        <div className="rules-header-title">
          <h2 id="rules-heading">规则</h2>
          {counts && <p className="muted">{counts.active} 条生效中 · {counts.expired} 条已过期 · {counts.disabled} 条已停用</p>}
        </div>
        <label className="rules-switch">
          <input type="checkbox" role="switch" checked={includeDisabled} disabled={readOnly} onChange={event => setIncludeDisabled(event.target.checked)} />
          显示已停用
        </label>
      </header>
      <ConnectionReadStatus time={query.dataUpdatedAt} />
      {query.isPending && <div className="rule-loading" role="status" aria-label="正在读取规则"><span /><span /><span /></div>}
      {query.isError && <Feedback error={query.error} retry={() => void query.refetch()} />}
      <section className={showProposals ? 'rule-new-proposals' : 'contents'}
        aria-labelledby={showProposals ? 'rule-proposals-heading' : undefined}>
        {showProposals && <header><h3 id="rule-proposals-heading">新规则提议</h3>
          {pendingCount > 0 && <span className="pending-change-badge">待确认 {pendingCount} 项</span>}
        </header>}
        {newProposals}
      </section>
      {group('临时规则', active.filter(rule => rule.scope.kind === 'TEMPORARY'))}
      {group('长期规则', active.filter(rule => rule.scope.kind !== 'TEMPORARY'))}
      {group('暂不适用的规则', items.filter(rule => rule.displayStatus !== 'ACTIVE'))}
      {data && data.items.length === 0 && <div className="panel rule-empty">
        <strong>{counts?.disabled ? '没有启用的规则' : '还没有规则'}</strong>
        <p className="muted">{counts?.disabled ? '打开「显示已停用」以查看和恢复规则。' : '在规划对话中提出规则，确认后即可在此查看。'}</p>
      </div>}
    </section>
    {children}
  </main>;
}
