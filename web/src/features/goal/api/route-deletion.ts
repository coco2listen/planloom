import { useQueryClient } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { GoalDetail, Reference } from '../types/goal';

export type DeletionTarget = { kind: 'phase' | 'milestone'; id: string; name: string };

export type DeletionBlocker = {
  kind: 'DEPENDENCY_REFERENCES' | 'OUTCOME_EVIDENCE' | 'PHASE_SWITCH_HISTORY' | 'ACHIEVEMENT_HISTORY'
    | 'TASK_ATTRIBUTIONS' | 'EXIT_CONDITION_REFERENCES' | 'PENDING_CHANGES';
  count: number;
  dates: string[];
  refs: Reference[];
};

export type ResidualTextMatch = { entityType: string; entityId: string; field: string; snippet: string };

export type DeletionPreview = {
  previewBasis: string;
  deletable: boolean;
  blockers: DeletionBlocker[];
  conditionCount: number;
  removedPrecedences?: { predecessor: Reference; successor: Reference }[];
  residue: { matches: ResidualTextMatch[] };
};

function path(target: DeletionTarget) {
  return '/api/' + (target.kind === 'phase' ? 'phases/' : 'milestones/') + encodeURIComponent(target.id);
}

export function useRouteDeletion(goalId: string) {
  const cache = useQueryClient();

  async function preview(target: DeletionTarget, signal: AbortSignal) {
    const detail = (await request<GoalDetail>('/api/goals/' + encodeURIComponent(goalId), { signal })).data.data;
    const row = target.kind === 'phase'
      ? detail.phases.find(phase => phase.phaseId === target.id)
      : detail.milestones.find(milestone => milestone.milestoneId === target.id);
    if (!row) throw new Error('该对象已从目标路线移除');
    const result = (await request<DeletionPreview>(path(target) + '/deletion-preview', { method: 'POST', signal })).data.data;
    return { result, version: row.version, name: row.name };
  }

  async function remove(target: DeletionTarget, version: number, basis: string, headers: HeadersInit) {
    const parameters = new URLSearchParams({ baseVersion: String(version), previewBasis: basis });
    await request<null>(path(target) + '?' + parameters, { method: 'DELETE', headers });
  }

  function reload() {
    void cache.invalidateQueries({ queryKey: ['goals'] });
    void cache.invalidateQueries({ queryKey: ['decisions'] });
    void cache.invalidateQueries({ queryKey: ['app-shell'] });
  }

  return { preview, remove, reload };
}
