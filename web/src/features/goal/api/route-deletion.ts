import { useQueryClient } from '@tanstack/react-query';
import { ProblemError, request } from '../../../lib/http';
import { getPlanningSpace } from '../../setup/api/setup';
import type { TaskDetail } from '../../task/types/task';
import type { GoalDetail, Reference } from '../types/goal';

export type DeletionTarget = { kind: 'phase' | 'milestone' | 'goal' | 'task'; id: string; name: string };

export type DeletionBlocker = {
  kind: 'DEPENDENCY_REFERENCES' | 'OUTCOME_EVIDENCE' | 'PHASE_SWITCH_HISTORY' | 'ACHIEVEMENT_HISTORY'
    | 'TASK_ATTRIBUTIONS' | 'EXIT_CONDITION_REFERENCES' | 'PENDING_CHANGES' | 'EXECUTION_INVESTMENT'
    | 'EXECUTION_RECORDS' | 'PLAN_OR_DRAFT_REFERENCES' | 'SUBTASKS' | 'EVIDENCE_REFERENCES' | 'REVIEW_SEQUENCE'
    | 'ATTRIBUTION_CORRECTIONS' | 'COMPLETION_HISTORY' | 'EXTERNAL_TASK_DEPENDENCIES' | 'ACTIVE_DRAFT_REFERENCES';
  count: number;
  seconds?: number | null;
  dates: string[];
  refs: Reference[];
  taskDependencies?: { task: Reference; dependentTask: Reference }[];
  draftTaskReferences?: { task: Reference; draftId: string; businessDate: string; planItemId?: string }[];
};

export type ResidualTextMatch = { entityType: string; entityId: string; field: string; snippet: string };

export type DeletionPreview = {
  previewBasis: string;
  deletable: boolean;
  blockers: DeletionBlocker[];
  conditionCount?: number;
  phases?: Reference[];
  milestones?: Reference[];
  exclusiveTasksToDelete?: Reference[];
  tasksKeepingOtherGoals?: Reference[];
  sharedTaskAttributions?: { task: Reference; remainingGoals: Reference[] }[];
  rulesToDisable?: Reference[];
  rulesWithReducedScope?: Reference[];
  attributionGoals?: Reference[];
  removedPrecedences?: { predecessor: Reference; successor: Reference }[];
  residue: { matches: ResidualTextMatch[] };
};

function path(target: DeletionTarget) {
  return '/api/' + target.kind + 's/' + encodeURIComponent(target.id);
}

export function useRouteDeletion(goalId?: string) {
  const cache = useQueryClient();

  async function preview(target: DeletionTarget, signal: AbortSignal) {
    const [row, space] = await Promise.all([readTarget(target, signal), readSpace(signal)]);

    if (!row) throw new Error('该对象已从目标路线移除');
    const result = (await request<DeletionPreview>(path(target) + '/deletion-preview', { method: 'POST', readOnly: true, signal })).data.data;
    return { result, version: row.version, name: row.name, space };
  }

  async function readSpace(signal?: AbortSignal) {
    const { data: { data } } = await getPlanningSpace(signal);
    if (data.status !== 'AVAILABLE') throw new Error('规划空间不可用。');
    return data.database.path;
  }

  async function requireSameSpace(space: string) {
    if (await readSpace() !== space) throw new Error('规划空间已更换。请关闭后重新预览。');
  }

  async function readTarget(target: DeletionTarget, signal?: AbortSignal) {
    if (target.kind === 'task') return (await request<TaskDetail>(path(target), { signal })).data.data.task;
    const detail = (await request<GoalDetail>('/api/goals/' + encodeURIComponent(goalId ?? target.id), { signal })).data.data;
    if (target.kind === 'goal') return detail.goal;
    return target.kind === 'phase'
      ? detail.phases.find(phase => phase.phaseId === target.id)
      : detail.milestones.find(milestone => milestone.milestoneId === target.id);
  }

  async function targetExists(target: DeletionTarget, space: string) {
    await requireSameSpace(space);
    try {
      return Boolean(await readTarget(target));
    } catch (error) {
      if (error instanceof ProblemError && (error.status === 404 || error.status === 410)) return false;
      throw error;
    }
  }

  async function remove(target: DeletionTarget, version: number, basis: string, space: string, headers: HeadersInit) {
    await requireSameSpace(space);
    const parameters = new URLSearchParams({ baseVersion: String(version), previewBasis: basis });
    await request<null>(path(target) + '?' + parameters, { method: 'DELETE', headers });
  }

  function reload() {
    void cache.invalidateQueries({ queryKey: ['goals'] });
    void cache.invalidateQueries({ queryKey: ['decisions'] });
    void cache.invalidateQueries({ queryKey: ['app-shell'] });
  }

  return { preview, remove, reload, targetExists };
}
