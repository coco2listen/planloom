import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { AppShellVO } from '../types/settings';

export function useAppShell(enabled: boolean) {
  return useQuery({
    queryKey: ['app-shell'],
    queryFn: ({ signal }) => request<AppShellVO>('/api/app-shell', { signal }).then(response => response.data.data),
    enabled,
    refetchInterval: 3000,
  });
}
