import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request, servicePidHeader } from '../../../lib/http';
import type { PlanningSpaceVO, RelocationVO, WelcomeProgressVO } from '../types/setup';

export const planningSpaceQueryKey = ['/api/settings/planning-space'] as const;
export const planningSpaceProcessQueryKey = (pid?: number) => [...planningSpaceQueryKey, pid] as const;
export const welcomeQueryKey = ['/api/welcome'] as const;
export const relocationIdHeader = 'X-Planloom-Relocation-Id';

const relocationSchema = z.strictObject({
  mode: z.enum(['MOVE', 'NEW']),
  directory: z.string().trim().min(1).max(4096),
  deleteOldDirectory: z.boolean(),
  confirmation: z.string().max(4096).optional(),
});

export function getPlanningSpace(signal?: AbortSignal, pid?: number) {
  return request<PlanningSpaceVO>(planningSpaceQueryKey[0], {
    signal, headers: pid === undefined ? undefined : { [servicePidHeader]: String(pid) },
  });
}

export function useGetPlanningSpace(process?: { pid?: number; enabled: boolean }) {
  return useQuery({
    queryKey: process ? planningSpaceProcessQueryKey(process.pid) : planningSpaceQueryKey,
    queryFn: ({ signal }) => getPlanningSpace(signal, process?.pid),
    enabled: process?.enabled,
  });
}

export function scheduleRelocation(input: RelocationVO & { confirmation?: string }, pid: number) {
  return request<PlanningSpaceVO>(planningSpaceQueryKey[0] + '/relocation', {
    method: 'POST', json: relocationSchema.parse(input), headers: { [servicePidHeader]: String(pid) },
  });
}

export function cancelRelocation(pid: number, id: string) {
  return request<PlanningSpaceVO>(planningSpaceQueryKey[0] + '/relocation', {
    method: 'DELETE', headers: { [servicePidHeader]: String(pid), [relocationIdHeader]: id },
  });
}

export function useWelcomeProgress(enabled: boolean, pid?: number) {
  return useQuery({
    queryKey: [...welcomeQueryKey, pid],
    queryFn: ({ signal }) => request<WelcomeProgressVO>(welcomeQueryKey[0], { signal }).then(result => result.data.data),
    enabled,
    refetchInterval: 3000,
  });
}

const completeWelcomeSchema = z.strictObject({ aiSkipped: z.boolean() });

export function completeWelcome() {
  return request<WelcomeProgressVO>(welcomeQueryKey[0] + '/complete', {
    method: 'POST', json: completeWelcomeSchema.parse({ aiSkipped: false }),
  });
}
