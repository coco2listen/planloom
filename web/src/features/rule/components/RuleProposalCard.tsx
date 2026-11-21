import { ArrowRight } from 'lucide-react';
import { PendingChangeCard } from '../../pendingchange/components/PendingChangeCard';
import type { RuleProposal, RuleScopePreview } from '../types/rule';
import { RuleScope, scopeSummary, shortDate } from './RuleScope';

const labels = {
  RULE_CREATE: '新规则提议',
  RULE_SCOPE_CHANGE: '适用范围变更',
  RULE_DISABLE: '停用规则',
  RULE_ENABLE: '恢复规则',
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
    return `影响：从 ${date} 起，${names}的所有后续业务日期都按此规则规划；其他目标、已有正式计划与执行记录不变。确认后立即生效并记入变更历史。`;
  }
  return '确认后按提议的目标与日期范围使用规则。';
}

export function RuleProposalCard({ change, onResult, onDismiss, readOnly }: {
  change: RuleProposal;
  readOnly: boolean;
  onResult: (result: RuleProposal) => void;
  onDismiss: () => void;
}) {
  const create = change.changeType === 'RULE_CREATE';
  const invalid = change.status === 'INVALIDATED';
  const heading = create ? (invalid ? '新规则提议已失效' : '待确认的新规则') : invalid ? '规则提议已失效' : undefined;
  return <PendingChangeCard change={change} readOnly={readOnly} label={labels[change.changeType]} onResult={onResult} onDismiss={onDismiss}
    heading={heading}
    appliedMessage={create ? '新规则已生效' : '规则变更已生效'}>
    {change.changeType === 'RULE_CREATE' && <>
      <p className="rule-proposal-body">{change.ruleCreate.body}</p>
      <RuleScope scope={change.ruleCreate.scope} />
      {change.status === 'PENDING' && <p className="rule-proposal-impact">确认后创建这条长期规则并立即生效。</p>}
    </>}
    {change.changeType === 'RULE_SCOPE_CHANGE' && <>
      <p className="rule-proposal-body">{change.ruleScopeChange.before.dateFrom !== change.ruleScopeChange.after.dateFrom
        || change.ruleScopeChange.before.dateTo !== change.ruleScopeChange.after.dateTo
        ? '调整这条规则的日期范围' : '调整这条规则的目标范围'}</p>
      <ScopeComparison before={scopeSummary(change.ruleScopeChange.before)} after={scopeSummary(change.ruleScopeChange.after)} />
      {change.status === 'PENDING' && <p className="rule-proposal-impact">{scopeImpact(change.ruleScopeChange)}</p>}
    </>}
    {change.changeType === 'RULE_ENABLE' && <RuleScope scope={change.ruleEnable.scopeAfter} />}
    {change.changeType === 'RULE_DISABLE' && <RuleScope scope={change.ruleDisable.scopeAfter} />}
  </PendingChangeCard>;
}
