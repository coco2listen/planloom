import type { TaskExecutionHistoryPage } from '../types/task';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { taskPlanningScope, taskWriteResult } from '../../../../../local/src/protocol/task.js';
import { parseDeadlineRange } from '../../../lib/business-time-validation';
import { request, TransportError } from '../../../lib/http';
import { priorities } from '../../goal/types/goal';
import { startedOptions, taskDeadlines, taskSorts, taskStatuses, type RootTaskInput, type TaskList, type TaskSearch, type TaskListSearch, type TaskDetail, type TaskTransition, type TaskView, type TaskCompletionPreview, type TaskCompletionResult, type TaskCompletionUndoPreview } from '../types/task';

function option<T extends string>(value: unknown, options: Record<T, string>): T | undefined {
  return typeof value === 'string' && Object.hasOwn(options, value) ? value as T : undefined;
}

function csv(value: unknown, allowed: (item: string) => boolean) {
  return typeof value === 'string' ? [...new Set(value.split(',').filter(allowed))].join(',') || undefined : undefined;
}

function isId(value: string) {
  return /^\d{1,19}$/.test(value);
}

export function taskSearch(search: Record<string, unknown>): TaskListSearch {
  const deadline = option(search.deadline, taskDeadlines);
  const range = deadline === 'RANGE' ? parseDeadlineRange(search) : undefined;
  return {
    q: typeof search.q === 'string' ? search.q.slice(0, 200) || undefined : undefined,
    goalIds: csv(search.goalIds, isId),
    includeIndependent: search.includeIndependent === true || undefined,
    activityTagIds: csv(search.activityTagIds, isId),
    priority: csv(search.priority, value => Object.hasOwn(priorities, value)),
    deadline: deadline === 'RANGE' && !range ? undefined : deadline,
    deadlineFrom: range?.deadlineFrom,
    deadlineTo: range?.deadlineTo,
    status: search.status === 'all' ? 'all' : csv(search.status, value => Object.hasOwn(taskStatuses, value)),
    started: option(search.started, startedOptions),
    includeArchived: search.includeArchived === true || undefined,
    sort: option(search.sort, taskSorts),
    direction: search.direction === 'desc' ? 'desc' : undefined,
    includeUntagged: search.includeUntagged === true || undefined,
    includeScope: search.includeScope === true || undefined,
  };
}

const listKeys = new Set(['status', 'priority', 'goalIds', 'activityTagIds']);
export const taskUnmetPredecessorSchema = z.object({
  type: z.literal('TASK'), id: z.string(), name: z.string(), deleted: z.boolean(),
  status: z.enum(['TODO', 'PAUSED', 'CANCELLED']),
});
const unmetPredecessors = z.array(taskUnmetPredecessorSchema);

export function useListTasks(search: TaskSearch & { includeUnmetPredecessors?: true; includeScope?: true }, {
  enabled = true, retainPrevious = !search.includeUnmetPredecessors, live = false,
}: { enabled?: boolean; retainPrevious?: boolean; live?: boolean } = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value === undefined) continue;
    if (listKeys.has(key)) String(value).split(',').forEach(item => query.append(key, key === 'status' && item === 'all' ? 'ALL' : item));
    else query.append(key, String(value));
  }
  return useQuery<TaskList>({
    queryKey: ['tasks', 'list', search],
    queryFn: async ({ signal }) => {
      const { data: { data } } = await request<TaskList>('/api/tasks?' + query, { signal });
      if (search.includeUnmetPredecessors && data.items.some(item => !unmetPredecessors.safeParse(item.unmetPredecessors).success)) {
        throw new Error('服务未返回完整的前置任务信息。');
      }
      if (search.includeScope && data.items.some(item => !taskPlanningScope.safeParse(item.scope).success)) {
        throw new Error('服务未返回完整的任务范围。');
      }
      return data;
    },
    refetchInterval: live ? 5_000 : false,
    refetchOnWindowFocus: live ? 'always' : true,
    placeholderData: retainPrevious ? previous => previous : undefined,
    enabled,
  });
}

export async function createRootTask(values: RootTaskInput) {
  const { data: result, status } = await request<TaskView>('/api/tasks/root', {
    method: 'POST', json: values, validateData: data => taskWriteResult.safeParse(data).success,
  });
  if (status !== 201 || result.code !== 'SUCCESS') throw new TransportError(true, undefined, true, status);
  return result.data;
}

export const taskDetailKey = (taskId: string) => ['tasks', 'detail', taskId] as const;

export function useTaskDetail(taskId: string, enabled = true) {
  return useQuery({
    queryKey: taskDetailKey(taskId),
    enabled,
    queryFn: ({ signal }) => readTaskDetail(taskId, signal),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 60_000,
  });
}

export function useTaskExecutionHistory(taskId: string, afterRecent: string | null) {
  return useInfiniteQuery({
    queryKey: ['tasks', 'execution-history', taskId, afterRecent],
    initialPageParam: afterRecent,
    queryFn: async ({ pageParam, signal }) => {
      const query = pageParam ? '?' + new URLSearchParams({ before: pageParam }) : '';
      return (await request<TaskExecutionHistoryPage>('/api/tasks/' + encodeURIComponent(taskId) + '/execution-history' + query,
        { signal })).data.data;
    },
    getNextPageParam: page => page.nextCursor,
    enabled: false,
    retry: false,
  });
}

export const taskDetailsSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  activityTagId: z.string().regex(/^\d{1,19}$/).optional(),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(),
  dueDate: z.iso.date().nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(2_147_483_647).nullable().optional(),
  description: z.string().max(4000).nullable().optional(),
  completionCriteria: z.string().max(4000).nullable().optional(),
  executionScope: z.string().max(4000).nullable().optional(),
  waitingFor: z.string().trim().min(1).max(2000).nullable().optional(),
  materials: z.string().max(4000).nullable().optional(),
  steps: z.string().max(4000).nullable().optional(),
  needsReview: z.boolean().optional(),
});

export type TaskDetailsInput = z.infer<typeof taskDetailsSchema>;

export async function updateTaskDetails(taskId: string, input: TaskDetailsInput) {
  const response = await request<TaskView>('/api/tasks/' + taskId + '/details', {
    method: 'PATCH', json: taskDetailsSchema.parse(input),
  });
  const { data: { code, data }, status } = response;
  if (status !== 200 || code !== 'SUCCESS' || data?.taskId !== taskId || !taskWriteResult.safeParse(data).success) {
    throw new TransportError(true, undefined, true, status);
  }
  return data;
}

export async function transitionTask(taskId: string, action: TaskTransition | 'ARCHIVE' | 'UNARCHIVE', baseVersion: number) {
  return (await request<TaskView>('/api/tasks/' + taskId + '/' + action.toLowerCase(), {
    method: 'POST', json: { baseVersion },
  })).data.data;
}

export function readTaskDetail(taskId: string, signal?: AbortSignal) {
  return request<TaskDetail>('/api/tasks/' + taskId, { signal }).then(result => result.data.data);
}

export function previewTaskCompletion(taskId: string, baseVersion: number, signal?: AbortSignal) {
  return request<TaskCompletionPreview>(`/api/tasks/${taskId}/complete/preview`, {
    method: 'POST', readOnly: true, json: { baseVersion }, signal,
  }).then(result => result.data.data);
}

export function previewTaskCompletionUndo(taskId: string, baseVersion: number, signal?: AbortSignal) {
  return request<TaskCompletionUndoPreview>(`/api/tasks/${taskId}/undo-completion/preview`, {
    method: 'POST', readOnly: true, json: { baseVersion }, signal,
  }).then(result => result.data.data);
}

export function completeTask(taskId: string, input: { baseVersion: number; previewBasis: string }) {
  return request<TaskCompletionResult>(`/api/tasks/${taskId}/complete`, { method: 'POST', json: input });
}

export function undoTaskCompletion(taskId: string, input: { baseVersion: number; previewBasis: string }) {
  return request<TaskView>(`/api/tasks/${taskId}/undo-completion`, { method: 'POST', json: input });
}
