import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import { taskUnmetPredecessorSchema } from '../../task/api/tasks';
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

const goalDependencyBlockers = z.array(z.object({
  task: z.object({ id: z.string(), name: z.string() }),
  unmetPredecessors: z.array(taskUnmetPredecessorSchema).min(1),
}));

export function useListGoals(search: GoalSearch & { includeDependencyBlockers?: true }, enabled = true) {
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
  const detailKey = goalDetailKey(goalId);
  const refresh = () => query.invalidateQueries({ queryKey: ['goals'] });
  async function save(target: GoalEditTarget, values: Record<string, unknown>, headers: HeadersInit) {
    const proposals = target.kind === 'milestone' ? query.getQueryData<GoalDetail>(detailKey)?.pendingChanges
      .filter(item => item.target.type === 'MILESTONE' && item.target.id === target.id
        && item.status === 'PENDING' && !item.possiblyStale) ?? [] : [];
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
