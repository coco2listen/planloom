import { useState } from 'react';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Feedback } from '../../../components/common/Feedback';
import { useServiceUnavailable } from '../../../app/service-health';
import { useRules } from '../api/rules';
import { RuleCard } from '../components/RuleCard';
import type { Rule } from '../types/rule';
import './rules.css';

const filters = [
  ['ACTIVE', '生效中'],
  ['EXPIRED', '已过期'],
  ['DISABLED', '已停用'],
] as const;

export function RulesPage() {
  const [status, setStatus] = useState<Rule['displayStatus']>('ACTIVE');
  const query = useRules(true);
  const readOnly = useServiceUnavailable() || query.isError;
  const data = query.data;
  const items = data?.items ?? [];
  const visible = items.filter(rule => rule.displayStatus === status);
  return <>
    <ConnectionReadStatus time={query.dataUpdatedAt} />
    {query.isPending && <div className="rule-loading" role="status" aria-label="正在读取规则"><span /><span /><span /></div>}
    {query.isError && <Feedback error={query.error} retry={() => void query.refetch()} />}
    <section id="rule-records" aria-label="规则列表">
      <h2>规则目录</h2>
      <fieldset className="record-filters">
        <legend className="sr-only">按规则状态查看</legend>
        {filters.map(([value, label]) => <label className="record-filter" key={value}>
          <input type="radio" name="rule-status" checked={status === value} onChange={() => setStatus(value)} />
          <span>{label}</span>
        </label>)}
      </fieldset>
      <div className="record-list">
        {items.map(rule => <RuleCard key={rule.ruleId} rule={rule} visible={rule.displayStatus === status} readOnly={readOnly} />)}
        {data && visible.length === 0 && <p className="muted">没有{filters.find(([value]) => value === status)?.[1]}的规则</p>}
      </div>
    </section>
  </>;
}
