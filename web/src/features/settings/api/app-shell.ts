import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { request } from '../../../lib/http';
import type { AppShellVO } from '../types/settings';

export function useAppShell(enabled: boolean, includeRunningTimer: boolean) {
  const path = includeRunningTimer ? '/api/app-shell?includeRunningTimer=true' : '/api/app-shell';
  const client = useQueryClient();
  const { data, dataUpdatedAt, isError } = useQuery<AppShellVO>({
    queryKey: ['app-shell', includeRunningTimer],
    queryFn: ({ signal }) => request<AppShellVO>(path, { signal }).then(response => response.data.data),
    gcTime: Infinity,
    enabled,
    refetchInterval: 3000,
  });
  const other = client.getQueryState<AppShellVO>(['app-shell', !includeRunningTimer]);
  return {
    data: other && other.dataUpdatedAt > dataUpdatedAt ? other.data : data,
    runningTimerRevision: isError ? undefined : data?.runningTimerRevision,
    legacyTimer: includeRunningTimer && (isError || (data !== undefined && data.runningTimerRevision === undefined)),
  };
}

export const CurrentBusinessDateContext = createContext<string | undefined>(undefined);

export function useCurrentBusinessDate() {
  return useContext(CurrentBusinessDateContext);
}
