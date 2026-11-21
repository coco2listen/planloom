import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { SnapshotStatusVO, UpdateSnapshotSettingsDTO } from '../types/snapshot';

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

export function updateSnapshotSettings(json: UpdateSnapshotSettingsDTO, headers: HeadersInit) {
  return request<SnapshotStatusVO>(snapshotQueryKey[0] + '/settings', { method: 'PATCH', json, headers });
}
