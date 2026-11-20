import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { ApiResponse } from '../../../types/api';
import type {
  BusinessDayChangePreviewVO, BusinessDaySettingsVO, PreviewBusinessDayChangeDTO,
  TimeZoneListVO, UpdateBusinessDaySettingsDTO,
} from '../types/settings';

export const businessDaySettingsQueryKey = ['/api/settings/business-day'] as const;
const timeZonesQueryKey = ['/api/time-zones'] as const;

export function getBusinessDaySettings(signal?: AbortSignal) {
  return request<BusinessDaySettingsVO>(businessDaySettingsQueryKey[0], { signal });
}

export function listTimeZones(signal?: AbortSignal) {
  return request<TimeZoneListVO>(timeZonesQueryKey[0], { signal });
}

export function previewBusinessDayChange(payload: PreviewBusinessDayChangeDTO) {
  return request<BusinessDayChangePreviewVO>('/api/settings/business-day/preview', { method: 'POST', json: payload });
}

export function updateBusinessDaySettings(payload: UpdateBusinessDaySettingsDTO, headers: HeadersInit) {
  return request<BusinessDaySettingsVO>(businessDaySettingsQueryKey[0], { method: 'PUT', json: payload, headers });
}

export function useGetBusinessDaySettings<TData = ApiResponse<BusinessDaySettingsVO>>(
  options?: Pick<UseQueryOptions<ApiResponse<BusinessDaySettingsVO>, Error, TData>, 'select' | 'staleTime' | 'refetchInterval'>,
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
