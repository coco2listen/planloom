import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ProblemError, request } from '../../../lib/http';
import { useServiceUnavailable } from '../../../app/service-health';

export interface EvidenceInput {
  baseVersion: number;
  content: string;
  linkUrl?: string;
  localPath?: string;
  taskId?: string;
}

function useOutcomeEvidence() {
  const query = useQueryClient();
  async function write(path: string, method: 'PUT' | 'POST', json: EvidenceInput | { baseVersion: number }) {
    try {
      await request('/api/' + path, { method, json });
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.status === 409) await refresh();
      throw failure;
    }
  }
  function refresh() {
    return Promise.all([
      query.invalidateQueries({ queryKey: ['goals'] }),
      query.invalidateQueries({ queryKey: ['tasks'] }),
    ]);
  }
  return {
    record: (id: string, data: EvidenceInput) =>
      write('outcome-conditions/' + id + '/evidence', 'PUT', data),
    withdraw: (id: string, baseVersion: number) =>
      write('outcome-conditions/' + id + '/evidence/withdraw', 'POST', { baseVersion }),
    achievement: (id: string, baseVersion: number, action: 'achieve' | 'undo-achievement') =>
      write('milestones/' + id + '/' + action, 'POST', { baseVersion }),
    refresh,
  };
}

export function useOutcomeEvidenceWrite() {
  const api = useOutcomeEvidence();
  const disconnected = useServiceUnavailable();
  const writing = useRef(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>();

  function resetError() {
    setFailure(undefined);
  }

  async function run(action: () => Promise<void>) {
    if (disconnected || writing.current) return false;
    writing.current = true;
    setPending(true);
    try {
      await action();
      resetError();
      await api.refresh();
      return true;
    } catch (cause) {
      setFailure(cause);
      return false;
    } finally {
      writing.current = false;
      setPending(false);
    }
  }

  return { api, disconnected, pending, failure, resetError, run };
}
