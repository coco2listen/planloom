import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import { deadlines, goalStatuses, priorities, sorts, type GoalDetail, type GoalList, type GoalSearch, type GoalUpdateResult, type Milestone, type Phase } from '../types/goal';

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

export function useListGoals(search: GoalSearch, enabled = true) {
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
    enabled,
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

const infoFields = {
  baseVersion: z.number().int().min(0),
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(4000).nullable().optional(),
};
const infoPatch = z.strictObject(infoFields);
const goalPatch = z.strictObject({
  ...infoFields,
  currentLevel: z.string().max(4000).nullable().optional(),
  expectedOutcome: z.string().max(4000).nullable().optional(),
  completionCriteria: z.string().max(4000).nullable().optional(),
  deadlineDate: z.iso.date().nullable().optional(),
  resourceLimits: z.string().max(4000).nullable().optional(),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(),
});

export type GoalEditTarget =
  | { kind: 'goal'; id: string }
  | { kind: 'phase'; id: string }
  | { kind: 'milestone'; id: string };

export function useSaveGoalEdit(goalId: string) {
  const query = useQueryClient();
  const refresh = () => void query.invalidateQueries({ queryKey: ['goals'] });
  async function save(target: GoalEditTarget, values: Record<string, unknown>, headers: HeadersInit) {
    let updated: GoalUpdateResult | Phase | Milestone;
    const options = { method: 'PATCH', headers };
    const id = encodeURIComponent(target.id);
    switch (target.kind) {
      case 'goal':
        updated = (await request<GoalUpdateResult>('/api/goals/' + id, { ...options, json: goalPatch.parse(values) })).data.data;
        break;
      case 'phase':
        updated = (await request<Phase>('/api/phases/' + id + '/info', { ...options, json: infoPatch.parse(values) })).data.data;
        break;
      case 'milestone':
        updated = (await request<Milestone>('/api/milestones/' + id + '/info', { ...options, json: infoPatch.parse(values) })).data.data;
        break;
    }
    query.setQueryData<GoalDetail>(['goals', 'detail', goalId], detail => {
      if (!detail) return detail;
      const result = updated;
      if ('goal' in result) return { ...detail, goal: result.goal };
      if ('milestoneId' in result) return { ...detail,
        milestones: detail.milestones.map(item => item.milestoneId === result.milestoneId ? result : item) };
      return { ...detail, phases: detail.phases.map(item => item.phaseId === result.phaseId ? result : item) };
    });
    refresh();
    return 'goal' in updated ? updated.impact : undefined;
  }
  const readLatest = () => query.refetchQueries({ queryKey: ['goals', 'detail', goalId] },
    { throwOnError: true, cancelRefetch: false });
  return { save, refresh, readLatest };
}
