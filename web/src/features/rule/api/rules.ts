import { useQuery, useQueryClient } from '@tanstack/react-query';
import { appliedRuleResponseSchema, ruleScopeActionSchema, ruleResponseSchema, ruleTextSchema } from './validation';
import { ProblemError, request } from '../../../lib/http';
import type { Rule, RuleDraft, RuleList, RuleScopeAction } from '../types/rule';

export function useRules(includeDisabled: boolean, enabled = true) {
  return useQuery<RuleList>({
    queryKey: ['rules', includeDisabled],
    enabled,
    refetchOnWindowFocus: 'always',
    queryFn: ({ signal }) => request<RuleList>('/api/rules?includeDisabled=' + includeDisabled, { signal })
      .then(response => response.data.data),
    placeholderData: (previous: RuleList | undefined) => previous,
  });
}

export function useRuleWrite(id: string) {
  const query = useQueryClient();
  const path = '/api/rules/' + encodeURIComponent(id);
  const refresh = () => query.invalidateQueries({ queryKey: ['rules'] });

  async function submit<T>(path: string, method: string, json: unknown, options?: { validateData?: (value: T) => boolean }) {
    try {
      return (await request<T>(path, { method, json, ...options })).data.data;
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.status === 409) await refresh();
      throw failure;
    }
  }

  async function edit(json: { body: string }) {
    const input = ruleTextSchema.parse(json);
    const updated = await submit<Rule>(path, 'PATCH', input, {
      validateData: value => ruleResponseSchema.safeParse(value).success && value.ruleId === id && value.body === input.body,
    });
    await refresh();
    return updated;
  }

  async function apply(action: RuleScopeAction, json: RuleDraft) {
    await submit<{ outcome: 'APPLIED'; rule: Rule }>(path + '/' + action, action === 'scope' ? 'PUT' : 'POST',
      action === 'disable' ? undefined : ruleScopeActionSchema(action).parse(json), {
        validateData: value => appliedRuleResponseSchema.safeParse(value).success && value.rule.ruleId === id
          && (action !== 'disable' || value.rule.status === 'DISABLED')
          && (action !== 'enable' || value.rule.status === 'ACTIVE'),
      });
    await refresh();
  }

  return { edit, apply, refresh };
}
