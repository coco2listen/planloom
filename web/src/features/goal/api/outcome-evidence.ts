import { useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ProblemError, request } from '../../../lib/http';
import { checkEditorPlanningSpace, useEditorPlanningSpace } from '../../../lib/editorDraft';
import { readEntityHistory } from '../../audit/api/history';
import { milestoneStatuses, type GoalDetail } from '../types/goal';
import { goalDetailKey } from './goals';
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
      query.invalidateQueries({ queryKey: ['pending-changes'] }),
      query.invalidateQueries({ queryKey: ['entity-history', 'GOAL'] }),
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

type EvidenceTarget = { conditionId: string } | { milestoneId: string };

export function useOutcomeEvidenceWrite(target: EvidenceTarget) {
  const api = useOutcomeEvidence();
  const query = useQueryClient();
  const { goalId } = useParams({ strict: false });
  const space = useEditorPlanningSpace();
  const disconnected = useServiceUnavailable();
  const original = useRef<{ space: string; goalId: string; target: EvidenceTarget; expected?: EvidenceInput }>(undefined);
  const [observed, setObserved] = useState<string>();
  const recovery = useWriteReadBack(async () => {
    if (!original.current) return;
    const { space, goalId, target, expected } = original.current;
    await checkEditorPlanningSpace(space);
    const [{ data: { data: current } }] = await Promise.all([
      request<GoalDetail>('/api/goals/' + encodeURIComponent(goalId)), readEntityHistory('GOAL', goalId),
    ]);
    await checkEditorPlanningSpace(space);
    query.setQueryData<GoalDetail>(goalDetailKey(goalId), latest => latest && latest.goal.version > current.goal.version ? latest : current);
    if ('conditionId' in target) {
      const condition = [...current.phases.flatMap(phase => phase.exitConditions),
        ...current.milestones.flatMap(milestone => milestone.conditions)].find(row => row.conditionId === target.conditionId);
      const proof = condition?.evidence;
      const same = expected && proof && proof.content === expected.content && proof.linkUrl === (expected.linkUrl ?? null)
        && proof.localPath === (expected.localPath ?? null) && (proof.task?.id ?? null) === (expected.taskId ?? null);
      const status = !condition ? '当前查询不到该成果条件。' : !proof ? '该条件目前没有成果证明。'
        : (same ? '当前证明与所填内容、链接、路径和任务相同。' : '该条件目前有成果证明。');
      setObserved(status + '原请求结果仍待核实。');
    } else {
      const milestone = current.milestones.find(row => row.milestoneId === target.milestoneId);
      setObserved((milestone ? '里程碑当前为' + milestoneStatuses[milestone.status] + '，版本 ' + milestone.version + '。'
        : '当前查询不到该里程碑。') + '原请求结果仍待核实。');
    }
  }, { autoRead: true });
  const writing = useRef(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const versionConflict = failure instanceof ProblemError && failure.problem.code === 'VERSION_CONFLICT';
  const frozen = isUncertainWrite(failure);

  function resetError() {
    setFailure(undefined);
    recovery.clear();
    setObserved(undefined);
    original.current = undefined;
  }

  async function run(action: () => Promise<void>, expected?: EvidenceInput) {
    if (disconnected || !space || !goalId || frozen || writing.current || recovery.required || versionConflict) return false;
    writing.current = true;
    setPending(true);
    try {
      original.current = { space, goalId, target, expected };
      await action();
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
    observed, resetError, run };
}
