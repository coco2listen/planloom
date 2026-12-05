import { request } from '../../../lib/http';
import type { TaskDetail } from '../../task/types/task';
import type { GoalDetail, Reference } from '../types/goal';

export type DeletionTarget = { kind: 'phase' | 'milestone' | 'goal' | 'task'; id: string; name: string };

export type DeletionBlocker = {
  kind: 'DEPENDENCY_REFERENCES' | 'OUTCOME_EVIDENCE' | 'PHASE_SWITCH_HISTORY' | 'ACHIEVEMENT_HISTORY'
    | 'TASK_ATTRIBUTIONS' | 'EXIT_CONDITION_REFERENCES' | 'PENDING_CHANGES' | 'EXECUTION_INVESTMENT'
    | 'EXECUTION_RECORDS' | 'PLAN_REFERENCES' | 'SUBTASKS' | 'EVIDENCE_REFERENCES' | 'REVIEW_SEQUENCE'
    | 'ATTRIBUTION_CORRECTIONS' | 'ITEM_PROCESSING_RECORDS' | 'COMPLETION_HISTORY' | 'EXTERNAL_TASK_DEPENDENCIES';
  count: number;
  seconds?: number | null;
  dates: string[];
  refs: Reference[];
  taskDependencies?: { task: Reference; dependentTask: Reference }[];
};

export type ResidualTextMatch = { entityType: string; entityId: string; field: string; snippet: string };

export type DeletionPreview = {
  previewBasis: string;
  deletable: boolean;
  blockers: DeletionBlocker[];
  conditionCount?: number;
  noteCount?: number;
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

export function routeDeletion(goalId?: string) {
  async function preview(target: DeletionTarget, signal: AbortSignal) {
    const row = await readTarget(target, signal);

    if (!row) throw new Error('该对象已从目标路线移除');
    const result = (await request<DeletionPreview>(path(target) + '/deletion-preview', { method: 'POST', signal })).data.data;
    return { result, version: row.version, name: row.name };
  }

  async function readTarget(target: DeletionTarget, signal?: AbortSignal) {
    if (target.kind === 'task') return (await request<TaskDetail>(path(target), { signal })).data.data.task;
    const detail = (await request<GoalDetail>('/api/goals/' + encodeURIComponent(goalId ?? target.id), { signal })).data.data;
    if (target.kind === 'goal') return detail.goal;
    return target.kind === 'phase'
      ? detail.phases.find(phase => phase.phaseId === target.id)
      : detail.milestones.find(milestone => milestone.milestoneId === target.id);
  }

  async function remove(target: DeletionTarget, version: number, basis: string) {
    const parameters = new URLSearchParams({ baseVersion: String(version), previewBasis: basis });
    await request<null>(path(target) + '?' + parameters, { method: 'DELETE' });
  }

  return { preview, remove };
}
