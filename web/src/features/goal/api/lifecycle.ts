import { useQueryClient } from '@tanstack/react-query';
import { readEntityHistory } from '../../audit/api/history';
import { ProblemError, request } from '../../../lib/http';
import { goalStatuses, milestoneStatuses, type GoalDetail, type GoalHeader, type Milestone } from '../types/goal';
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

  async function reviewCurrent(target: LifecycleTarget) {
    const detail = await currentDetail();
    const object = target.kind === 'goal' ? detail.goal : detail.milestones.find(item => item.milestoneId === target.id);
    if (!object) throw new Error('未找到里程碑');
    await readEntityHistory('GOAL', goalId);
    query.setQueryData(queryKey, detail);
    const status = 'goalId' in object ? goalStatuses[object.status] : milestoneStatuses[object.status];
    return '当前状态为' + status + '，版本 ' + object.version + '。原请求结果仍待核实。';
  }

  async function currentVersion(target: LifecycleTarget) {
    const detail = await currentDetail();
    const object = target.kind === 'goal' ? detail.goal : detail.milestones.find(item => item.milestoneId === target.id);
    if (!object) throw new Error('未找到里程碑');
    return object.version;
  }

  function refresh() {
    void query.invalidateQueries({ queryKey: ['goals'] });
    void query.invalidateQueries({ queryKey: ['tasks'] });
    void query.invalidateQueries({ queryKey: ['rules'] });
    void query.invalidateQueries({ queryKey: ['pending-changes'] });
    void query.invalidateQueries({ queryKey: ['app-shell'] });
  }

  async function submit<T>(path: string, json: object, options?: { headers?: HeadersInit; readOnly?: boolean }) {
    try {
      return (await request<T>(path, { method: 'POST', json, ...options })).data.data;
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.status === 409) refresh();
      throw failure;
    }
  }

  function preview(target: LifecycleTarget, action: LifecycleAction, baseVersion: number) {
    return submit<LifecycleImpact>(operationPath(target, action) + '/preview', { baseVersion }, { readOnly: true });
  }

  function previewCompletion(target: LifecycleTarget, baseVersion: number) {
    return submit<GoalCompletionPreview>(operationPath(target, 'COMPLETE') + '/preview', { baseVersion }, { readOnly: true });
  }

  async function apply(target: LifecycleTarget, action: LifecycleAction | CompletionAction, baseVersion: number,
    previewBasis?: string) {
    const result = await submit<GoalHeader | { goal?: GoalHeader; milestone?: Milestone }>(
      operationPath(target, action), { baseVersion, previewBasis });
    query.setQueryData<GoalDetail>(queryKey, previous => {
      if (!previous) return previous;
      if ('goalId' in result) return { ...previous, goal: result };
      if (result.goal) return { ...previous, goal: result.goal };
      return { ...previous, milestones: previous.milestones.map(milestone =>
        milestone.milestoneId === result.milestone?.milestoneId ? result.milestone : milestone) };
    });
    refresh();
  }

  return { currentDetail, reviewCurrent, currentVersion, preview, previewCompletion, apply };
}
