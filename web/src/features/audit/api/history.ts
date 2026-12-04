import { useInfiniteQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { HistoryEntityType, HistoryEntry, HistoryPage } from '../types/history';

export async function readEntityHistory(type: HistoryEntityType, id: string, before: string | null = null, signal?: AbortSignal) {
  const query = before === null ? '' : '?' + new URLSearchParams({ before });
  const response = await request<HistoryPage>('/api/history/' + type + '/' + encodeURIComponent(id) + query, { signal });
  return response.data.data;
}

export async function findHistoryEvidence(type: HistoryEntityType, id: string, matches: (entry: HistoryEntry) => boolean) {
  let before: string | null = null;
  for (let page = 0; page < 5; page++) {
    const history = await readEntityHistory(type, id, before);
    const entry = history.items.find(matches);
    before = history.nextCursor;
    if (entry || !before) return { entry, olderVersionsAvailable: false };
  }
  return { entry: undefined, olderVersionsAvailable: true };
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
