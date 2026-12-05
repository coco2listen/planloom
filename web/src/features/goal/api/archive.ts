import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ProblemError, request } from '../../../lib/http';
import { useServiceUnavailable } from '../../../app/service-health';
import type { GoalDetail, GoalHeader } from '../types/goal';
import type { ArchiveAction } from '../types/lifecycle';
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

type Entries = Record<string, ArchiveEntry>;
const noEntries: Entries = {};

export function archivePending(entry: ArchiveEntry | undefined) {
  return entry && entry.stage !== 'undo' && entry.stage !== 'notice' ? entry.write.goal : undefined;
}

export function useGoalArchive() {
  const query = useQueryClient();
  const disconnected = useServiceUnavailable();
  const key = ['goal-archive'] as const;
  const { data: entries = noEntries } = useQuery<Entries>({ queryKey: key, enabled: false, gcTime: Infinity });
  const ready = !disconnected;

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

  function goalPath(goalId: string) { return '/api/goals/' + encodeURIComponent(goalId); }

  async function submit(write: Write) {
    const path = goalPath(write.goal.goalId) + '/' + write.action.toLowerCase();
    return (await request<GoalHeader>(path, {
      method: 'POST', json: { baseVersion: write.goal.version },
    })).data.data;
  }

  async function refreshViews(goalId: string) {
    await Promise.all([
      query.invalidateQueries({ queryKey: ['goals', 'list'] }),
      query.invalidateQueries({ queryKey: goalDetailKey(goalId) }),
    ]);
  }

  async function settle(write: Write, result: GoalHeader) {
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

  async function run(write: Write) {
    const id = write.goal.goalId;
    replace(id, { stage: 'sending', write });
    try {
      return await settle(write, await submit(write));
    } catch (failure) {
      if (failure instanceof ProblemError && failure.status === 409) void refreshViews(id);
      notify(write, { kind: 'error', message: failure instanceof Error ? failure.message : '归档操作失败。' });
      return false;
    }
  }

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
    dismiss(entry: ArchiveEntry) {
      if (isCurrent(entry)) replace(entry.write.goal.goalId);
    },
  };
}

export type GoalArchive = ReturnType<typeof useGoalArchive>;
