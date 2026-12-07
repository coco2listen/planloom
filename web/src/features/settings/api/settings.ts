import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { ApiResponse } from '../../../types/api';
import type { BusinessDaySettingsVO, TimeZoneListVO, UpdateBusinessDaySettingsDTO } from '../types/settings';

export const businessDaySettingsQueryKey = ['/api/settings/business-day'] as const;
const timeZonesQueryKey = ['/api/time-zones'] as const;

export const getBusinessDaySettings = (signal?: AbortSignal) => request<BusinessDaySettingsVO>(businessDaySettingsQueryKey[0], { signal });
export const listTimeZones = (signal?: AbortSignal) => request<TimeZoneListVO>(timeZonesQueryKey[0], { signal });
export const updateBusinessDaySettings = (json: UpdateBusinessDaySettingsDTO) =>
  request<BusinessDaySettingsVO>(businessDaySettingsQueryKey[0], {
    method: 'PUT', json,
    validateData: v => typeof v?.configuration?.zoneId === 'string' && typeof v?.currentBusinessDay?.businessDate === 'string' && typeof v?.nextBusinessDay?.businessDate === 'string',
  });

export function useGetBusinessDaySettings<TData = ApiResponse<BusinessDaySettingsVO>>(
  options?: Pick<UseQueryOptions<ApiResponse<BusinessDaySettingsVO>, Error, TData>, 'select' | 'staleTime' | 'refetchInterval' | 'refetchOnMount' | 'enabled'>,
) {
  return useQuery({ queryKey: businessDaySettingsQueryKey, queryFn: ({ signal }) => getBusinessDaySettings(signal), ...options });
}

export const useListTimeZones = () => useQuery({ queryKey: timeZonesQueryKey, queryFn: ({ signal }) => listTimeZones(signal) });
