import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import type { SnapshotStatusVO, UpdateSnapshotSettingsDTO } from '../types/snapshot';

export const snapshotQueryKey = ['/api/snapshot'] as const;
const snapshotSettingsSchema = z.strictObject({ baseVersion: z.int().nonnegative(), includeNotes: z.boolean() });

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

export async function updateSnapshotSettings(payload: UpdateSnapshotSettingsDTO, headers: HeadersInit) {
  const json = snapshotSettingsSchema.parse(payload);
  return request<SnapshotStatusVO>(snapshotQueryKey[0] + '/settings', { method: 'PATCH', json, headers });
}
