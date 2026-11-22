import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useServiceUnavailable } from '../../settings/api/health';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { useListGoals } from '../../goal/api/goals';
import { goalStatuses } from '../../goal/types/goal';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { ruleActionFormSchema, type RuleActionForm } from '../api/validation';
import { useRuleWrite } from '../api/rules';
import type { Rule, RuleDraft, RuleMajorAction, RuleMajorPreview } from '../types/rule';
import { ScopeComparison } from './RuleProposalCard';
import { scopeSummary } from './RuleScope';

const labels = {
  scope: { title: '调整适用范围', apply: '确认调整' },
  enable: { title: '恢复规则', apply: '恢复规则' },
  disable: { title: '停用规则', apply: '停用规则' },
};

export type RuleActionDraft = RuleActionForm;

export function RuleActionDialog({ rule, action, staged, close }: {
  rule: Rule;
  action: RuleMajorAction;
  staged?: RuleActionDraft;
  close: (draft?: RuleActionDraft) => void;
}) {
  const reselect = action === 'enable' && rule.disabledReason === 'GOAL_SCOPE_EMPTIED';
  const selects = action === 'scope' || reselect;
  const [version, setVersion] = useState(rule.version);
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
  const [preview, setPreview] = useState<RuleMajorPreview>();
  const [error, setError] = useState<unknown>();
  const [recheck, setRecheck] = useState(false);
  const [busy, setBusy] = useState<'preview' | 'apply'>();
  const processing = useRef(false);
  const api = useRuleWrite(rule.ruleId);
  const keys = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const original = useRef<RuleDraft & { previewBasis: string }>(undefined);
  const recovery = useWriteReadBack(api.readLatest);
  const uncertain = isUncertainWrite(error);
  const goals = useListGoals({ includeArchived: true, status: 'all' });
  const options = goals.data?.items.filter(goal =>
    goal.status === 'ACTIVE' || goal.status === 'PAUSED' || selected.includes(goal.goalId));
  const initial = useQuery({
    queryKey: ['rule-preview', rule.ruleId, version, action],
    queryFn: () => api.preview(action, { baseVersion: version }),
    enabled: !selects,
    staleTime: 0,
    retry: false,
  });
  const impact = preview ?? (recheck ? undefined : initial.data);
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
    if (action === 'scope') return { baseVersion: version, goalIds: selected, dateFrom: from || null, dateTo: to || null };
    if (reselect) return { baseVersion: version, goalIds: selected };
    return { baseVersion: version };
  }

  async function submit(data: RuleActionForm, apply: boolean) {
    if (disconnected || recovery.required || processing.current) return;
    processing.current = true;
    const input = original.current ?? (apply && impact ? { ...draft(data), previewBasis: impact.previewBasis } : undefined);
    setBusy(input ? 'apply' : 'preview');
    setError(undefined);
    try {
      if (input) {
        await api.apply(action, input, keys.headers(input).headers);
        keys.clear();
        close();
      } else {
        setPreview(await api.preview(action, draft(data)));
      }
    } catch (failure) {
      original.current = isUncertainWrite(failure) ? input : undefined;
      if (input) recovery.requireFor(failure);
      setError(failure);
      if (failure instanceof ProblemError && ['PREVIEW_OUTDATED', 'VERSION_CONFLICT'].includes(failure.problem.code)) {
        keys.clear();
        if (failure.problem.versionConflict) setVersion(failure.problem.versionConflict.currentVersion);
        setPreview(undefined);
        setRecheck(true);
      }
    } finally {
      processing.current = false;
      setBusy(undefined);
    }
  }

  return <Dialog className={action === "scope" ? "rule-edit-dialog" : "rule-status-dialog"} title={labels[action].title} close={() => close(selects ? form.getValues() : undefined)} busy={Boolean(busy)}>
    <form className="stack rule-form" onSubmit={event => {
      if (original.current) {
        event.preventDefault();
        void submit(form.getValues(), true);
      } else {
        void form.handleSubmit(data => submit(data, Boolean(impact)))(event);
      }
    }}>
      <p className="muted">{description}</p>
      {action !== 'scope' && <div className="rule-form-value"><strong>规则</strong><p>{rule.body}</p></div>}
      {reselect && rule.disabledAt && <p className="muted">
        停用日期 {new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long' }).format(new Date(rule.disabledAt))}
      </p>}
      {selects && <fieldset className="rule-goal-picker" disabled={Boolean(busy) || uncertain}>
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
        <label className="field">开始日期<input type="date" disabled={Boolean(busy) || uncertain}
          {...form.register('from', { deps: 'to', onChange: changed })} /></label>
        <label className="field">结束日期<input type="date" disabled={Boolean(busy) || uncertain}
          {...form.register('to', { onChange: changed })} /></label>
      </div>}
      {form.formState.errors.to && <Feedback>{form.formState.errors.to.message}</Feedback>}
      {impact && <section className="rule-form-impact" aria-label="影响预览">
        <strong>影响预览</strong>
        {'before' in impact ? <>
          <ScopeComparison before={scopeSummary(impact.before)} after={scopeSummary(impact.after)} />
          {impact.addedGoals.length > 0 && <p>新增目标：{impact.addedGoals.map(goal => goal.name).join('、')}</p>}
          {impact.removedGoals.length > 0 && <p>移除目标：{impact.removedGoals.map(goal => goal.name).join('、')}</p>}
        </> : <p>{impact.toStatus === 'ACTIVE' ? '恢复后按此范围生效' : '停用此范围的规划规则'} · {scopeSummary(impact.scopeAfter)}</p>}
      </section>}
      {error instanceof Error && <Feedback error={error}
        retry={recovery.required ? () => void recovery.read() : undefined} />}
      <Feedback error={recovery.error} />
      {!selects && initial.isError && !impact && <Feedback error={initial.error} />}
      <footer className="rule-dialog-footer">
        <button type="button" className="button-secondary" disabled={Boolean(busy)} onClick={() => close()}>取消</button>
        <button type="submit" className={action === 'disable' && impact ? 'button-danger' : 'button-primary'}
          disabled={disconnected || recovery.required || Boolean(busy) || (!original.current
            && (!form.formState.isValid || (!selects && initial.isFetching) || (selects && (!options || goals.isError))))}>
          {busy === 'preview' ? '正在预览…' : busy === 'apply' ? '正在执行…' : uncertain && original.current ? '按原请求重试' : impact ? labels[action].apply : '预览影响'}
        </button>
      </footer>
    </form>
  </Dialog>;
}
