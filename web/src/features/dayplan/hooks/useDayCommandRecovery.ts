import { useLocation } from '@tanstack/react-router';
import { useSyncExternalStore } from 'react';
import { request, TransportError } from '../../../lib/http';
import { planningSpaceQueryKey } from '../../setup/api/setup';
import type { PlanningSpaceVO } from '../../setup/types/setup';
import type { DayFields, DayForm } from '../components/DayDialog';

export type DayRequest = { data: DayFields; key: string; workspace?: string };
export type DayCommandRecovery = { action: DayForm; request: DayRequest; busy: boolean };

// 路由退出不会取消已经发出的写入。同一标签页内保留原请求，直到结果明确。
const pending = new Map<string, DayCommandRecovery>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useDayCommandRecovery() {
  const scope = useLocation({ select: location => location.pathname });
  const recovery = useSyncExternalStore(subscribe, () => pending.get(scope));
  return { scope, recovery };
}

async function workspacePath() {
  return (await request<PlanningSpaceVO>(planningSpaceQueryKey[0])).data.data.database.path;
}

export async function prepareDayRequest(action: DayForm, data: DayFields, key: string): Promise<DayRequest> {
  return { data, key, workspace: action.readResult ? await workspacePath() : undefined };
}

export async function checkDayRequestWorkspace(request: DayRequest) {
  if (request.workspace && request.workspace !== await workspacePath()) {
    throw new Error('规划空间已切换。请回到原规划空间继续核实。');
  }
}

export function trackDayRequest(scope: string, action: DayForm, request: DayRequest, busy: boolean) {
  if (!request.workspace) return;
  const current = pending.get(scope);
  if (current && current.request.key !== request.key) throw new Error('请先核实上次操作。');
  pending.set(scope, { action, request, busy });
  listeners.forEach(listener => listener());
}

export function clearDayRequest(scope: string, request: DayRequest) {
  if (pending.get(scope)?.request.key !== request.key) return;
  pending.delete(scope);
  listeners.forEach(listener => listener());
}

export function restoreDayCommand(entry: DayCommandRecovery): DayForm {
  return { ...entry.action, initialRequest: entry.request, initialError: new TransportError(true), resumeRead: true };
}
