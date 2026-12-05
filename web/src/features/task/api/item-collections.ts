import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import {
  collectionItem as legacyItem, itemCollection, itemCollectionList,
  itemProcessingRecord as legacyRecord, itemProcessingHistory as legacyHistory,
} from '../../../../../local/src/protocol/item-collections.js';
import { request, TransportError } from '../../../lib/http';

const collectionItem = legacyItem.omit({ version: true });
const itemCollectionDetail = itemCollection.extend({ items: z.array(collectionItem) });
const itemProcessingRecord = legacyRecord.extend({ taskId: legacyRecord.shape.taskId.nullish() });
const itemProcessingHistory = legacyHistory.extend({ items: z.array(itemProcessingRecord) });

const path = '/api/item-collections';
const collectionPath = (id: string) => path + '/' + encodeURIComponent(id);
const itemsPath = (id: string) => collectionPath(id) + '/items';
const itemPath = (collectionId: string, itemId: string) => itemsPath(collectionId) + '/' + encodeURIComponent(itemId);

async function read<S extends z.ZodType>(url: string, schema: S, signal?: AbortSignal): Promise<z.output<S>> {
  return schema.parse((await request<unknown>(url, { signal })).data.data);
}

export const itemCollectionsKey = ['item-collections'] as const;
export const linkedCollectionsKey = (taskId?: string) => [...itemCollectionsKey, 'list', taskId ?? null] as const;
export const collectionKey = (collectionId: string) => [...itemCollectionsKey, 'detail', collectionId] as const;
export const processingKey = (collectionId: string, itemId: string) =>
  [...itemCollectionsKey, 'processing', collectionId, itemId] as const;
const taskCountKey = (collectionId: string, itemId: string, taskId: string) =>
  [...processingKey(collectionId, itemId), 'count', taskId] as const;

export function listCollections(taskId?: string, signal?: AbortSignal) {
  return read(path + (taskId ? '?' + new URLSearchParams({ taskId }) : ''), itemCollectionList, signal);
}

export function getCollection(collectionId: string, signal?: AbortSignal) {
  return read(collectionPath(collectionId), itemCollectionDetail, signal);
}

export function listProcessing(collectionId: string, itemId: string, filter: { taskId?: string; before?: string }, signal?: AbortSignal) {
  const query = new URLSearchParams();
  if (filter.taskId) query.set('taskId', filter.taskId);
  if (filter.before) query.set('before', filter.before);
  return read(itemPath(collectionId, itemId) + '/processing-records' + (query.size ? '?' + query : ''),
    itemProcessingHistory, signal);
}

export function useItemCollections(taskId?: string, enabled = true) {
  return useQuery({
    queryKey: linkedCollectionsKey(taskId), enabled,
    queryFn: ({ signal }) => listCollections(taskId, signal),
  });
}

export function useItemCollection(collectionId?: string) {
  const id = collectionId ?? '';
  return useQuery({
    queryKey: collectionKey(id), enabled: !!collectionId,
    queryFn: ({ signal }) => getCollection(id, signal),
  });
}

export function useItemProcessing(collectionId: string, itemId: string, taskId: string) {
  const history = useInfiniteQuery({
    queryKey: [...processingKey(collectionId, itemId), 'history'],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => listProcessing(collectionId, itemId, { before: pageParam ?? undefined }, signal),
    getNextPageParam: page => page.nextCursor,
  });
  const count = useQuery({
    queryKey: taskCountKey(collectionId, itemId, taskId),
    queryFn: async ({ signal }) => (await listProcessing(collectionId, itemId, { taskId }, signal)).total,
  });
  return { history, count };
}

async function write<S extends z.ZodType>(url: string, method: 'POST' | 'PATCH' | 'PUT',
  status: number, schema: S, json?: unknown): Promise<z.output<S>> {
  const response = await request<unknown>(url, { method, json });
  const parsed = schema.safeParse(response.data.data);
  if (response.status !== status || response.data.code !== 'SUCCESS' || !parsed.success) {
    throw new TransportError(true);
  }
  return parsed.data;
}

export function createCollection(taskId: string, name: string) {
  return write(path, 'POST', 201, itemCollection, { taskId, name });
}

export function linkCollection(taskId: string, collectionId: string) {
  return write('/api/tasks/' + encodeURIComponent(taskId) + '/item-collections/' + encodeURIComponent(collectionId),
    'PUT', 200, z.null());
}

export type ItemFields = { title?: string; content?: string | null };

export function saveCollectionItem(collectionId: string, fields: ItemFields, itemId?: string) {
  return itemId
    ? write(itemPath(collectionId, itemId), 'PATCH', 200, collectionItem, fields)
    : write(itemsPath(collectionId), 'POST', 201, collectionItem, fields);
}

export function recordItemProcessing(collectionId: string, itemId: string, taskId: string, businessDate: string,
  result: string | null) {
  return write(itemPath(collectionId, itemId) + '/processing-records', 'POST', 201, itemProcessingRecord,
    { taskId, businessDate, result });
}
