import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';

interface AppShell {
  pendingGoalChangeCount: number;
  pendingTaskChangeCount: number;
  pendingRuleChangeCount: number;
}

export function useAppShell(enabled: boolean) {
  return useQuery({
    queryKey: ['app-shell'],
    queryFn: ({ signal }) => request<AppShell>('/api/app-shell', { signal }).then(response => response.data.data),
    enabled,
    refetchInterval: 3000,
  });
}
