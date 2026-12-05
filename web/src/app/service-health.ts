import { useQuery } from '@tanstack/react-query';
import { request, serviceUnavailable } from '../lib/http';
import type { HealthVO } from '../features/settings/types/health';

export const healthQueryKey = ['/api/health'] as const;

export function getHealth(signal?: AbortSignal) {
  return request<HealthVO>(healthQueryKey[0], { signal });
}

export function useGetHealth(refetchInterval?: number, enabled = true) {
  return useQuery({
    queryKey: healthQueryKey,
    queryFn: ({ signal }) => getHealth(signal),
    refetchInterval,
    enabled,
  });
}

export function useServiceUnavailable() {
  const health = useGetHealth(undefined, false);
  return serviceUnavailable(health.error);
}
