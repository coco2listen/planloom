import { useQuery, useQueryClient } from '@tanstack/react-query';
import { snowflakeIdSchema } from '../../../lib/snowflake-id-validation';
import { ProblemError, request } from '../../../lib/http';
import type { Rule, RuleDraft, RuleList, RuleScopeAction } from '../types/rule';

const isRule = (v: Rule | undefined) => Boolean(v && snowflakeIdSchema.safeParse(v.ruleId).success && typeof v.body === 'string' && v.scope && Array.isArray(v.allowedActions));

export function useRules(includeDisabled: boolean, enabled = true) {
  return useQuery<RuleList>({
    queryKey: ['rules', includeDisabled],
    enabled,
    refetchOnWindowFocus: 'always',
    queryFn: ({ signal }) => request<RuleList>('/api/rules?includeDisabled=' + includeDisabled, { signal }).then(r => r.data.data),
    placeholderData: prev => prev,
  });
}

export function useRuleWrite(id: string) {
  const query = useQueryClient();
  const base = '/api/rules/' + encodeURIComponent(id);
  const refresh = () => query.invalidateQueries({ queryKey: ['rules'] });

  async function submit<T>(path: string, method: string, json: unknown, validateData: (value: T) => boolean) {
    try {
      return (await request<T>(path, { method, json, validateData })).data.data;
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.status === 409) await refresh();
      throw failure;
    }
  }

  async function edit(input: { body: string }) {
    const updated = await submit<Rule>(base, 'PATCH', input, v => isRule(v) && v.ruleId === id && v.body === input.body);
    await refresh();
    return updated;
  }

  async function apply(action: RuleScopeAction, json: RuleDraft) {
    await submit<{ outcome: 'APPLIED'; rule: Rule }>(base + '/' + action, action === 'scope' ? 'PUT' : 'POST',
      action === 'disable' ? undefined : json,
      v => v?.outcome === 'APPLIED' && isRule(v.rule) && v.rule.ruleId === id
        && (action !== 'disable' || v.rule.status === 'DISABLED')
        && (action !== 'enable' || v.rule.status === 'ACTIVE'));
    await refresh();
  }

  return { edit, apply, refresh };
}
