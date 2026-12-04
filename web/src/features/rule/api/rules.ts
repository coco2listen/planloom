import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ruleMajorSchema, ruleTextSchema } from './validation';
import { ProblemError, request } from '../../../lib/http';
import type { Rule, RuleDraft, RuleList, RuleMajorAction, RuleMajorPreview } from '../types/rule';

export function useRules(includeDisabled: boolean) {
  return useQuery<RuleList>({
    queryKey: ['rules', includeDisabled],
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

  async function submit<T>(path: string, method: string, json: unknown, options?: { readOnly?: boolean }) {
    try {
      return (await request<T>(path, { method, json, ...options })).data.data;
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.status === 409) await refresh();
      throw failure;
    }
  }

  async function edit(json: { body: string }) {
    const updated = await submit<Rule>(path, 'PATCH', ruleTextSchema.parse(json));
    await refresh();
    return updated;
  }

  async function preview(action: RuleMajorAction, json: RuleDraft) {
    return submit<RuleMajorPreview>(path + '/' + action + '/preview', 'POST', ruleMajorSchema(action, false).parse(json), { readOnly: true });
  }

  async function apply(action: RuleMajorAction, json: RuleDraft & { previewBasis: string }) {
    await submit<{ outcome: 'APPLIED'; rule: Rule }>(path + '/' + action, action === 'scope' ? 'PUT' : 'POST',
      ruleMajorSchema(action, true).parse(json));
    await refresh();
  }

  async function readLatest(workspace: string | undefined) {
    if (!workspace || workspace !== getWorkspaceAdmission().workspace?.path) throw new Error('请切回原规划空间。');
    const { items } = (await request<RuleList>('/api/rules?includeDisabled=true')).data.data;
    if (workspace !== getWorkspaceAdmission().workspace?.path) throw new Error('请切回原规划空间。');
    const current = items.find(item => item.ruleId === id);
    if (!current) throw new Error('无法读取这条规则。');
    void refresh();
    return current;
  }
  return { edit, preview, apply, refresh, readLatest };
}
