import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { ProblemError, request, servicePidHeader, TransportError } from '../../../lib/http';
import { relocationIdHeader } from '../../setup/api/setup';
import type { ApiResponse } from '../../../types/api';
import type {
  BusinessDaySettingsOutcomeVO, BusinessDaySettingsVO,
  RuntimeStatusVO, TimeZoneListVO, UpdateBusinessDaySettingsDTO, UpdateLaunchModeDTO,
} from '../types/settings';
import { updateBusinessDaySettingsSchema } from './validation';

export const businessDaySettingsQueryKey = ['/api/settings/business-day'] as const;
const timeZonesQueryKey = ['/api/time-zones'] as const;
export const runtimeQueryKey = ['/api/settings/runtime'] as const;
const updateLaunchModeSchema = z.strictObject({
  mode: z.enum(['MANUAL', 'LOGIN']),
  expectedMode: z.enum(['MANUAL', 'LOGIN', 'UNRECOGNIZED']),
});

export function useGetRuntimeStatus(enabled: boolean) {
  return useQuery({
    queryKey: runtimeQueryKey,
    queryFn: ({ signal }) => request<RuntimeStatusVO>(runtimeQueryKey[0], { signal }),
    enabled,
  });
}

export async function updateLaunchMode(payload: UpdateLaunchModeDTO) {
  const json = updateLaunchModeSchema.parse(payload);
  return request<RuntimeStatusVO>(runtimeQueryKey[0] + '/launch-mode', { method: 'PUT', json })
    .catch((error: unknown) => {
      // 服务端已返回启动配置的操作结果。保留其原因及读回的实际启动方式。
      if (error instanceof TransportError && error.cause instanceof ProblemError
        && error.cause.problem.code === 'LAUNCH_MODE_UPDATE_FAILED' && error.cause.problem.launchModeFailure) {
        throw error.cause;
      }
      throw error;
    });
}

export function restartLocalService(signal: AbortSignal, pid: number, relocationId: string) {
  return request<null>(runtimeQueryKey[0] + '/restart', {
    method: 'POST', signal, headers: { [servicePidHeader]: String(pid), [relocationIdHeader]: relocationId },
  }).catch((error: unknown) => {
    // 这个错误只在服务准备重启失败时发出，此时尚未启用接续进程。
    if (error instanceof TransportError && error.cause instanceof ProblemError
      && error.cause.problem.code === 'SERVICE_RESTART_FAILED') {
      throw error.cause;
    }
    throw error;
  });
}

export function getBusinessDaySettings(signal?: AbortSignal) {
  return request<BusinessDaySettingsVO>(businessDaySettingsQueryKey[0], { signal });
}

export function listTimeZones(signal?: AbortSignal) {
  return request<TimeZoneListVO>(timeZonesQueryKey[0], { signal });
}

export function updateBusinessDaySettings(payload: UpdateBusinessDaySettingsDTO, headers: HeadersInit) {
  const json = updateBusinessDaySettingsSchema.parse(payload);
  return request<BusinessDaySettingsOutcomeVO>(businessDaySettingsQueryKey[0], { method: 'PUT', json, headers });
}

export function readBusinessDaySettingsResult(payload: UpdateBusinessDaySettingsDTO, headers: HeadersInit) {
  const json = updateBusinessDaySettingsSchema.parse(payload);
  return request<BusinessDaySettingsOutcomeVO | null>(businessDaySettingsQueryKey[0] + '/result', {
    method: 'POST', readOnly: true, json, headers,
  });
}

export function useGetBusinessDaySettings<TData = ApiResponse<BusinessDaySettingsVO>>(
  options?: Pick<UseQueryOptions<ApiResponse<BusinessDaySettingsVO>, Error, TData>, 'select' | 'staleTime' | 'refetchInterval' | 'refetchOnMount' | 'enabled'>,
) {
  return useQuery({
    queryKey: businessDaySettingsQueryKey,
    queryFn: ({ signal }) => getBusinessDaySettings(signal),
    ...options,
  });
}

export function useListTimeZones() {
  return useQuery({
    queryKey: timeZonesQueryKey,
    queryFn: ({ signal }) => listTimeZones(signal),
  });
}
