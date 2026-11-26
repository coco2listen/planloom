import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { useSyncExternalStore } from 'react';
import { request, TransportError } from '../../../lib/http';
import { useGetHealth } from '../../settings/api/health';
import { planningSpaceQueryKey } from '../../setup/api/setup';
import type { PlanningSpaceVO } from '../../setup/types/setup';
import type { DayFields, DayForm } from '../components/DayDialog';

export type DayRequest = { data: DayFields; key: string; workspace?: string };
export type DayCommandRecovery = { action: DayForm; request: DayRequest; busy: boolean };

// 路由退出不会取消已经发出的写入。同一标签页内保留原请求，直到结果明确。
const pending = new Map<string, ReadonlyMap<string, DayCommandRecovery>>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useDayCommandRecovery() {
  const scope = useLocation({ select: location => location.pathname });
  const entries = useSyncExternalStore(subscribe, () => pending.get(scope));
  const pid = useGetHealth(undefined, false).data?.data.data.pid;
  const identity = useQuery({
    queryKey: [...planningSpaceQueryKey, pid],
    queryFn: ({ signal }) => workspacePath(signal),
    enabled: !!entries && pid !== undefined,
    staleTime: Infinity,
  });
  const recovery = identity.data ? entries?.get(identity.data) : undefined;
  return { scope, recovery, checkingWorkspace: !!entries && !identity.data };
}

async function workspacePath(signal?: AbortSignal) {
  const { data: { data: space } } = await request<PlanningSpaceVO>(planningSpaceQueryKey[0], { signal });
  if (space.status !== 'AVAILABLE') throw new Error('当前规划空间不可用，请检查连接后再核实。');
  return space.database.path;
}

export async function prepareDayRequest(action: DayForm, data: DayFields, key: string): Promise<DayRequest> {
  action.prepare?.(data, key);
  return { data, key, workspace: action.readResult ? await workspacePath() : undefined };
}

export async function checkDayRequestWorkspace(request: DayRequest) {
  if (request.workspace && request.workspace !== await workspacePath()) {
    throw new Error('规划空间已切换。请回到原规划空间继续核实。');
  }
}

export function trackDayRequest(scope: string, action: DayForm, request: DayRequest, busy: boolean) {
  if (!request.workspace) return;
  const entries = new Map(pending.get(scope));
  const current = entries.get(request.workspace);
  if (current && current.request.key !== request.key) throw new Error('请先核实上次操作。');
  entries.set(request.workspace, { action, request, busy });
  pending.set(scope, entries);
  listeners.forEach(listener => listener());
}

export function clearDayRequest(scope: string, request: DayRequest) {
  if (!request.workspace) return;
  const entries = new Map(pending.get(scope));
  if (entries.get(request.workspace)?.request.key !== request.key) return;
  entries.delete(request.workspace);
  if (entries.size) pending.set(scope, entries);
  else pending.delete(scope);
  listeners.forEach(listener => listener());
}

export function restoreDayCommand(entry: DayCommandRecovery): DayForm {
  return { ...entry.action, initialRequest: entry.request, initialError: new TransportError(true), resumeRead: true };
}
