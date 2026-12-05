import { request } from '../../../lib/http';
import type { Reference } from '../types/goal';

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

function path(target: DeletionTarget) {
  return '/api/' + target.kind + 's/' + encodeURIComponent(target.id);
}

export async function removeGoalResource(target: DeletionTarget) {
  await request<null>(path(target), { method: 'DELETE' });
}
