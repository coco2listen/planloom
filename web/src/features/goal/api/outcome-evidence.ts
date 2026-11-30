import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ProblemError, request } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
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
      query.invalidateQueries({ queryKey: ['entity-history', 'GOAL'] }),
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
    readLatest: () => query.refetchQueries({ queryKey: ['goals', 'detail'], type: 'active' }, { throwOnError: true }),
  };
}

export function useOutcomeEvidenceWrite() {
  const api = useOutcomeEvidence();
  const disconnected = useServiceUnavailable();
  const key = useIdempotencyKey();
  const recovery = useWriteReadBack(api.readLatest);
  const writing = useRef(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const versionConflict = failure instanceof ProblemError && failure.problem.code === 'VERSION_CONFLICT';
  const frozen = isUncertainWrite(failure);

  function resetError() {
    setFailure(undefined);
    recovery.clear();
    key.clear();
  }

  async function run(payload: object, action: (headers: HeadersInit) => Promise<void>) {
    if (disconnected || writing.current || recovery.required || versionConflict) return false;
    writing.current = true;
    setPending(true);
    try {
      await action(key.headers(payload).headers);
      resetError();
      await api.refresh();
      return true;
    } catch (cause) {
      setFailure(cause);
      recovery.requireFor(cause);
      return false;
    } finally {
      writing.current = false;
      setPending(false);
    }
  }

  return { api, disconnected, pending, failure, versionConflict, frozen, recovery, readRequired: recovery.required,
    retry: frozen && !recovery.required, resetError, run };
}
