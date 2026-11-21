import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { SnapshotStatusVO } from '../types/snapshot';

export const snapshotQueryKey = ['/api/snapshot'] as const;

export function getSnapshotStatus(signal?: AbortSignal) {
  return request<SnapshotStatusVO>(snapshotQueryKey[0], { signal });
}

export function useGetSnapshotStatus() {
  return useQuery({
    queryKey: snapshotQueryKey,
    queryFn: ({ signal }) => getSnapshotStatus(signal),
    refetchInterval: query => query.state.data?.data.data.generationInProgress ? 1_000 : false,
  });
}

export function generateSnapshot() {
  return request<SnapshotStatusVO>(snapshotQueryKey[0] + '/generate', { method: 'POST' });
}
