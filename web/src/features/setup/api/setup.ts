import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import { welcomeSteps, type PlanningSpaceVO, type RelocationVO, type WelcomeProgressVO, type WelcomeStep } from '../types/setup';

export const planningSpaceQueryKey = ['/api/settings/planning-space'] as const;
export const welcomeQueryKey = ['/api/welcome'] as const;

const relocationSchema = z.strictObject({
  mode: z.enum(['MOVE', 'NEW']),
  directory: z.string().trim().min(1).max(4096),
  deleteOldDirectory: z.boolean(),
  confirmation: z.string().max(4096).optional(),
});

export function useGetPlanningSpace() {
  return useQuery({
    queryKey: planningSpaceQueryKey,
    queryFn: ({ signal }) => request<PlanningSpaceVO>(planningSpaceQueryKey[0], { signal }),
  });
}

export function scheduleRelocation(input: RelocationVO & { confirmation?: string }) {
  return request<PlanningSpaceVO>(planningSpaceQueryKey[0] + '/relocation', {
    method: 'POST', json: relocationSchema.parse(input),
  });
}

export function cancelRelocation() {
  return request<PlanningSpaceVO>(planningSpaceQueryKey[0] + '/relocation', { method: 'DELETE' });
}

export function useWelcomeProgress(enabled: boolean, pid?: number) {
  return useQuery({
    queryKey: [...welcomeQueryKey, pid],
    queryFn: ({ signal }) => request<WelcomeProgressVO>(welcomeQueryKey[0], { signal }).then(result => result.data.data),
    enabled,
    refetchInterval: 3000,
  });
}

const welcomeStepSchema = z.strictObject({ step: z.enum(welcomeSteps), aiSkipped: z.boolean().optional() })
  .refine(value => (value.step === 'AI') === (value.aiSkipped !== undefined));

export function completeWelcomeStep(step: WelcomeStep, aiSkipped?: boolean) {
  return request<WelcomeProgressVO>(welcomeQueryKey[0] + '/step', { method: 'PUT', json: welcomeStepSchema.parse({ step, aiSkipped }) })
    .then(result => result.data.data);
}

export function replayWelcome() {
  return request<WelcomeProgressVO>(welcomeQueryKey[0] + '/replay', { method: 'POST' });
}
