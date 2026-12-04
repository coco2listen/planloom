import { useInfiniteQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { HistoryEntityType, HistoryPage } from '../types/history';

export async function readEntityHistory(type: HistoryEntityType, id: string, before: string | null = null, signal?: AbortSignal) {
  const query = before === null ? '' : '?' + new URLSearchParams({ before });
  const response = await request<HistoryPage>('/api/history/' + type + '/' + encodeURIComponent(id) + query, { signal });
  return response.data.data;
}

export function useEntityHistory(type: HistoryEntityType, id: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['entity-history', type, id],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => readEntityHistory(type, id, pageParam, signal),
    getNextPageParam: page => page.nextCursor,
    staleTime: 0,
    enabled,
  });
}
