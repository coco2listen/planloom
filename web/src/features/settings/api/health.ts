import { useEffect, useEffectEvent, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { healthQueryKey, request, serviceUnavailable } from '../../../lib/http';
import type { HealthVO } from '../types/health';

export { healthQueryKey } from '../../../lib/http';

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
  return serviceUnavailable(useGetHealth(undefined, false).error);
}

export function useOnServiceRecovery(read: () => void) {
  const health = useGetHealth(undefined, false);
  const status = health.data?.data.data.status;
  const interrupted = useRef(false);
  const readLatest = useEffectEvent(read);
  useEffect(() => {
    if (health.isError || status === 'DEGRADED') interrupted.current = true;
    else if (status === 'UP' && interrupted.current) {
      interrupted.current = false;
      readLatest();
    }
  }, [health.isError, status]);
}
