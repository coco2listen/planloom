import { useLocation } from '@tanstack/react-router';
import { useSyncExternalStore } from 'react';
import { TransportError } from '../../../lib/http';
import { useGetHealth } from '../../../app/service-health';
import { getPlanningSpace, useGetPlanningSpace } from '../../setup/api/setup';
import type { DayFields, DayForm } from '../components/DayDialog';

export type DayRequest = { data: DayFields; attempt: symbol; workspace: string };
export type DayCommandRecovery = { action: DayForm; request: DayRequest; busy: boolean };

// 路由退出不会取消已经发出的写入。同一标签页内保留草稿与只读核实所需的信息。
const pending = new Map<string, ReadonlyMap<string, DayCommandRecovery>>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useDayWorkspace(enabled = false) {
  const health = useGetHealth(undefined, false);
  const status = health.data?.data.data;
  const identity = useGetPlanningSpace({ pid: status?.pid, enabled: enabled && status?.status === 'UP' && !health.isError });
  const space = identity.data?.data.data;
  return !identity.isError && space?.status === 'AVAILABLE' ? space.database.path : undefined;
}

export function useDayCommandRecovery(includeWorkspace = false) {
  const scope = useLocation({ select: location => location.pathname });
  const entries = useSyncExternalStore(subscribe, () => pending.get(scope));
  const workspace = useDayWorkspace(includeWorkspace || !!entries);
  return { scope, workspace, recovery: workspace ? entries?.get(workspace) : undefined, checkingWorkspace: !!entries && !workspace };
}

async function workspacePath() {
  const { data: { data: space } } = await getPlanningSpace();
  if (space.status !== 'AVAILABLE') throw new Error('当前规划空间不可用，请检查连接后再核实。');
  return space.database.path;
}

export async function prepareDayRequest(action: DayForm, data: DayFields): Promise<DayRequest> {
  const workspace = await workspacePath();
  if (action.editorWorkspace && action.editorWorkspace !== workspace) {
    throw new Error('规划空间已切换。请回到原规划空间继续编辑。');
  }
  const attempt = Symbol();
  await action.prepare?.(data, attempt);
  const request = { data, attempt, workspace };
  await checkDayRequestWorkspace(request);
  return request;
}

export async function checkDayRequestWorkspace(request: DayRequest) {
  if (request.workspace !== await workspacePath()) {
    throw new Error('规划空间已切换。请回到原规划空间继续核实。');
  }
}

export function trackDayRequest(scope: string, action: DayForm, request: DayRequest, busy: boolean) {
  const entries = new Map(pending.get(scope));
  const current = entries.get(request.workspace);
  if (current && current.request.attempt !== request.attempt) throw new Error('请先核实上次操作。');
  entries.set(request.workspace, { action, request, busy });
  pending.set(scope, entries);
  listeners.forEach(listener => listener());
}

export function clearDayRequest(scope: string, request: DayRequest) {
  const entries = new Map(pending.get(scope));
  if (entries.get(request.workspace)?.request.attempt !== request.attempt) return;
  entries.delete(request.workspace);
  if (entries.size) pending.set(scope, entries);
  else pending.delete(scope);
  listeners.forEach(listener => listener());
}

export function restoreDayCommand(entry: DayCommandRecovery): DayForm {
  return { ...entry.action, initialRequest: entry.request, initialError: new TransportError(true), resumeRead: true };
}
