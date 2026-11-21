import { useQueryClient } from '@tanstack/react-query';
import { ProblemError, request } from '../../../lib/http';

export interface EvidenceInput {
  baseVersion: number;
  content: string;
  linkUrl?: string;
  localPath?: string;
  taskId?: string;
}

export function useOutcomeEvidence() {
  const query = useQueryClient();
  async function write(path: string, method: 'PUT' | 'POST', json: EvidenceInput | { baseVersion: number }, headers: HeadersInit) {
    try {
      await request('/api/' + path, { method, json, headers });
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.status === 409) await refresh();
      throw failure;
    }
  }
  function refresh() {
    return Promise.all([
      query.invalidateQueries({ queryKey: ['goals'] }),
      query.invalidateQueries({ queryKey: ['tasks'] }),
      query.invalidateQueries({ queryKey: ['pending-changes'] }),
    ]);
  }
  return {
    record: (id: string, data: EvidenceInput, headers: HeadersInit) =>
      write('outcome-conditions/' + id + '/evidence', 'PUT', data, headers),
    withdraw: (id: string, baseVersion: number, headers: HeadersInit) =>
      write('outcome-conditions/' + id + '/evidence/withdraw', 'POST', { baseVersion }, headers),
    achievement: (id: string, baseVersion: number, action: 'achieve' | 'undo-achievement', headers: HeadersInit) =>
      write('milestones/' + id + '/' + action, 'POST', { baseVersion }, headers),
    refresh,
  };
}
