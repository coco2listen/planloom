import { useMutation, useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { PlanningSpaceVO, SetupLocationCheckVO, SetupLocationDTO, SetupStateVO, StartSetupDTO, UseExistingPlanningSpaceDTO } from '../types/setup';

export const setupStateQueryKey = ['/api/setup'] as const;
const planningSpaceQueryKey = ['/api/planning-space'] as const;
const checkLocationPath = '/api/setup/location-check';

export function getSetupState(signal?: AbortSignal) {
  return request<SetupStateVO>(setupStateQueryKey[0], { signal });
}

export function getPlanningSpace(signal?: AbortSignal) {
  return request<PlanningSpaceVO>(planningSpaceQueryKey[0], { signal });
}

export function checkSetupLocation(payload: SetupLocationDTO, signal?: AbortSignal) {
  return request<SetupLocationCheckVO>(checkLocationPath, { method: 'POST', json: payload, signal });
}

export function startSetup(payload: StartSetupDTO) {
  return request<SetupStateVO>(setupStateQueryKey[0], { method: 'POST', json: payload });
}

export function resumeSetup(payload: SetupLocationDTO) {
  return request<SetupStateVO>('/api/setup/resume', { method: 'POST', json: payload });
}

export function adoptPlanningSpace(payload: UseExistingPlanningSpaceDTO) {
  return request<SetupStateVO>('/api/setup/existing', { method: 'POST', json: payload });
}

export function useGetSetupState() {
  return useQuery({
    queryKey: setupStateQueryKey,
    queryFn: ({ signal }) => getSetupState(signal),
    refetchInterval: (query) => query.state.data?.data.data.status === 'IN_PROGRESS' ? 700 : false,
  });
}

export function useGetPlanningSpace() {
  return useQuery({
    queryKey: planningSpaceQueryKey,
    queryFn: ({ signal }) => getPlanningSpace(signal),
  });
}

export function useCheckSetupLocation(path: string, enabled: boolean) {
  return useQuery({
    queryKey: [checkLocationPath, path],
    queryFn: ({ signal }) => checkSetupLocation({ location: path }, signal),
    enabled,
  });
}

export function useStartSetup() {
  return useMutation({ mutationKey: ['startSetup'], mutationFn: startSetup });
}

export function useResumeSetup() {
  return useMutation({ mutationKey: ['resumeSetup'], mutationFn: resumeSetup });
}

export function useUseExistingPlanningSpace() {
  return useMutation({ mutationKey: ['useExistingPlanningSpace'], mutationFn: adoptPlanningSpace });
}
