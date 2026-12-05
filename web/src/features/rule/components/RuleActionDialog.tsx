import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useRef, useState } from 'react';
import { RulesDialog } from '../../../components/rules/RulesDialog';
import { Feedback } from '../../../components/common/Feedback';
import { useListGoals } from '../../goal/api/goals';
import { goalStatuses } from '../../goal/types/goal';
import { ruleActionFormSchema, type RuleActionForm } from '../api/validation';
import { useRuleWrite } from '../api/rules';
import type { Rule, RuleDraft, RuleMajorAction, RuleScope } from '../types/rule';
import { scopeSummary } from './RuleScope';

const labels = {
  scope: { title: '调整适用范围', apply: '确认调整' },
  enable: { title: '恢复规则', apply: '恢复规则' },
  disable: { title: '停用规则', apply: '停用规则' },
};

export type RuleActionDraft = RuleActionForm;

export function RuleActionDialog({ rule, action, staged, close, onBack, readOnly }: {
  rule: Rule;
  readOnly: boolean;
  action: RuleMajorAction;
  staged?: RuleActionDraft;
  close: (draft?: RuleActionDraft) => void;
  onBack: () => void;
}) {
  const [originalRule] = useState(rule);
  const reselect = action === 'enable' && originalRule.disabledReason === 'GOAL_SCOPE_EMPTIED';
  const selects = action === 'scope' || reselect;
  const form = useForm<RuleActionForm>({
    resolver: zodResolver(ruleActionFormSchema(action, reselect)),
    mode: 'onChange',
    defaultValues: staged ?? {
      selected: rule.scope.goals.map(({ goal }) => goal.id),
      from: rule.scope.dateFrom ?? '',
      to: rule.scope.dateTo ?? '',
    },
  });
  const selected = useWatch({ control: form.control, name: 'selected' });
  const [preview, setPreview] = useState<RuleScope>();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const processing = useRef(false);
  const api = useRuleWrite(rule.ruleId);
  const goals = useListGoals({ includeArchived: true, status: 'all' });
  const options = goals.data?.items.filter(goal =>
    goal.status === 'ACTIVE' || goal.status === 'PAUSED' || selected.includes(goal.goalId));
  const impact = selects ? preview : rule.scope;
  const added = impact?.goals.filter(({ goal }) => !originalRule.scope.goals.some(item => item.goal.id === goal.id));
  const removed = impact && originalRule.scope.goals
    .filter(({ goal }) => !impact.goals.some(item => item.goal.id === goal.id));
  const description = {
    scope: '选择适用的目标和业务日期区间。日期区间包含首尾两天。',
    disable: '停用后，规划对话将不再读取这条规则。你可以随时恢复。',
    enable: reselect ? '原目标已永久删除。恢复前必须选择至少一个目标。' : '恢复后沿用当前正文与适用范围。',
  }[action];

  function changed() {
    setError(undefined);
    setPreview(undefined);
  }

  function toggle(id: string) {
    form.setValue('selected', selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id],
      { shouldDirty: true, shouldValidate: true });
    changed();
  }

  function draft({ selected, from, to }: RuleActionForm): RuleDraft {
    if (action === 'scope') return { goalIds: selected, dateFrom: from || null, dateTo: to || null };
    if (reselect) return { goalIds: selected };
    return {};
  }

  async function submit(data: RuleActionForm) {
    if (readOnly || processing.current) return;
    if (!impact) {
      const picked: RuleScope['goals'] = (options ?? []).filter(goal => data.selected.includes(goal.goalId))
        .map(goal => ({
          goal: { id: goal.goalId, name: goal.name, type: 'GOAL', deleted: false },
          status: goal.status,
        }));
      const dateFrom = action === 'scope' ? (data.from || null) : rule.scope.dateFrom;
      const dateTo = action === 'scope' ? (data.to || null) : rule.scope.dateTo;
      const kind = dateFrom ? 'TEMPORARY' : picked.length ? 'LONG_TERM' : 'GLOBAL';
      setPreview({ kind, goals: picked, dateFrom, dateTo });
      return;
    }
    processing.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await api.apply(action, draft(data));
      close();
    } catch (failure) {
      setError(failure);
    } finally {
      processing.current = false;
      setBusy(false);
    }
  }

  return <RulesDialog title={labels[action].title} onClose={() => close(selects ? form.getValues() : undefined)} busy={busy}>
    <form className="stack rule-form" onSubmit={event => {
      void form.handleSubmit(submit)(event);
    }}>
      <p className="muted">{description}</p>
      {action !== 'scope' && <div className="rule-form-value"><strong>规则</strong><p>{rule.body}</p></div>}
      {reselect && rule.disabledAt && <p className="muted">
        停用日期 {new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long' }).format(new Date(rule.disabledAt))}
      </p>}
      {selects && <fieldset className="rule-goal-picker" disabled={busy}>
        <legend>{reselect ? '恢复后生效的目标' : '目标集合'}</legend>
        {goals.isPending && <p className="muted">正在读取目标…</p>}
        {goals.isError && <Feedback error={goals.error} retry={() => void goals.refetch()} />}
        {options?.map(goal => <label key={goal.goalId} className="rule-goal-option">
          <input type="checkbox" checked={selected.includes(goal.goalId)} onChange={() => toggle(goal.goalId)} />
          {goal.name}<small className="muted">{goalStatuses[goal.status]}</small>
        </label>)}
        {reselect && selected.length === 0 && <p className="muted">请至少选择一个目标</p>}
      </fieldset>}
      {action === 'scope' && <div className="field-pair">
        <label className="field">开始日期<input type="date" disabled={busy}
          {...form.register('from', { deps: 'to', onChange: changed })} /></label>
        <label className="field">结束日期<input type="date" disabled={busy}
          {...form.register('to', { onChange: changed })} /></label>
      </div>}
      {form.formState.errors.to && <Feedback>{form.formState.errors.to.message}</Feedback>}
      {impact && <section className="rule-form-impact" aria-label="影响预览">
        <strong>影响预览</strong>
        {action === 'scope' ? <>
          <p>{scopeSummary(originalRule.scope)} → {scopeSummary(impact)}</p>
          {Boolean(added?.length) && <p>新增目标：{added?.map(({ goal }) => goal.name).join('、')}</p>}
          {Boolean(removed?.length) && <p>移除目标：{removed?.map(({ goal }) => goal.name).join('、')}</p>}
        </> : <p>{action === 'enable' ? '恢复后按此范围生效' : '停用此范围的规划规则'} · {scopeSummary(impact)}</p>}
      </section>}
      <Feedback error={error} />
      <footer className="rule-dialog-footer">
        <button type="button" className="quiet" disabled={busy} onClick={onBack}>返回规则详情</button>
        <button type="submit" className={action === 'disable' && impact ? 'button-danger' : 'button-primary'}
          disabled={readOnly || busy
            || !form.formState.isValid || (selects && (!options || goals.isError))}>
          {busy ? '正在执行…' : impact ? labels[action].apply : '预览影响'}
        </button>
      </footer>
    </form>
  </RulesDialog>;
}
