import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useContext } from 'react';
import { healthQueryKey, ProblemError, request, servicePidHeader, TransportError } from '../../../lib/http';
import { useOnServiceRecovery, useServiceUnavailable } from '../../../app/service-health';
import { WorkspaceAdmissionContext } from '../../../app/workspace-admission';
import type { HealthVO } from '../../settings/types/health';
import { getPlanningSpace, planningSpaceProcessQueryKey, planningSpaceQueryKey } from '../../setup/api/setup';
import type { PlanningSpaceVO } from '../../setup/types/setup';
import type { ApiResponse } from '../../../types/api';
import type { GoalDetail, GoalHeader } from '../types/goal';
import type { ArchiveAction } from '../types/lifecycle';
import { readEntityHistory } from '../../audit/api/history';
import { goalDetailKey } from './goals';

export const archiveVerb = { ARCHIVE: '归档', UNARCHIVE: '取消归档' };
const undoVerb = { ARCHIVE: '重新归档', UNARCHIVE: '撤销归档' };
const opposite = { ARCHIVE: 'UNARCHIVE', UNARCHIVE: 'ARCHIVE' } as const;

type Write = { action: ArchiveAction; goal: GoalHeader; undo: boolean };
type Notice = { kind: 'success' | 'info' | 'error'; message: string; detail?: string };
export type ArchiveEntry =
  | { stage: 'undo'; write: Write; notice: Notice }
  | { stage: 'notice'; write: Write; notice: Notice }
  | { stage: 'sending'; write: Write }
  | { stage: 'verify' | 'verifying'; write: Write; error: Error; readError?: Error }
  | { stage: 'conflict' | 'refreshing'; write: Write; error: ProblemError; readError?: Error };

type Entries = Record<string, ArchiveEntry>;
const noEntries: Entries = {};

export function archivePending(entry: ArchiveEntry | undefined) {
  return entry && entry.stage !== 'undo' && entry.stage !== 'notice' ? entry.write.goal : undefined;
}

export function useGoalArchive() {
  const query = useQueryClient();
  const { workspace } = useContext(WorkspaceAdmissionContext);
  const space = workspace?.path;
  const serviceHeaders = workspace ? { [servicePidHeader]: String(workspace.pid) } : undefined;
  const disconnected = useServiceUnavailable();
  const key = ['goal-archive', space] as const;
  const { data: entries = noEntries } = useQuery<Entries>({ queryKey: key, enabled: false, gcTime: Infinity, meta: { retainOnWorkspaceChange: true } });
  const ready = Boolean(workspace && !disconnected);

  function replace(goalId: string, entry?: ArchiveEntry) {
    query.setQueryData<Entries>(key, current => {
      const next = { ...current };
      if (entry) next[goalId] = entry;
      else delete next[goalId];
      return next;
    });
  }

  function isCurrent(entry: ArchiveEntry) {
    return query.getQueryData<Entries>(key)?.[entry.write.goal.goalId] === entry;
  }

  function notify(write: Write, notice: Notice, inverse?: Write) {
    const id = write.goal.goalId;
    if (inverse) {
      replace(id, { stage: 'undo', write: inverse, notice });
      return;
    }
    replace(id, { stage: 'notice', write, notice });
    if (notice.kind === 'success') {
      window.setTimeout(() => {
        const latest = query.getQueryData<Entries>(key)?.[id];
        if (latest?.stage === 'notice' && latest.write === write) replace(id);
      }, 4_000);
    }
  }

  async function confirmSpace() {
    const current = (await getPlanningSpace(undefined, workspace?.pid)).data.data;
    if (current.database.path !== space || current.status !== 'AVAILABLE') {
      void query.invalidateQueries({ queryKey: planningSpaceQueryKey });
      throw new Error('规划空间已更换或不可用。');
    }
  }

  function ensureCurrentSpace() {
    const pid = query.getQueryData<ApiResponse<HealthVO>>(healthQueryKey)?.data.data.pid;
    const current = (query.getQueryData<ApiResponse<PlanningSpaceVO>>(planningSpaceProcessQueryKey(pid))
      // 新进程尚未核实期间，收到的原进程响应仍归属原规划空间。
      ?? query.getQueryData<ApiResponse<PlanningSpaceVO>>(planningSpaceProcessQueryKey(workspace?.pid)))?.data.data;
    if (!current || current.database.path !== space || current.status !== 'AVAILABLE') throw new Error('规划空间已更换或不可用。');
  }

  function goalPath(goalId: string) { return '/api/goals/' + encodeURIComponent(goalId); }

  async function submit(write: Write) {
    const path = goalPath(write.goal.goalId) + '/' + write.action.toLowerCase();
    return (await request<GoalHeader>(path, {
      method: 'POST', json: { baseVersion: write.goal.version }, headers: serviceHeaders,
    })).data.data;
  }

  async function readGoal(id: string) {
    const detail = (await request<GoalDetail>(goalPath(id), { headers: serviceHeaders })).data.data;
    ensureCurrentSpace();
    return detail;
  }

  function cacheDetail(latest: GoalDetail) {
    query.setQueryData<GoalDetail>(goalDetailKey(latest.goal.goalId), previous =>
      previous && previous.goal.version > latest.goal.version ? previous : latest);
  }

  async function refreshViews(goalId: string) {
    void query.invalidateQueries({ queryKey: ['entity-history', 'GOAL', goalId] });
    await Promise.all([
      query.invalidateQueries({ queryKey: ['goals', 'list'] }),
      query.invalidateQueries({ queryKey: goalDetailKey(goalId) }),
    ]);
  }

  async function reconcile(entry: Extract<ArchiveEntry, { stage: 'conflict' | 'refreshing' }>) {
    const { write, error } = entry;
    const id = write.goal.goalId;
    replace(id, { stage: 'refreshing', write, error });
    try {
      await confirmSpace();
      cacheDetail(await readGoal(id));
      notify(write, { kind: 'error', message: write.undo ? '撤销已失效' : '归档状态已更新',
        detail: '「' + write.goal.name + '」' + (write.undo ? '已有更新，已保留较新版本。' : '已读取当前目标。') });
      await refreshViews(id);
    } catch (failure) {
      replace(id, { stage: 'conflict', write, error, readError: new Error('重新读取目标失败。', { cause: failure }) });
    }
  }

  async function settle(write: Write, result: GoalHeader) {
    ensureCurrentSpace();
    const { action, goal: source, undo } = write;
    const id = source.goalId;
    const detailKey = goalDetailKey(id);
    query.setQueryData<GoalDetail>(detailKey, previous =>
      previous && previous.goal.version <= result.version ? { ...previous, goal: result } : previous);
    const name = '「' + result.name + '」';
    // 只以有明确响应的版本作为撤销依据。
    const currentVersion = query.getQueryData<GoalDetail>(detailKey)?.goal.version ?? result.version;
    if (result.version !== source.version + 1 || currentVersion > result.version ||
        (result.archivedAt !== null) !== (action === 'ARCHIVE')) {
      notify(write, { kind: undo ? 'error' : 'info', message: undo ? '撤销已失效' : name + '已有后续变更',
        detail: undo ? name + '已有更新，已保留较新版本。' : '已读取当前目标。' });
    } else {
      notify(write, { kind: 'success', message: '已' + (undo ? undoVerb[action] : archiveVerb[action]) + name },
        undo ? undefined : { action: opposite[action], goal: result, undo: true });
    }
    await refreshViews(id);
    return true;
  }

  async function verify(write: Write, error: Error) {
    const id = write.goal.goalId;
    replace(id, { stage: 'verifying', write, error });
    try {
      await confirmSpace();
      const latest = await readGoal(id);
      cacheDetail(latest);
      const archived = latest.goal.archivedAt !== null;
      const reached = archived === (write.action === 'ARCHIVE');
      const status = archived ? '已归档' : '未归档';
      const later = latest.goal.version > write.goal.version ? '，版本 ' + latest.goal.version : '';
      const history = await readEntityHistory('GOAL', id);
      ensureCurrentSpace();
      const change = history.items.find(row => row.changes.some(field => field.subject.id === id && field.field === 'ARCHIVED'));
      const source = change ? '。最近可见的归档变更来自 ' + change.channel : '';
      notify(write, { kind: 'info', message: '归档结果待核实',
        detail: '「' + latest.goal.name + '」当前' + status + later + source + '。'
          + (reached ? '当前状态已符合目标。' : '若仍需调整，请按最新状态重新操作。') + '原请求结果仍待核实。' });
      await refreshViews(id);
      return true;
    } catch (failure) {
      if (failure instanceof ProblemError && [404, 410].includes(failure.status)) {
        notify(write, { kind: 'error', message: failure.status === 410 ? '目标已有删除记录' : '当前查不到目标',
          detail: '目标「' + write.goal.name + '」的原归档请求结果仍待核实。' });
        await refreshViews(id);
        return true;
      }
      replace(id, { stage: 'verify', write, error,
        readError: new Error('读回失败。请恢复连接后重新读取。', { cause: failure }) });
    }
    return false;
  }

  async function run(write: Write) {
    const id = write.goal.goalId;
    replace(id, { stage: 'sending', write });
    try {
      await confirmSpace();
      return await settle(write, await submit(write));
    } catch (failure) {
      if (failure instanceof TransportError && failure.uncertain) return verify(write, failure);
      if (failure instanceof TransportError ||
          (failure instanceof ProblemError && failure.problem.code === 'SERVICE_PROCESS_CHANGED')) {
        replace(id, { stage: 'verify', write, error: failure });
      } else if (failure instanceof ProblemError && failure.status === 409) {
        await reconcile({ stage: 'conflict', write, error: failure });
      } else {
        notify(write, { kind: 'error', message: failure instanceof Error ? failure.message : '归档操作失败。',
          detail: '目标「' + write.goal.name + '」' });
      }
      return false;
    }
  }

  useOnServiceRecovery(() => {
    if (!ready) return;
    for (const entry of Object.values(query.getQueryData<Entries>(key) ?? noEntries)) {
      if (entry.stage === 'verify') void verify(entry.write, entry.error);
    }
  });

  return {
    entries, ready,
    start(goal: GoalHeader, action: ArchiveAction) {
      if (!ready || archivePending(query.getQueryData<Entries>(key)?.[goal.goalId])) return;
      void run({ goal, action, undo: false });
    },
    execute(entry: ArchiveEntry) {
      return ready && entry.stage === 'undo' && isCurrent(entry)
        ? run(entry.write) : Promise.resolve(false);
    },
    verify(entry: Extract<ArchiveEntry, { stage: 'verify' | 'verifying' }>) {
      return ready && entry.stage === 'verify' && isCurrent(entry)
        ? verify(entry.write, entry.error) : Promise.resolve(false);
    },
    reconcile(entry: Extract<ArchiveEntry, { stage: 'conflict' | 'refreshing' }>) {
      if (ready && entry.stage === 'conflict' && isCurrent(entry)) return reconcile(entry);
    },
    dismiss(entry: ArchiveEntry) {
      if (isCurrent(entry)) replace(entry.write.goal.goalId);
    },
  };
}

export type GoalArchive = ReturnType<typeof useGoalArchive>;
