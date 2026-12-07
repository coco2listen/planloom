import { useRef, useState } from 'react';
import { RulesDialog } from '../../../components/rules/RulesDialog';
import { Feedback } from '../../../components/common/Feedback';
import { useListGoals } from '../../goal/api/goals';
import { goalStatuses } from '../../goal/types/goal';
import { useRuleWrite } from '../api/rules';
import type { Rule, RuleDraft, RuleScopeAction } from '../types/rule';

const labels = {
  scope: { title: '调整适用范围', apply: '保存范围' },
  enable: { title: '恢复规则', apply: '恢复规则' },
  disable: { title: '停用规则', apply: '停用规则' },
};

export interface RuleActionDraft { selected: string[]; from: string; to: string }

export function RuleActionDialog({ rule, action, staged, close, onBack, readOnly }: {
  rule: Rule; readOnly: boolean; action: RuleScopeAction; staged?: RuleActionDraft;
  close: (draft?: RuleActionDraft) => void; onBack: () => void;
}) {
  const [originalRule] = useState(rule);
  const reselect = action === 'enable' && originalRule.disabledReason === 'GOAL_SCOPE_EMPTIED';
  const selects = action === 'scope' || reselect;
  const [selected, setSelected] = useState<string[]>(staged?.selected ?? rule.scope.goals.map(({ goal }) => goal.id));
  const [from, setFrom] = useState(staged?.from ?? rule.scope.dateFrom ?? '');
  const [to, setTo] = useState(staged?.to ?? rule.scope.dateTo ?? '');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const processing = useRef(false);
  const api = useRuleWrite(rule.ruleId);
  const goals = useListGoals({ includeArchived: true, status: 'all' }, selects);
  const options = goals.data?.items.filter(g => g.status !== 'CANCELLED' || selected.includes(g.goalId));
  const rangeError = action === 'scope' && ((from && !to) || (!from && to) || (from && to && from > to))
    ? '请填写完整日期区间，结束日期不能早于开始日期。' : undefined;
  const valid = !rangeError && (!reselect || selected.length > 0);
  const description = {
    scope: '不选择目标时适用于所有目标。日期区间包含首尾两天，留空则不限日期。',
    disable: '停用后，规划对话将不再读取这条规则。你可以随时恢复。',
    enable: reselect ? '原目标已永久删除。恢复前必须选择至少一个目标。' : '恢复后沿用当前正文与适用范围。',
  }[action];

  async function submit() {
    if (readOnly || processing.current || !valid) return;
    processing.current = true;
    setBusy(true);
    setError(undefined);
    const payload: RuleDraft = action === 'scope' ? { goalIds: selected, dateFrom: from || null, dateTo: to || null }
      : reselect ? { goalIds: selected } : {};
    try {
      await api.apply(action, payload);
      close();
    } catch (failure) {
      setError(failure);
    } finally {
      processing.current = false;
      setBusy(false);
    }
  }

  return <RulesDialog title={labels[action].title} onClose={() => close(selects ? { selected, from, to } : undefined)} busy={busy}>
    <form className="stack" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p className="muted">{description}</p>
      {action !== 'scope' && <div className="border border-[var(--color-rules-line)] rounded-[var(--radius-sm)] px-3 py-2 whitespace-pre-wrap break-words"><strong>规则</strong><p>{rule.body}</p></div>}
      {reselect && rule.disabledAt && <p className="muted">停用日期 {new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long' }).format(new Date(rule.disabledAt))}</p>}
      {selects && <fieldset className="border border-[var(--color-border)] rounded-[var(--radius-sm)] px-2.5 pt-1.5 pb-2.5 max-h-[180px] overflow-auto" disabled={busy}>
        <legend>{reselect ? '恢复后生效的目标' : '目标集合'}</legend>
        {goals.isPending && <p className="muted">正在读取目标…</p>}
        {goals.isError && <Feedback error={goals.error} retry={() => void goals.refetch()} />}
        {options?.map(goal => <label key={goal.goalId} className="flex flex-wrap items-center gap-2 py-[3px]">
          <input type="checkbox" checked={selected.includes(goal.goalId)}
            onChange={() => { setSelected(s => s.includes(goal.goalId) ? s.filter(x => x !== goal.goalId) : [...s, goal.goalId]); setError(undefined); }} />
          {goal.name}<small className="muted ml-auto">{goalStatuses[goal.status]}</small>
        </label>)}
        {reselect && selected.length === 0 && <p className="muted">请至少选择一个目标</p>}
      </fieldset>}
      {action === 'scope' && <div className="field-pair">
        <label className="field">开始日期<input type="date" disabled={busy} value={from} onChange={e => { setFrom(e.target.value); setError(undefined); }} /></label>
        <label className="field">结束日期<input type="date" disabled={busy} value={to} onChange={e => { setTo(e.target.value); setError(undefined); }} /></label>
      </div>}
      {rangeError && <Feedback>{rangeError}</Feedback>}
      <Feedback error={error} />
      <footer className="flex flex-wrap justify-end items-center gap-2">
        <button type="button" className="quiet" disabled={busy} onClick={onBack}>返回规则详情</button>
        <button type="submit" className={action === 'disable' ? 'button-danger' : 'button-primary'}
          disabled={readOnly || busy || !valid || (selects && (!options || goals.isError))}>
          {busy ? '正在执行…' : labels[action].apply}
        </button>
      </footer>
    </form>
  </RulesDialog>;
}
