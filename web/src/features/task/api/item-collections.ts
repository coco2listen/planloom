import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { collectionItem, itemCollection, itemCollectionDetail, itemCollectionList, itemProcessingHistory, itemProcessingRecord } from '../../../../../local/src/protocol/item-collections.js';
import { request, TransportError } from '../../../lib/http';

const path = '/api/item-collections';
const colPath = (id: string) => `${path}/${encodeURIComponent(id)}`;
const itemPath = (cid: string, iid: string) => `${colPath(cid)}/items/${encodeURIComponent(iid)}`;
const read = async <S extends z.ZodType>(url: string, schema: S, signal?: AbortSignal): Promise<z.output<S>> =>
  schema.parse((await request<unknown>(url, { signal })).data.data);

async function write<S extends z.ZodType>(url: string, method: 'POST' | 'PATCH' | 'PUT', status: number, schema: S, json?: unknown): Promise<z.output<S>> {
  const res = await request<unknown>(url, { method, json });
  const parsed = schema.safeParse(res.data.data);
  if (res.status !== status || res.data.code !== 'SUCCESS' || !parsed.success) throw new TransportError(true);
  return parsed.data;
}

export const itemCollectionsKey = ['item-collections'] as const;
export const linkedCollectionsKey = (taskId?: string) => [...itemCollectionsKey, 'list', taskId ?? null] as const;
export const collectionKey = (id: string) => [...itemCollectionsKey, 'detail', id] as const;
export const processingKey = (cid: string, iid: string) => [...itemCollectionsKey, 'processing', cid, iid] as const;

export const listCollections = (taskId?: string, signal?: AbortSignal) =>
  read(taskId ? `${path}?${new URLSearchParams({ taskId })}` : path, itemCollectionList, signal);
export const getCollection = (id: string, signal?: AbortSignal) => read(colPath(id), itemCollectionDetail, signal);
export function listProcessing(cid: string, iid: string, filter: { taskId?: string; before?: string }, signal?: AbortSignal) {
  const q = new URLSearchParams();
  if (filter.taskId) q.set('taskId', filter.taskId);
  if (filter.before) q.set('before', filter.before);
  return read(`${itemPath(cid, iid)}/processing-records${q.size ? `?${q}` : ''}`, itemProcessingHistory, signal);
}

export const useItemCollections = (taskId?: string, enabled = true) =>
  useQuery({ queryKey: linkedCollectionsKey(taskId), enabled, queryFn: ({ signal }) => listCollections(taskId, signal) });
export const useItemCollection = (id?: string) =>
  useQuery({ queryKey: collectionKey(id ?? ''), enabled: !!id, queryFn: ({ signal }) => getCollection(id ?? '', signal) });

export function useItemProcessing(cid: string, iid: string, taskId: string) {
  const history = useInfiniteQuery({
    queryKey: [...processingKey(cid, iid), 'history'], initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => listProcessing(cid, iid, { before: pageParam ?? undefined }, signal),
    getNextPageParam: p => p.nextCursor,
  });
  const count = useQuery({
    queryKey: [...processingKey(cid, iid), 'count', taskId] as const,
    queryFn: async ({ signal }) => (await listProcessing(cid, iid, { taskId }, signal)).total,
  });
  return { history, count };
}

export type ItemFields = { title?: string; content?: string | null };
export const createCollection = (taskId: string, name: string) => write(path, 'POST', 201, itemCollection, { taskId, name });
export const linkCollection = (taskId: string, cid: string) =>
  write(`/api/tasks/${encodeURIComponent(taskId)}/item-collections/${encodeURIComponent(cid)}`, 'PUT', 200, z.null());
export const saveCollectionItem = (cid: string, fields: ItemFields, iid?: string) =>
  iid ? write(itemPath(cid, iid), 'PATCH', 200, collectionItem, fields) : write(`${colPath(cid)}/items`, 'POST', 201, collectionItem, fields);
export const recordItemProcessing = (cid: string, iid: string, taskId: string, businessDate: string, result: string | null) =>
  write(`${itemPath(cid, iid)}/processing-records`, 'POST', 201, itemProcessingRecord, { taskId, businessDate, result });
