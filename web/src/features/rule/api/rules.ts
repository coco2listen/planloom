import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { appliedRuleResponseSchema, ruleMajorSchema, ruleResponseSchema, ruleTextSchema } from './validation';
import { ProblemError, request } from '../../../lib/http';
import { readEntityHistory } from '../../audit/api/history';
import type { Rule, RuleDraft, RuleList, RuleMajorAction, RuleMajorPreview, RuleProposal, RuleScope } from '../types/rule';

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

  async function submit<T>(path: string, method: string, json: unknown, options?: { readOnly?: boolean; validateData?: (value: T) => boolean }) {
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

  async function preview(action: RuleMajorAction, json: RuleDraft) {
    return submit<RuleMajorPreview>(path + '/' + action + '/preview', 'POST', ruleMajorSchema(action, false).parse(json), { readOnly: true });
  }

  async function apply(action: RuleMajorAction, json: RuleDraft & { previewBasis: string }) {
    await submit<{ outcome: 'APPLIED'; rule: Rule }>(path + '/' + action, action === 'scope' ? 'PUT' : 'POST',
      ruleMajorSchema(action, true).parse(json), {
        validateData: value => appliedRuleResponseSchema.safeParse(value).success && value.rule.ruleId === id
          && value.rule.version >= json.baseVersion
          && (action !== 'disable' || value.rule.status === 'DISABLED')
          && (action !== 'enable' || value.rule.status === 'ACTIVE'),
      });
    await refresh();
  }

  async function readLatest(workspace: string | undefined) {
    if (!workspace || workspace !== getWorkspaceAdmission().workspace?.path) throw new Error('请切回原规划空间。');
    const { items } = (await request<RuleList>('/api/rules?includeDisabled=true')).data.data;
    if (workspace !== getWorkspaceAdmission().workspace?.path) throw new Error('请切回原规划空间。');
    const current = items.find(item => item.ruleId === id);
    if (!current || !ruleResponseSchema.safeParse(current).success) throw new Error('无法读取这条规则。');
    void refresh();
    return current;
  }
  return { edit, preview, apply, refresh, readLatest };
}

export type RuleApprovalEvidence = { ruleId: string | null; approved: boolean; current?: Rule; matches?: boolean };

function sameScope(left: RuleScope, right: RuleScope) {
  return left.kind === right.kind && left.dateFrom === right.dateFrom && left.dateTo === right.dateTo
    && left.goals.length === right.goals.length
    && left.goals.every(({ goal }) => right.goals.some(item => item.goal.id === goal.id));
}

async function hasApprovalHistory(ruleId: string, operationId: string, pendingId: string, checkWorkspace: () => void) {
  let cursor: string | null = null;
  do {
    checkWorkspace();
    const history = await readEntityHistory('RULE', ruleId, { before: cursor });
    if (history.items.some(entry => entry.operationId === operationId && entry.viaPendingChange?.pendingChangeId === pendingId)) {
      return true;
    }
    cursor = history.nextCursor;
  } while (cursor);
  return false;
}

export async function readRuleApproval(change: RuleProposal, workspace: string): Promise<RuleApprovalEvidence> {
  const ruleId = change.target.id;
  if (!ruleId) return { ruleId, approved: false };
  const checkWorkspace = () => {
    if (getWorkspaceAdmission().workspace?.path !== workspace) throw new Error('请切回原规划空间后重新读取。');
  };
  checkWorkspace();
  const [latest, approved] = await Promise.all([
    request<RuleList>('/api/rules?includeDisabled=true'),
    change.resolvedOperationId
      ? hasApprovalHistory(ruleId, change.resolvedOperationId, change.pendingChangeId, checkWorkspace)
      : false,
  ]);
  checkWorkspace();
  const current = latest.data.data.items.find(item => item.ruleId === ruleId);
  if (!current) return { ruleId, approved };
  if (!ruleResponseSchema.safeParse(current).success) throw new Error('无法读取这条规则。');

  const matches = (() => {
    switch (change.changeType) {
      case 'RULE_CREATE':
        return current.displayStatus === 'ACTIVE' && current.body === change.ruleCreate.body && sameScope(current.scope, change.ruleCreate.scope);
      case 'RULE_SCOPE_CHANGE':
        return sameScope(current.scope, change.ruleScopeChange.after);
      case 'RULE_DISABLE':
        return current.status === 'DISABLED' && sameScope(current.scope, change.ruleDisable.scopeAfter);
      case 'RULE_ENABLE':
        return current.status === 'ACTIVE' && sameScope(current.scope, change.ruleEnable.scopeAfter);
    }
  })();
  return { ruleId, approved, current, matches };
}
