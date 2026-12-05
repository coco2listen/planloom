import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import type { ApiResponse } from '../../../types/api';
import type {
  BusinessDaySettingsVO,
  TimeZoneListVO, UpdateBusinessDaySettingsDTO,
} from '../types/settings';
import { updateBusinessDaySettingsSchema } from './validation';

export const businessDaySettingsQueryKey = ['/api/settings/business-day'] as const;
const timeZonesQueryKey = ['/api/time-zones'] as const;
export function getBusinessDaySettings(signal?: AbortSignal) {
  return request<BusinessDaySettingsVO>(businessDaySettingsQueryKey[0], { signal });
}

export function listTimeZones(signal?: AbortSignal) {
  return request<TimeZoneListVO>(timeZonesQueryKey[0], { signal });
}

const businessDaySettingsResponse = z.object({
  configuration: updateBusinessDaySettingsSchema.loose(),
  currentBusinessDay: z.object({ businessDate: z.iso.date() }),
  nextBusinessDay: z.object({ businessDate: z.iso.date() }),
});

export function updateBusinessDaySettings(payload: UpdateBusinessDaySettingsDTO) {
  const json = updateBusinessDaySettingsSchema.parse(payload);
  return request<BusinessDaySettingsVO>(businessDaySettingsQueryKey[0], {
    method: 'PUT', json, validateData: value => businessDaySettingsResponse.safeParse(value).success,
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
