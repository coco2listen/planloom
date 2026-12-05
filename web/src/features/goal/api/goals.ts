import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { z } from 'zod';
import { dueHint, goalNature, goalStatus, phaseStatus, priority } from '../../../../../local/src/protocol/goal.js';
import { parseDeadlineRange } from '../../../lib/business-time-validation';
import { ProblemError, request } from '../../../lib/http';
import { taskUnmetPredecessorSchema } from '../../task/api/tasks';
import { deadlines, goalSortDirections, goalStatuses, priorities, sorts, type GoalDetail, type GoalList, type GoalListItem, type GoalSearch, type GoalSort, type GoalTransition } from '../types/goal';

function enumValue<T extends string>(value: unknown, values: Record<T, string>): T | undefined {
  return typeof value === 'string' && Object.hasOwn(values, value) ? value as T : undefined;
}

function enumList<T extends string>(value: unknown, values: Record<T, string>): string | undefined {
  if (typeof value !== 'string') return undefined;
  return [...new Set(value.toUpperCase().split(',').filter(item => Object.hasOwn(values, item)))]
    .map(item => item.toLowerCase()).join(',') || undefined;
}

export function goalSearch(search: Record<string, unknown>): GoalSearch {
  const deadline = enumValue(search.deadline, deadlines);
  const range = deadline === 'RANGE' ? parseDeadlineRange(search) : undefined;
  return {
    q: typeof search.q === 'string' ? search.q.slice(0, 200) || undefined : undefined,
    status: search.status === 'all' ? 'all' : enumList(search.status, goalStatuses),
    priority: enumList(search.priority, priorities),
    deadline: deadline === 'RANGE' && !range ? undefined : deadline,
    deadlineFrom: range?.deadlineFrom,
    deadlineTo: range?.deadlineTo,
    includeArchived: search.includeArchived === true || undefined,
    sort: search.sort === 'UPDATED_AT' ? 'CREATED_AT' : enumValue(search.sort, sorts),
    direction: search.direction === 'asc' || search.direction === 'desc' ? search.direction : undefined,
  };
}

const goalDependencyBlockers = z.array(z.object({
  task: z.object({ id: z.string(), name: z.string() }),
  unmetPredecessors: z.array(taskUnmetPredecessorSchema).min(1),
}));

const goalSortValue: Record<GoalSort, (item: GoalListItem) => string | number | null> = {
  DEADLINE: item => item.deadlineDate,
  PRIORITY: item => item.priority,
  CREATED_AT: item => item.createdAt,
  INVESTMENT: item => item.totalInvestmentSeconds,
  NAME: item => goalNameSortKey(item.name),
};

function goalNameSortKey(name: string) {
  // Match the server's Java case-insensitive comparison without expanding characters.
  let key = '';
  for (const character of name) {
    const upper = character.toUpperCase();
    const lower = ([...upper].length === 1 ? upper : character).toLowerCase();
    key += lower === 'i\u0307' ? 'i' : lower;
  }
  return key;
}

function reverseGoalOrder(data: GoalList, sort: GoalSort): GoalList {
  // The API returns the complete list in the field's default direction.
  // Reverse groups of equal values so the server's secondary ordering is preserved.
  const groups = new Map<string | number, GoalListItem[]>();
  const missing: GoalListItem[] = [];
  for (const item of data.items) {
    const value = goalSortValue[sort](item);
    if (value == null) {
      missing.push(item);
      continue;
    }
    const group = groups.get(value);
    if (group) group.push(item);
    else groups.set(value, [item]);
  }
  return { ...data, items: [...Array.from(groups.values()).reverse().flat(), ...missing] };
}

export function useListGoals(search: GoalSearch & { includeDependencyBlockers?: true }, enabled = true) {
  const query = new URLSearchParams();
  const { direction, ...serverSearch } = search;
  const { status, priority, ...fields } = serverSearch;
  const sort = fields.sort;
  const select = useCallback((data: GoalList) => sort && direction && direction !== goalSortDirections[sort].default
    ? reverseGoalOrder(data, sort) : data, [direction, sort]);
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined) query.append(name, String(value));
  }
  for (const [key, values] of [['status', status], ['priority', priority]] as const) {
    for (const value of values?.split(',') ?? []) query.append(key, value.toUpperCase());
  }
  return useQuery<GoalList>({
    queryKey: ['goals', 'list', serverSearch],
    enabled,
    select,
    queryFn: async ({ signal }) => {
      const { data: { data } } = await request<GoalList>('/api/goals?' + query, { signal });
      if (search.includeDependencyBlockers && data.items.some(item => item.dependencyBlockers && !goalDependencyBlockers.safeParse(item.dependencyBlockers).success)) {
        throw new Error('服务未返回目标的依赖锁定信息。');
      }
      return data;
    },
    refetchInterval: search.includeDependencyBlockers ? 5_000 : false,
    refetchOnWindowFocus: search.includeDependencyBlockers ? 'always' : true,
    placeholderData: (previous: GoalList | undefined) => previous,
  });
}

export const goalDetailKey = (id: string) => ['goals', 'detail', id] as const;

export function useGoalDetail(id: string, enabled = true) {
  return useQuery({
    queryKey: goalDetailKey(id),
    enabled,
    refetchOnWindowFocus: 'always',
    queryFn: ({ signal }) => request<GoalDetail>('/api/goals/' + encodeURIComponent(id), { signal })
      .then(response => response.data.data),
  });
}

const name = z.string().min(1).max(200).refine(value => value.trim().length > 0);
const id = z.string().regex(/^\d{1,19}$/);
const count = z.int().nonnegative();
const infoFields = {
  name,
  description: z.string().max(4000).nullable(),
};
const phaseFields = { ...infoFields, expectedDate: z.iso.date().nullable() };
const goalFields = {
  ...infoFields,
  currentLevel: z.string().max(4000).nullable(),
  expectedOutcome: z.string().max(4000).nullable(),
  completionCriteria: z.string().max(4000).nullable(),
  deadlineDate: z.iso.date().nullable(),
  resourceLimits: z.string().max(4000).nullable(),
  priority,
  nature: goalNature.nullable(),
  recentFocus: z.boolean(),
  progressNote: z.string().max(4000).nullable(),
};
const phasePatch = z.strictObject(phaseFields).partial();
const goalPatch = z.strictObject(goalFields).partial();
const goalActions = z.enum(['UPDATE', 'PAUSE', 'RESUME', 'CANCEL', 'ARCHIVE', 'UNARCHIVE', 'DELETE']);
const goalHeader = z.object({
  ...goalFields,
  goalId: id,
  status: goalStatus,
  archivedAt: z.iso.datetime().nullable(),
  deadlineHint: dueHint.optional(),
  allowedActions: z.array(goalActions),
  blockedActions: z.array(z.object({ action: z.literal('DELETE'), reason: z.literal('HAS_TASKS') })),
});
const goalUpdated = z.object({
  goal: goalHeader,
  impact: z.object({ todoTaskCount: count }).nullish(),
});
const phaseActions = z.enum(['UPDATE_INFO', 'DELETE']);
const phaseResponse = z.object({
  ...phaseFields,
  phaseId: id,
  status: phaseStatus,
  displayOrder: count,
  predecessorPhaseIds: z.array(id),
  successorPhaseIds: z.array(id),
  tasks: z.object({ done: count, total: count }),
  allowedActions: z.array(phaseActions),
  blockedActions: z.array(z.object({ action: phaseActions, reason: z.enum(['HAS_TASKS', 'GOAL_CANCELLED']) })),
});

function matchesSubmitted(response: Record<string, unknown>, submitted: Record<string, unknown>) {
  return Object.entries(submitted).every(([field, value]) => value === undefined || response[field] === value);
}

export type GoalEditTarget = { kind: 'goal' | 'phase' | 'new-phase'; id: string };

export async function saveGoalEdit(target: GoalEditTarget, values: Record<string, unknown>) {
  const targetId = encodeURIComponent(target.id);
  if (target.kind === 'goal') {
    const json = goalPatch.parse(values);
    const { data } = await request<z.infer<typeof goalUpdated>>(`/api/goals/${targetId}`, {
      method: 'PATCH', json, expectedStatus: 200,
      validateData: value => goalUpdated.safeParse(value).success
        && value.goal.goalId === target.id && matchesSubmitted(value.goal, json),
    });
    return data.data.goal.name;
  }
  const creating = target.kind === 'new-phase';
  const json = phasePatch.parse(values);
  const { data } = await request<z.infer<typeof phaseResponse>>(
    creating ? `/api/goals/${targetId}/phases` : `/api/phases/${targetId}`, {
      method: creating ? 'POST' : 'PATCH', json, expectedStatus: creating ? 201 : 200,
      validateData: value => phaseResponse.safeParse(value).success
        && (creating || value.phaseId === target.id) && matchesSubmitted(value, json),
    });
  return data.data.name;
}

const appliedGoalTransition = z.object({ outcome: z.literal('APPLIED'), goal: goalHeader });

export function useGoalTransition(goalId: string, action: GoalTransition, onApplied: () => void) {
  const query = useQueryClient();
  const refresh = () => Promise.all(['goals', 'tasks', 'rules'].map(key => query.invalidateQueries({ queryKey: [key] })));
  return useMutation({
    mutationFn: () => request<unknown>(`/api/goals/${encodeURIComponent(goalId)}/${action.toLowerCase()}`, {
      method: 'POST', expectedStatus: 200,
      validateData: value => {
        if (action === 'ARCHIVE' || action === 'UNARCHIVE') {
          const parsed = goalHeader.safeParse(value);
          return parsed.success && parsed.data.goalId === goalId && (parsed.data.archivedAt !== null) === (action === 'ARCHIVE');
        }
        const parsed = appliedGoalTransition.safeParse(value);
        return parsed.success && parsed.data.goal.goalId === goalId;
      },
    }),
    onSuccess: async () => {
      onApplied();
      await refresh();
    },
    onError: async error => {
      if (error instanceof ProblemError && error.status === 409) await refresh();
    },
  });
}
