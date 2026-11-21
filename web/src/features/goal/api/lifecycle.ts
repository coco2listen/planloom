import { useQueryClient } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { GoalDetail, GoalHeader, Milestone } from '../types/goal';
import type { ArchiveAction, CompletionAction, GoalCompletionPreview, LifecycleAction, LifecycleImpact, LifecycleTarget } from '../types/lifecycle';

function operationPath(target: LifecycleTarget, action: LifecycleAction | ArchiveAction | CompletionAction) {
  return '/api/' + (target.kind === 'goal' ? 'goals/' : 'milestones/') + encodeURIComponent(target.id) + '/' + action.toLowerCase().replace('_', '-');
}

export function useGoalLifecycle(goalId: string) {
  const query = useQueryClient();
  const queryKey = ['goals', 'detail', goalId];

  async function currentDetail() {
    return (await request<GoalDetail>('/api/goals/' + encodeURIComponent(goalId))).data.data;
  }

  async function currentVersion(target: LifecycleTarget) {
    const detail = await currentDetail();
    const object = target.kind === 'goal' ? detail.goal : detail.milestones.find(item => item.milestoneId === target.id);
    if (!object) throw new Error('未找到里程碑');
    return object.version;
  }

  async function preview(target: LifecycleTarget, action: LifecycleAction, baseVersion: number) {
    const response = await request<LifecycleImpact>(operationPath(target, action) + '/preview', {
      method: 'POST', json: { baseVersion },
    });
    return response.data.data;
  }

  async function previewCompletion(target: LifecycleTarget, baseVersion: number) {
    const response = await request<GoalCompletionPreview>(operationPath(target, 'COMPLETE') + '/preview', {
      method: 'POST', json: { baseVersion },
    });
    return response.data.data;
  }

  async function apply(target: LifecycleTarget, action: LifecycleAction | ArchiveAction | CompletionAction, baseVersion: number,
    headers: HeadersInit, previewBasis?: string) {
    const response = await request<GoalHeader | { goal?: GoalHeader; milestone?: Milestone }>(operationPath(target, action), {
      method: 'POST', json: { baseVersion, previewBasis }, headers,
    });
    const result = response.data.data;
    query.setQueryData<GoalDetail>(queryKey, previous => {
      if (!previous) return previous;
      if ('goalId' in result) return { ...previous, goal: result };
      if (result.goal) return { ...previous, goal: result.goal };
      return { ...previous, milestones: previous.milestones.map(milestone =>
        milestone.milestoneId === result.milestone?.milestoneId ? result.milestone : milestone) };
    });
    void query.invalidateQueries({ queryKey: ['goals'] });
    void query.invalidateQueries({ queryKey: ['tasks'] });
    void query.invalidateQueries({ queryKey: ['app-shell'] });
  }

  return { currentDetail, currentVersion, preview, previewCompletion, apply };
}
