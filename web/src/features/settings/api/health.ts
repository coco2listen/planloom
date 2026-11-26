import { createContext, useContext, useEffect, useEffectEvent, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { healthQueryKey, request, serviceUnavailable } from '../../../lib/http';
import type { HealthVO } from '../types/health';

export { healthQueryKey } from '../../../lib/http';

export const WorkspaceAdmissionContext = createContext<{
  generation: number;
  readOnly: boolean;
  admitted: boolean;
  workspace?: { pid: number; path: string };
}>({ generation: 0, readOnly: false, admitted: false });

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
  const { readOnly } = useContext(WorkspaceAdmissionContext);
  return readOnly || serviceUnavailable(health.error);
}

export function useOnServiceRecovery(read: () => void) {
  const health = useGetHealth(undefined, false);
  const { readOnly } = useContext(WorkspaceAdmissionContext);
  const status = health.data?.data.data.status;
  const interrupted = useRef(false);
  const readLatest = useEffectEvent(read);
  useEffect(() => {
    if (readOnly || health.isError || status === 'DEGRADED') interrupted.current = true;
    else if (status === 'UP' && interrupted.current) {
      interrupted.current = false;
      readLatest();
    }
  }, [readOnly, health.isError, status]);
}
