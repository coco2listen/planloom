import type { TaskExecutionHistoryPage } from '../types/task';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { taskPlanningScope } from '../../../../../local/src/protocol/task.js';
import { parseDeadlineRange } from '../../../lib/business-time-validation';
import { request, TransportError } from '../../../lib/http';
import { priorities } from '../../goal/types/goal';
import { startedOptions, taskDeadlines, taskSorts, taskStatuses, type RootTaskInput, type TaskList, type TaskSearch, type TaskListSearch, type TaskDetail, type TaskTransition, type TaskView, type TaskCompletionPreview, type TaskCompletionResult, type TaskCompletionUndoPreview } from '../types/task';

const option = <T extends string>(v: unknown, map: Record<T, string>): T | undefined => typeof v === 'string' && Object.hasOwn(map, v) ? v as T : undefined;
const csv = (v: unknown, ok: (i: string) => boolean) => typeof v === 'string' ? [...new Set(v.split(',').filter(ok))].join(',') || undefined : undefined;
const isId = (v: string) => /^\d{1,19}$/.test(v);

export function taskSearch(search: Record<string, unknown>): TaskListSearch {
  const deadline = option(search.deadline, taskDeadlines), range = deadline === 'RANGE' ? parseDeadlineRange(search) : undefined;
  return {
    q: typeof search.q === 'string' ? search.q.slice(0, 200) || undefined : undefined,
    goalIds: csv(search.goalIds, isId), includeIndependent: search.includeIndependent === true || undefined,
    activityTagIds: csv(search.activityTagIds, isId), priority: csv(search.priority, v => Object.hasOwn(priorities, v)),
    deadline: deadline === 'RANGE' && !range ? undefined : deadline, deadlineFrom: range?.deadlineFrom, deadlineTo: range?.deadlineTo,
    status: search.status === 'all' ? 'all' : csv(search.status, v => Object.hasOwn(taskStatuses, v)),
    started: option(search.started, startedOptions), includeArchived: search.includeArchived === true || undefined,
    schedulable: search.schedulable === true || undefined,
    sort: option(search.sort, taskSorts), direction: search.direction === 'desc' ? 'desc' : undefined,
    includeUntagged: search.includeUntagged === true || undefined, includeScope: search.includeScope === true || undefined,
  };
}

const listKeys = new Set(['status', 'priority', 'goalIds', 'activityTagIds']);
export const taskUnmetPredecessorSchema = z.object({ type: z.literal('TASK'), id: z.string(), name: z.string(), deleted: z.boolean(), status: z.enum(['TODO', 'PAUSED', 'CANCELLED']) });
export const unmetPredecessorGoalSchema = z.object({ type: z.literal('GOAL'), id: z.string(), name: z.string(), deleted: z.boolean() });
export const unmetPredecessorPhaseSchema = z.object({ type: z.literal('PHASE'), id: z.string(), name: z.string(), deleted: z.boolean() });
const unmetPredecessors = z.array(taskUnmetPredecessorSchema);

export function useListTasks(search: TaskSearch & { includeUnmetPredecessors?: true; includeScope?: true }, {
  enabled = true, retainPrevious = !search.includeUnmetPredecessors, live = false,
}: { enabled?: boolean; retainPrevious?: boolean; live?: boolean } = {}) {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(search)) {
    if (v === undefined) continue;
    if (listKeys.has(k)) String(v).split(',').forEach(i => query.append(k, k === 'status' && i === 'all' ? 'ALL' : i));
    else query.append(k, String(v));
  }
  return useQuery<TaskList>({
    queryKey: ['tasks', 'list', search], enabled,
    queryFn: async ({ signal }) => {
      const { data: { data } } = await request<TaskList>(`/api/tasks?${query}`, { signal });
      if (search.includeUnmetPredecessors && data.items.some(i => !unmetPredecessors.safeParse(i.unmetPredecessors).success)) throw new Error('服务未返回完整的前置任务信息。');
      if (search.includeScope && data.items.some(i => !taskPlanningScope.safeParse(i.scope).success)) throw new Error('服务未返回完整的任务范围。');
      return data;
    },
    refetchInterval: live ? 5_000 : false, refetchOnWindowFocus: live ? 'always' : true,
    placeholderData: retainPrevious ? prev => prev : undefined,
  });
}

export async function createRootTask(values: RootTaskInput) {
  const { data: result, status } = await request<TaskView>('/api/tasks/root', {
    method: 'POST', json: values, validateData: d => typeof d?.taskId === 'string' && typeof d?.name === 'string',
  });
  if (status !== 201 || result.code !== 'SUCCESS') throw new TransportError(true);
  return result.data;
}

export const taskDetailKey = (taskId: string) => ['tasks', 'detail', taskId] as const;
export const useTaskDetail = (taskId: string, enabled = true) => useQuery({
  queryKey: taskDetailKey(taskId), enabled, queryFn: ({ signal }) => readTaskDetail(taskId, signal),
  refetchOnMount: 'always', refetchOnWindowFocus: 'always', refetchInterval: 60_000,
});

export const useTaskExecutionHistory = (taskId: string, afterRecent: string | null) => useInfiniteQuery({
  queryKey: ['tasks', 'execution-history', taskId, afterRecent], initialPageParam: afterRecent, enabled: false, retry: false,
  queryFn: async ({ pageParam, signal }) =>
    (await request<TaskExecutionHistoryPage>(`/api/tasks/${encodeURIComponent(taskId)}/execution-history${pageParam ? `?${new URLSearchParams({ before: pageParam })}` : ''}`, { signal })).data.data,
  getNextPageParam: p => p.nextCursor,
});

const optText = z.string().max(4000).nullable().optional();
export const taskDetailsSchema = z.object({
  name: z.string().min(1).max(200).optional(), activityTagId: z.string().regex(/^\d{1,19}$/).optional(),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(), dueDate: z.iso.date().nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(2_147_483_647).nullable().optional(),
  description: optText, completionCriteria: optText, executionScope: optText,
  waitingFor: z.string().trim().min(1).max(2000).nullable().optional(),
  materials: optText, steps: optText, needsReview: z.boolean().optional(),
  phaseId: z.string().regex(/^\d{1,19}$/).nullable().optional(),
});
export type TaskDetailsInput = z.infer<typeof taskDetailsSchema>;

export async function updateTaskDetails(taskId: string, input: TaskDetailsInput) {
  const { data: { code, data }, status } = await request<TaskView>(`/api/tasks/${taskId}${input.phaseId !== undefined ? '' : '/details'}`, {
    method: 'PATCH', json: taskDetailsSchema.parse(input),
  });
  if (status !== 200 || code !== 'SUCCESS' || data?.taskId !== taskId) throw new TransportError(true);
  return data;
}

export const transitionTask = async (id: string, action: TaskTransition | 'ARCHIVE' | 'UNARCHIVE') =>
  (await request<TaskView>(`/api/tasks/${id}/${action.toLowerCase()}`, { method: 'POST' })).data.data;
export const readTaskDetail = (id: string, signal?: AbortSignal) => request<TaskDetail>(`/api/tasks/${id}`, { signal }).then(r => r.data.data);
export const previewTaskCompletion = (id: string, signal?: AbortSignal) => request<TaskCompletionPreview>(`/api/tasks/${id}/complete/preview`, { method: 'POST', signal }).then(r => r.data.data);
export const previewTaskCompletionUndo = (id: string, signal?: AbortSignal) => request<TaskCompletionUndoPreview>(`/api/tasks/${id}/undo-completion/preview`, { method: 'POST', signal }).then(r => r.data.data);
export const completeTask = (id: string) => request<TaskCompletionResult>(`/api/tasks/${id}/complete`, { method: 'POST' });
export const undoTaskCompletion = (id: string) => request<TaskView>(`/api/tasks/${id}/undo-completion`, { method: 'POST' });
