import { useState } from 'react';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Feedback } from '../../../components/common/Feedback';
import { useServiceUnavailable } from '../../../app/service-health';
import { useRules } from '../api/rules';
import { RuleCard } from '../components/RuleCard';
import { ruleStatusLabels, type Rule } from '../types/rule';

export function RulesPage() {
  const [status, setStatus] = useState<Rule['displayStatus']>('ACTIVE');
  const query = useRules(true);
  const readOnly = useServiceUnavailable() || query.isError;
  const items = query.data?.items ?? [];
  const visible = items.filter(rule => rule.displayStatus === status);
  return <>
    <ConnectionReadStatus time={query.dataUpdatedAt} />
    {query.isPending && <div className="grid gap-3" role="status" aria-label="正在读取规则">
      {[0, 1, 2].map(i => <span key={i} className="h-[120px] rounded-[var(--radius-md)] bg-[var(--color-muted)]" />)}
    </div>}
    {query.isError && <Feedback error={query.error} retry={() => void query.refetch()} />}
    <section id="rule-records" aria-label="规则列表">
      <h2>规则目录</h2>
      <fieldset className="record-filters">
        <legend className="sr-only">按规则状态查看</legend>
        {(Object.keys(ruleStatusLabels) as Rule['displayStatus'][]).map(value => <label className="record-filter" key={value}>
          <input type="radio" name="rule-status" checked={status === value} onChange={() => setStatus(value)} />
          <span>{ruleStatusLabels[value]}</span>
        </label>)}
      </fieldset>
      <div className="record-list">
        {items.map(rule => <RuleCard key={rule.ruleId} rule={rule} visible={rule.displayStatus === status} readOnly={readOnly} />)}
        {query.data && visible.length === 0 && <p className="muted">没有{ruleStatusLabels[status]}的规则</p>}
      </div>
    </section>
  </>;
}
