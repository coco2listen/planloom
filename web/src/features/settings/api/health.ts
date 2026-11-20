import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { HealthVO } from '../types/health';

export const healthQueryKey = ['/api/health'] as const;

export function getHealth(signal?: AbortSignal) {
  return request<HealthVO>(healthQueryKey[0], { signal });
}

export function useGetHealth(refetchInterval?: number) {
  return useQuery({
    queryKey: healthQueryKey,
    queryFn: ({ signal }) => getHealth(signal),
    refetchInterval,
  });
}
