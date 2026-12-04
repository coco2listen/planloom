import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { z } from 'zod';
import { goalNature, milestoneResponse, phaseResponse, updatedGoalResponse } from '../../../../../local/src/protocol/goal.js';
import { parseDeadlineRange } from '../../../lib/business-time-validation';
import { request } from '../../../lib/http';
import { taskUnmetPredecessorSchema } from '../../task/api/tasks';
import { deadlines, goalSortDirections, goalStatuses, priorities, sorts, type GoalDetail, type GoalList, type GoalListItem, type GoalSearch, type GoalSort, type GoalUpdateResult, type Milestone, type Phase } from '../types/goal';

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
      if (search.includeDependencyBlockers && data.items.some(item => !goalDependencyBlockers.safeParse(item.dependencyBlockers).success)) {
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

export function useGoalDetail(id: string) {
  return useQuery({
    queryKey: goalDetailKey(id),
    refetchOnWindowFocus: 'always',
    queryFn: ({ signal }) => request<GoalDetail>('/api/goals/' + encodeURIComponent(id), { signal })
      .then(response => response.data.data),
  });
}

const infoFields = {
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
  nature: goalNature.nullable().optional(),
  recentFocus: z.boolean().optional(),
  progressNote: z.string().max(4000).nullable().optional(),
});

function matchesEdit<T extends object>(detail: T, input: Partial<T>) {
  return (Object.keys(input) as (keyof T)[]).every(field => detail[field] === input[field]);
}

export type GoalEditTarget =
  | { kind: 'goal'; id: string }
  | { kind: 'phase'; id: string }
  | { kind: 'milestone'; id: string };

export function useSaveGoalEdit(goalId: string) {
  const query = useQueryClient();
  const detailKey = goalDetailKey(goalId);
  const refresh = () => query.invalidateQueries({ queryKey: ['goals'] });
  async function save(target: GoalEditTarget, values: Record<string, unknown>) {
    const proposals = target.kind === 'milestone' ? query.getQueryData<GoalDetail>(detailKey)?.pendingChanges
      .filter(item => item.target.type === 'MILESTONE' && item.target.id === target.id
        && item.status === 'PENDING' && !item.possiblyStale) ?? [] : [];
    let updated: GoalUpdateResult | Phase | Milestone;
    const input = (target.kind === 'goal' ? goalPatch : infoPatch).parse(values);
    const options = { method: 'PATCH', expectedStatus: 200, json: input };
    const id = encodeURIComponent(target.id);
    switch (target.kind) {
      case 'goal':
        updated = (await request<GoalUpdateResult>('/api/goals/' + id, {
          ...options,
          validateData: value => updatedGoalResponse.safeParse(value).success && value.goal.goalId === target.id
            && matchesEdit(value.goal, input),
        })).data.data;
        break;
      case 'phase':
        updated = (await request<Phase>('/api/phases/' + id + '/info', {
          ...options,
          validateData: value => phaseResponse.safeParse(value).success && value.phaseId === target.id && matchesEdit(value, input),
        })).data.data;
        break;
      case 'milestone':
        updated = (await request<Milestone>('/api/milestones/' + id + '/info', {
          ...options,
          validateData: value => milestoneResponse.safeParse(value).success && value.milestoneId === target.id && matchesEdit(value, input),
        })).data.data;
        break;
    }
    query.setQueryData<GoalDetail>(detailKey, detail => {
      if (!detail) return detail;
      const result = updated;
      if ('goal' in result) return detail.goal.version > result.goal.version ? detail : { ...detail, goal: result.goal };
      if ('milestoneId' in result) return { ...detail,
        milestones: detail.milestones.map(item => item.milestoneId === result.milestoneId && item.version <= result.version ? result : item) };
      return { ...detail, phases: detail.phases.map(item => item.phaseId === result.phaseId && item.version <= result.version ? result : item) };
    });
    const refreshing = refresh();
    if (typeof values.name === 'string') void query.invalidateQueries({ queryKey: ['tasks'] });
    if ('goal' in updated) return { name: updated.goal.name, impact: updated.impact };
    if (proposals.length === 0) return { name: updated.name };

    await refreshing;
    const proposalIds = new Set(proposals.map(item => item.pendingChangeId));
    const stale = query.getQueryData<GoalDetail>(detailKey)?.pendingChanges.filter(item =>
      proposalIds.has(item.pendingChangeId) && item.status === 'PENDING' && item.possiblyStale).length;
    return { name: updated.name, stale };
  }
  async function readLatest(target: GoalEditTarget) {
    await query.refetchQueries({ queryKey: detailKey, exact: true }, { throwOnError: true, cancelRefetch: false });
    const detail = query.getQueryData<GoalDetail>(detailKey);
    const current = target.kind === 'goal' ? detail?.goal
      : target.kind === 'phase' ? detail?.phases.find(phase => phase.phaseId === target.id)
        : detail?.milestones.find(milestone => milestone.milestoneId === target.id);
    if (!current) throw new Error('找不到要核实的对象。');
    return current;
  }
  return { save, refresh, readLatest };
}
