import { Calendar, FlagTriangleRight } from 'lucide-react';
import type { RuleScope as Scope } from '../types/rule';

const kinds = {
  GLOBAL: '全局规则',
  LONG_TERM: '长期规则',
  TEMPORARY: '临时规则',
  GOAL_SCOPE_EMPTIED: '目标范围已清空',
};

const dateFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });

function shortDate(value: string) {
  return dateFormat.format(new Date(value));
}

function dates(scope: Scope, empty: string) {
  if (!scope.dateFrom || !scope.dateTo) return empty;
  if (scope.dateFrom === scope.dateTo) return shortDate(scope.dateFrom);
  return shortDate(scope.dateFrom) + ' 至 ' + shortDate(scope.dateTo);
}

export function RuleScope({ scope }: { scope: Scope }) {
  return <div className="rule-scope">
    <span className="rule-scope-dimension"><FlagTriangleRight size={14} aria-hidden="true" />目标
      {scope.kind === 'GOAL_SCOPE_EMPTIED' ? <span className="rule-scope-cleared">范围已清空</span> : scope.goals.length ? scope.goals.map(({ goal }) => <span key={goal.id} className="rule-scope-value">
        {goal.name ?? '已永久删除'}
      </span>) : <span className="rule-scope-plain">所有目标</span>}
    </span>
    <span className="rule-scope-dimension"><Calendar size={14} aria-hidden="true" />日期
      <span className={scope.dateFrom ? 'rule-scope-value' : 'rule-scope-plain'}>{dates(scope, '所有日期')}</span>
    </span>
    {scope.kind !== 'GOAL_SCOPE_EMPTIED' && <span>{kinds[scope.kind]}</span>}
  </div>;
}
