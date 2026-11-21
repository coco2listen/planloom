import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import { priorities } from '../../goal/types/goal';
import { startedOptions, taskDeadlines, taskSorts, taskStatuses, type IndependentTaskInput, type TaskList, type TaskSearch } from '../types/task';

function option<T extends string>(value: unknown, options: Record<T, string>): T | undefined {
  return typeof value === 'string' && Object.hasOwn(options, value) ? value as T : undefined;
}

function csv(value: unknown, allowed: (item: string) => boolean) {
  return typeof value === 'string' ? [...new Set(value.split(',').filter(allowed))].join(',') || undefined : undefined;
}

function isId(value: string) {
  return /^\d{1,19}$/.test(value);
}

function isDate(value: unknown): value is string {
  return z.iso.date().safeParse(value).success;
}

export function taskSearch(search: Record<string, unknown>): TaskSearch {
  const deadline = option(search.deadline, taskDeadlines);
  const validRange = isDate(search.deadlineFrom) && isDate(search.deadlineTo) && search.deadlineFrom <= search.deadlineTo;
  return {
    q: typeof search.q === 'string' ? search.q.slice(0, 200) || undefined : undefined,
    goalIds: csv(search.goalIds, isId),
    includeIndependent: search.includeIndependent === true || undefined,
    activityTagIds: csv(search.activityTagIds, isId),
    priority: csv(search.priority, value => Object.hasOwn(priorities, value)),
    deadline: deadline !== 'RANGE' || validRange ? deadline : undefined,
    deadlineFrom: deadline === 'RANGE' && validRange ? search.deadlineFrom as string : undefined,
    deadlineTo: deadline === 'RANGE' && validRange ? search.deadlineTo as string : undefined,
    status: search.status === 'all' ? 'all' : csv(search.status, value => Object.hasOwn(taskStatuses, value)),
    started: option(search.started, startedOptions),
    includeArchived: search.includeArchived === true || undefined,
    sort: option(search.sort, taskSorts),
  };
}

const listKeys = new Set(['status', 'priority', 'goalIds', 'activityTagIds']);

export function useListTasks(search: TaskSearch, enabled = true) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value === undefined) continue;
    if (listKeys.has(key)) String(value).split(',').forEach(item => query.append(key, key === 'status' && item === 'all' ? 'ALL' : item));
    else query.append(key, String(value));
  }
  return useQuery<TaskList>({
    queryKey: ['tasks', 'list', search],
    queryFn: ({ signal }) => request<TaskList>('/api/tasks?' + query, { signal }).then(result => result.data.data),
    placeholderData: previous => previous,
    enabled,
  });
}

export async function createIndependentTask(values: IndependentTaskInput, headers: HeadersInit) {
  return (await request<{ taskId: string; name: string }>('/api/tasks/independent', {
    method: 'POST', json: values, headers,
  })).data.data;
}
