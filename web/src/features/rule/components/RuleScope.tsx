import { Calendar, FlagTriangleRight } from 'lucide-react';
import type { RuleScope as Scope } from '../types/rule';

const kinds = {
  GLOBAL: '全局规则',
  LONG_TERM: '长期规则',
  TEMPORARY: '临时规则',
  GOAL_SCOPE_EMPTIED: '目标范围已清空',
};

const dateFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'UTC', month: 'long', day: 'numeric' });

export function shortDate(value: string) {
  return dateFormat.format(new Date(value));
}

function dates(scope: Scope, empty: string) {
  if (!scope.dateFrom || !scope.dateTo) return empty;
  if (scope.dateFrom === scope.dateTo) return shortDate(scope.dateFrom);
  return shortDate(scope.dateFrom) + ' 至 ' + shortDate(scope.dateTo);
}

export function scopeSummary(scope: Scope) {
  const targets = scope.goals.length ? '目标 ' + scope.goals.map(({ goal }) => goal.name ?? '已永久删除').join('、') : '所有目标';
  if (scope.kind === 'GOAL_SCOPE_EMPTIED') return kinds[scope.kind] + ' · ' + dates(scope, '不限日期');
  return kinds[scope.kind] + ' · ' + targets + ' · ' + dates(scope, '不限日期');
}

export function RuleScope({ scope }: { scope: Scope }) {
  if (scope.kind === 'GOAL_SCOPE_EMPTIED') return <span className="rule-scope-cleared">{kinds[scope.kind]}</span>;
  return <div className="rule-scope">
    <span className="rule-scope-dimension"><FlagTriangleRight size={14} aria-hidden="true" />目标
      {scope.goals.length ? scope.goals.map(({ goal }) => <span key={goal.id} className="rule-scope-value">
        {goal.name ?? '已永久删除'}
      </span>) : <span className="rule-scope-plain">所有目标</span>}
    </span>
    <span className="rule-scope-dimension"><Calendar size={14} aria-hidden="true" />日期
      <span className={scope.dateFrom ? 'rule-scope-value' : 'rule-scope-plain'}>{dates(scope, '所有日期')}</span>
    </span>
    <span>{kinds[scope.kind]}</span>
  </div>;
}
