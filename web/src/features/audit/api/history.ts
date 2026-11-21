import { useInfiniteQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { HistoryEntityType, HistoryPage } from '../types/history';

export function useEntityHistory(type: HistoryEntityType, id: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['entity-history', type, id],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const query = pageParam === null ? '' : '?' + new URLSearchParams({ before: pageParam });
      const response = await request<HistoryPage>('/api/history/' + type + '/' + encodeURIComponent(id) + query, { signal });
      return response.data.data;
    },
    getNextPageParam: page => page.nextCursor,
    staleTime: 0,
    enabled,
  });
}
