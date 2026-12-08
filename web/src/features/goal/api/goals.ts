import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { z } from 'zod';
import { dueHint, goalNature, goalStatus, phaseStatus, priority } from '../../../../../local/src/protocol/goal.js';
import { parseDeadlineRange } from '../../../lib/business-time-validation';
import { ProblemError, request } from '../../../lib/http';
import { taskUnmetPredecessorSchema, unmetPredecessorGoalSchema, unmetPredecessorPhaseSchema } from '../../task/api/tasks';
import { deadlines, goalSortDirections, goalStatuses, priorities, sorts, type GoalDetail, type GoalList, type GoalListItem, type GoalSearch, type GoalSort, type GoalTransition } from '../types/goal';

const enumValue = <T extends string>(v: unknown, map: Record<T, string>): T | undefined => typeof v === 'string' && Object.hasOwn(map, v) ? v as T : undefined;
const enumList = <T extends string>(v: unknown, map: Record<T, string>) =>
  typeof v === 'string' ? [...new Set(v.toUpperCase().split(',').filter(i => Object.hasOwn(map, i)))].map(i => i.toLowerCase()).join(',') || undefined : undefined;

export function goalSearch(search: Record<string, unknown>): GoalSearch {
  const deadline = enumValue(search.deadline, deadlines), range = deadline === 'RANGE' ? parseDeadlineRange(search) : undefined;
  return {
    q: typeof search.q === 'string' ? search.q.slice(0, 200) || undefined : undefined,
    status: search.status === 'all' ? 'all' : enumList(search.status, goalStatuses),
    priority: enumList(search.priority, priorities),
    deadline: deadline === 'RANGE' && !range ? undefined : deadline,
    deadlineFrom: range?.deadlineFrom, deadlineTo: range?.deadlineTo,
    includeArchived: search.includeArchived === true || undefined,
    sort: search.sort === 'UPDATED_AT' ? 'CREATED_AT' : enumValue(search.sort, sorts),
    direction: search.direction === 'asc' || search.direction === 'desc' ? search.direction : undefined,
  };
}

const goalDependencyBlockers = z.array(z.object({
  task: z.object({ id: z.string(), name: z.string() }),
  unmetPredecessors: z.array(taskUnmetPredecessorSchema),
  unmetPredecessorPhases: z.array(unmetPredecessorPhaseSchema),
  unmetPredecessorGoals: z.array(unmetPredecessorGoalSchema).optional(),
}).refine(blocker => blocker.unmetPredecessors.length > 0 || blocker.unmetPredecessorPhases.length > 0
  || (blocker.unmetPredecessorGoals?.length ?? 0) > 0));
const goalNameSortKey = (name: string) => [...name].map(ch => { const u = ch.toUpperCase(), l = ([...u].length === 1 ? u : ch).toLowerCase(); return l === 'i\u0307' ? 'i' : l; }).join('');
const goalSortValue: Record<GoalSort, (i: GoalListItem) => string | number | null> = {
  DEADLINE: i => i.deadlineDate, PRIORITY: i => i.priority, CREATED_AT: i => i.createdAt, INVESTMENT: i => i.totalInvestmentSeconds, NAME: i => goalNameSortKey(i.name),
};

function reverseGoalOrder(data: GoalList, sort: GoalSort): GoalList {
  const groups = new Map<string | number, GoalListItem[]>(), missing: GoalListItem[] = [];
  for (const item of data.items) {
    const v = goalSortValue[sort](item);
    if (v == null) missing.push(item);
    else (groups.get(v) ?? groups.set(v, []).get(v)!).push(item);
  }
  return { ...data, items: [...Array.from(groups.values()).reverse().flat(), ...missing] };
}

export function useListGoals(search: GoalSearch & { includeDependencyBlockers?: true }, enabled = true) {
  const { direction, ...serverSearch } = search, { status, priority: prio, ...fields } = serverSearch, sort = fields.sort;
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) query.append(k, String(v));
  for (const [k, vals] of [['status', status], ['priority', prio]] as const) for (const v of vals?.split(',') ?? []) query.append(k, v.toUpperCase());
  const select = useCallback((data: GoalList) => sort && direction && direction !== goalSortDirections[sort].default ? reverseGoalOrder(data, sort) : data, [direction, sort]);
  return useQuery<GoalList>({
    queryKey: ['goals', 'list', serverSearch], enabled, select,
    queryFn: async ({ signal }) => {
      const { data: { data } } = await request<GoalList>(`/api/goals?${query}`, { signal });
      if (search.includeDependencyBlockers && data.items.some(i => i.dependencyBlockers && !goalDependencyBlockers.safeParse(i.dependencyBlockers).success)) throw new Error('服务未返回目标的依赖锁定信息。');
      return data;
    },
    refetchInterval: search.includeDependencyBlockers ? 5_000 : false,
    refetchOnWindowFocus: search.includeDependencyBlockers ? 'always' : true,
    placeholderData: prev => prev,
  });
}

export const goalDetailKey = (id: string) => ['goals', 'detail', id] as const;
export const goalDetailQuery = (id: string) => queryOptions({
  queryKey: goalDetailKey(id), refetchOnWindowFocus: 'always',
  queryFn: ({ signal }) => request<GoalDetail>(`/api/goals/${encodeURIComponent(id)}`, { signal }).then(r => r.data.data),
});
export const useGoalDetail = (id: string, enabled = true) => useQuery({ ...goalDetailQuery(id), enabled });

const id = z.string().regex(/^\d{1,19}$/), count = z.int().nonnegative(), optText = z.string().max(4000).nullable();
const infoFields = { name: z.string().min(1).max(200).refine(v => v.trim().length > 0), description: optText };
const phaseFields = { ...infoFields, expectedDate: z.iso.date().nullable() };
const goalFields = {
  ...infoFields, currentLevel: optText, expectedOutcome: optText, completionCriteria: optText,
  deadlineDate: z.iso.date().nullable(), resourceLimits: optText, priority, nature: goalNature.nullable(), recentFocus: z.boolean(), progressNote: optText,
};
const phasePatch = z.strictObject(phaseFields).partial(), goalPatch = z.strictObject(goalFields).partial();
const goalHeader = z.object({
  ...goalFields, goalId: id, status: goalStatus, archivedAt: z.iso.datetime().nullable(), deadlineHint: dueHint.optional(),
  allowedActions: z.array(z.enum(['UPDATE', 'PAUSE', 'RESUME', 'CANCEL', 'ARCHIVE', 'UNARCHIVE', 'DELETE'])),
  blockedActions: z.array(z.object({ action: z.literal('DELETE'), reason: z.literal('HAS_TASKS') })),
});
const goalUpdated = z.object({ goal: goalHeader, impact: z.object({ todoTaskCount: count }).nullish() });
const phaseActions = z.enum(['UPDATE_INFO', 'DELETE']);
const phaseResponse = z.object({
  ...phaseFields, phaseId: id, status: phaseStatus, displayOrder: count, predecessorPhaseIds: z.array(id), successorPhaseIds: z.array(id),
  tasks: z.object({ done: count, total: count }), allowedActions: z.array(phaseActions),
  blockedActions: z.array(z.object({ action: phaseActions, reason: z.enum(['HAS_TASKS', 'GOAL_CANCELLED']) })),
});
const appliedGoalTransition = z.object({ outcome: z.literal('APPLIED'), goal: goalHeader });
const matchesSubmitted = (res: Record<string, unknown>, sub: Record<string, unknown>) =>
  Object.entries(sub).every(([f, v]) => v === undefined || res[f] === v);

export type GoalEditTarget = { kind: 'goal' | 'phase' | 'new-phase'; id: string };

export async function saveGoalEdit(target: GoalEditTarget, values: Record<string, unknown>) {
  const tid = encodeURIComponent(target.id);
  if (target.kind === 'goal') {
    const json = goalPatch.parse(values);
    const { data } = await request<z.infer<typeof goalUpdated>>(`/api/goals/${tid}`, {
      method: 'PATCH', json, expectedStatus: 200,
      validateData: v => goalUpdated.safeParse(v).success && v.goal.goalId === target.id && matchesSubmitted(v.goal, json),
    });
    return data.data.goal.name;
  }
  const creating = target.kind === 'new-phase', json = phasePatch.parse(values);
  const { data } = await request<z.infer<typeof phaseResponse>>(creating ? `/api/goals/${tid}/phases` : `/api/phases/${tid}`, {
    method: creating ? 'POST' : 'PATCH', json, expectedStatus: creating ? 201 : 200,
    validateData: v => phaseResponse.safeParse(v).success && (creating || v.phaseId === target.id) && matchesSubmitted(v, json),
  });
  return data.data.name;
}

export function useGoalTransition(goalId: string, action: GoalTransition, onApplied: () => void) {
  const query = useQueryClient();
  const refresh = () => Promise.all(['goals', 'tasks', 'rules'].map(k => query.invalidateQueries({ queryKey: [k] })));
  return useMutation({
    mutationFn: () => request<unknown>(`/api/goals/${encodeURIComponent(goalId)}/${action.toLowerCase()}`, {
      method: 'POST', expectedStatus: 200,
      validateData: v => {
        if (action === 'ARCHIVE' || action === 'UNARCHIVE') {
          const p = goalHeader.safeParse(v);
          return p.success && p.data.goalId === goalId && (p.data.archivedAt !== null) === (action === 'ARCHIVE');
        }
        const p = appliedGoalTransition.safeParse(v);
        return p.success && p.data.goal.goalId === goalId;
      },
    }),
    onSuccess: async () => { onApplied(); await refresh(); },
    onError: async err => { if (err instanceof ProblemError && err.status === 409) await refresh(); },
  });
}
