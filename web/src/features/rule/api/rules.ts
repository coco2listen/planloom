import { useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { Rule, RuleDraft, RuleList, RuleMajorAction, RuleMajorPreview } from '../types/rule';

export function useRules(includeDisabled: boolean) {
  return useQuery<RuleList>({
    queryKey: ['rules', includeDisabled],
    queryFn: ({ signal }) => request<RuleList>('/api/rules?includeDisabled=' + includeDisabled, { signal })
      .then(response => response.data.data),
    placeholderData: (previous: RuleList | undefined) => previous,
  });
}

export function useRuleWrite(id: string) {
  const query = useQueryClient();
  const path = '/api/rules/' + encodeURIComponent(id);
  const refresh = () => query.invalidateQueries({ queryKey: ['rules'] });

  async function edit(json: { baseVersion: number; body: string }, headers: HeadersInit) {
    const updated = await request<Rule>(path, { method: 'PATCH', json, headers });
    await refresh();
    return updated.data.data;
  }

  async function preview(action: RuleMajorAction, json: RuleDraft) {
    return (await request<RuleMajorPreview>(path + '/' + action + '/preview', { method: 'POST', json })).data.data;
  }

  async function apply(action: RuleMajorAction, json: RuleDraft & { previewBasis: string }, headers: HeadersInit) {
    await request<{ outcome: 'APPLIED'; rule: Rule }>(path + '/' + action, {
      method: action === 'scope' ? 'PUT' : 'POST', json, headers,
    });
    await refresh();
  }

  return { edit, preview, apply, refresh };
}
