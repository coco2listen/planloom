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
  // 切换顶栏投影期间沿用最近一次成功读取的计数，直到新投影读回。
  const other = client.getQueryState<AppShellVO>(['app-shell', !includeRunningTimer]);
  return {
    data: other && other.dataUpdatedAt > dataUpdatedAt ? other.data : data,
    // 顶栏缓存仍可显示，计时信号失败时改读原日计划，恢复后只轮询顶栏。
    runningTimerRevision: isError ? undefined : data?.runningTimerRevision,
    legacyTimer: includeRunningTimer && (isError || (data !== undefined && data.runningTimerRevision === undefined)),
  };
}

export const CurrentBusinessDateContext = createContext<string | undefined>(undefined);

export function useCurrentBusinessDate() {
  return useContext(CurrentBusinessDateContext);
}
