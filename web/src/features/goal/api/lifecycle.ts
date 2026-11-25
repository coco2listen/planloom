import { useQueryClient } from '@tanstack/react-query';
import { ProblemError, request } from '../../../lib/http';
import type { GoalDetail, GoalHeader, Milestone } from '../types/goal';
import type { ArchiveAction, CompletionAction, GoalCompletionPreview, LifecycleAction, LifecycleImpact, LifecycleTarget } from '../types/lifecycle';

function operationPath(target: LifecycleTarget, action: LifecycleAction | ArchiveAction | CompletionAction) {
  return '/api/' + (target.kind === 'goal' ? 'goals/' : 'milestones/') + encodeURIComponent(target.id) + '/' + action.toLowerCase().replace('_', '-');
}

export function useGoalLifecycle(goalId: string) {
  const query = useQueryClient();
  const queryKey = ['goals', 'detail', goalId];

  const cachedGoal = () => query.getQueryData<GoalDetail>(queryKey)?.goal;

  async function currentDetail() {
    return (await request<GoalDetail>('/api/goals/' + encodeURIComponent(goalId))).data.data;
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

  async function write<T>(path: string, json: object, headers?: HeadersInit) {
    try {
      return (await request<T>(path, { method: 'POST', json, headers })).data.data;
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.status === 409) refresh();
      throw failure;
    }
  }

  function preview(target: LifecycleTarget, action: LifecycleAction, baseVersion: number) {
    return write<LifecycleImpact>(operationPath(target, action) + '/preview', { baseVersion });
  }

  function previewCompletion(target: LifecycleTarget, baseVersion: number) {
    return write<GoalCompletionPreview>(operationPath(target, 'COMPLETE') + '/preview', { baseVersion });
  }

  async function apply(target: LifecycleTarget, action: LifecycleAction | CompletionAction, baseVersion: number,
    headers: HeadersInit, previewBasis?: string) {
    const result = await write<GoalHeader | { goal?: GoalHeader; milestone?: Milestone }>(
      operationPath(target, action), { baseVersion, previewBasis }, headers);
    query.setQueryData<GoalDetail>(queryKey, previous => {
      if (!previous) return previous;
      if ('goalId' in result) return { ...previous, goal: result };
      if (result.goal) return { ...previous, goal: result.goal };
      return { ...previous, milestones: previous.milestones.map(milestone =>
        milestone.milestoneId === result.milestone?.milestoneId ? result.milestone : milestone) };
    });
    refresh();
  }

  async function applyArchive(goal: GoalHeader, action: ArchiveAction, headers: HeadersInit) {
    const path = operationPath({ kind: 'goal', id: goal.goalId, name: goal.name, version: goal.version }, action);
    const updated = (await request<GoalHeader>(path, { method: 'POST', json: { baseVersion: goal.version }, headers })).data.data;
    query.setQueryData<GoalDetail>(queryKey, previous =>
      previous && previous.goal.version <= updated.version ? { ...previous, goal: updated } : previous);
    void query.invalidateQueries({ queryKey: ['goals'] });
    void query.invalidateQueries({ queryKey: ['entity-history', 'GOAL', goalId] });
    return updated;
  }

  async function refreshArchive() {
    const latest = await currentDetail();
    query.setQueryData<GoalDetail>(queryKey, previous =>
      previous && previous.goal.version > latest.goal.version ? previous : latest);
    void query.invalidateQueries({ queryKey: ['goals', 'list'] });
    void query.invalidateQueries({ queryKey: ['entity-history', 'GOAL', goalId] });
  }

  return { cachedGoal, currentDetail, currentVersion, preview, previewCompletion, apply, applyArchive, refreshArchive };
}
