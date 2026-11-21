import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import { deadlines, goalStatuses, priorities, sorts, type GoalDetail, type GoalList, type GoalSearch } from '../types/goal';

function enumValue<T extends string>(value: unknown, values: Record<T, string>): T | undefined {
  return typeof value === 'string' && Object.hasOwn(values, value) ? value as T : undefined;
}

function enumList<T extends string>(value: unknown, values: Record<T, string>): string | undefined {
  if (typeof value !== 'string') return undefined;
  return [...new Set(value.toUpperCase().split(',').filter(item => Object.hasOwn(values, item)))]
    .map(item => item.toLowerCase()).join(',') || undefined;
}

function isoDate(value: unknown) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

export function goalSearch(search: Record<string, unknown>): GoalSearch {
  const deadline = enumValue(search.deadline, deadlines);
  const deadlineFrom = isoDate(search.deadlineFrom);
  const deadlineTo = isoDate(search.deadlineTo);
  const validRange = deadlineFrom && deadlineTo && deadlineFrom <= deadlineTo;
  return {
    q: typeof search.q === 'string' ? search.q.slice(0, 200) || undefined : undefined,
    status: search.status === 'all' ? 'all' : enumList(search.status, goalStatuses),
    priority: enumList(search.priority, priorities),
    deadline: deadline === 'RANGE' && !validRange ? undefined : deadline,
    deadlineFrom: deadline === 'RANGE' && validRange ? deadlineFrom : undefined,
    deadlineTo: deadline === 'RANGE' && validRange ? deadlineTo : undefined,
    includeArchived: search.includeArchived === true || undefined,
    sort: enumValue(search.sort, sorts),
  };
}

export function useListGoals(search: GoalSearch) {
  const query = new URLSearchParams();
  const { status, priority, ...fields } = search;
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined) query.append(name, String(value));
  }
  for (const [key, values] of [['status', status], ['priority', priority]] as const) {
    for (const value of values?.split(',') ?? []) query.append(key, value.toUpperCase());
  }
  return useQuery<GoalList>({
    queryKey: ['goals', 'list', search],
    queryFn: ({ signal }) => request<GoalList>('/api/goals?' + query, { signal }).then(response => response.data.data),
    placeholderData: (previous: GoalList | undefined) => previous,
  });
}

export function useGoalDetail(id: string) {
  return useQuery({
    queryKey: ['goals', 'detail', id],
    queryFn: ({ signal }) => request<GoalDetail>('/api/goals/' + encodeURIComponent(id), { signal })
      .then(response => response.data.data),
  });
}
