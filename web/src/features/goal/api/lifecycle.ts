import { useQueryClient } from '@tanstack/react-query';
import { ProblemError, request } from '../../../lib/http';
import { type GoalDetail, type GoalHeader, type Milestone } from '../types/goal';
import type { CompletionAction, LifecycleAction, LifecycleTarget } from '../types/lifecycle';

function operationPath(target: LifecycleTarget, action: LifecycleAction | CompletionAction) {
  return '/api/' + (target.kind === 'goal' ? 'goals/' : 'milestones/') + encodeURIComponent(target.id) + '/' + action.toLowerCase().replace('_', '-');
}

export function useGoalLifecycle(goalId: string) {
  const query = useQueryClient();
  const queryKey = ['goals', 'detail', goalId];

  function refresh() {
    void query.invalidateQueries({ queryKey: ['goals'] });
    void query.invalidateQueries({ queryKey: ['tasks'] });
    void query.invalidateQueries({ queryKey: ['rules'] });
    void query.invalidateQueries({ queryKey: ['app-shell'] });
  }

  async function apply(target: LifecycleTarget, action: LifecycleAction | CompletionAction) {
    let result: GoalHeader | { goal?: GoalHeader; milestone?: Milestone };
    try {
      result = (await request<typeof result>(operationPath(target, action), { method: 'POST' })).data.data;
    } catch (failure) {
      if (failure instanceof ProblemError && failure.status === 409) refresh();
      throw failure;
    }
    query.setQueryData<GoalDetail>(queryKey, previous => {
      if (!previous) return previous;
      if ('goalId' in result) return { ...previous, goal: result };
      if (result.goal) return { ...previous, goal: result.goal };
      return { ...previous, milestones: previous.milestones.map(milestone =>
        milestone.milestoneId === result.milestone?.milestoneId ? result.milestone : milestone) };
    });
    refresh();
  }

  return { apply };
}
