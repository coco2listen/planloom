import { Calendar, FlagTriangleRight } from 'lucide-react';
import type { RuleScope as Scope } from '../types/rule';

const kinds = { GLOBAL: '全局规则', LONG_TERM: '长期规则', TEMPORARY: '临时规则', GOAL_SCOPE_EMPTIED: '目标范围已清空' };
const fmt = new Intl.DateTimeFormat('zh-CN', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
const pill = 'rounded-full px-2 py-[3px] break-words border border-[var(--color-rules-line)] text-[var(--color-foreground-soft)]';

function dates(scope: Scope) {
  if (!scope.dateFrom || !scope.dateTo) return '所有日期';
  return scope.dateFrom === scope.dateTo ? fmt.format(new Date(scope.dateFrom)) : fmt.format(new Date(scope.dateFrom)) + ' 至 ' + fmt.format(new Date(scope.dateTo));
}

export function RuleScope({ scope }: { scope: Scope }) {
  return <div className="flex flex-wrap items-center gap-3 min-w-0 text-[var(--text-xs)] leading-[18px] text-[var(--color-muted-foreground)]">
    <span className="flex flex-wrap items-center gap-1.5 min-w-0"><FlagTriangleRight size={14} aria-hidden="true" />目标
      {scope.kind === 'GOAL_SCOPE_EMPTIED'
        ? <span className="w-fit rounded-full px-2 py-[3px] break-words bg-[var(--color-warning-soft)]">范围已清空</span>
        : scope.goals.length
          ? scope.goals.map(({ goal }) => <span key={goal.id} className={pill}>{goal.name ?? '已永久删除'}</span>)
          : <span className="text-[var(--text-sm)] leading-5 text-[var(--color-foreground-soft)]">所有目标</span>}
    </span>
    <span className="flex flex-wrap items-center gap-1.5 min-w-0 pl-3.5 border-l border-[var(--color-divider)]"><Calendar size={14} aria-hidden="true" />日期
      <span className={scope.dateFrom ? pill : 'text-[var(--text-sm)] leading-5 text-[var(--color-foreground-soft)]'}>{dates(scope)}</span>
    </span>
    {scope.kind !== 'GOAL_SCOPE_EMPTIED' && <span>{kinds[scope.kind]}</span>}
  </div>;
}
