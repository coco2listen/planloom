import { readEntityHistory } from '../../audit/api/history';
import type { DecisionList } from '../../decision/types/decision';
import type { RuleList } from '../../rule/types/rule';
import { ProblemError, request } from '../../../lib/http';
import { getPlanningSpace } from '../../setup/api/setup';
import type { TaskDetail } from '../../task/types/task';
import type { GoalDetail, Reference } from '../types/goal';

export type DeletionTarget = { kind: 'phase' | 'milestone' | 'goal' | 'task'; id: string; name: string };

export type DeletionBlocker = {
  kind: 'DEPENDENCY_REFERENCES' | 'OUTCOME_EVIDENCE' | 'PHASE_SWITCH_HISTORY' | 'ACHIEVEMENT_HISTORY'
    | 'TASK_ATTRIBUTIONS' | 'EXIT_CONDITION_REFERENCES' | 'PENDING_CHANGES' | 'EXECUTION_INVESTMENT'
    | 'EXECUTION_RECORDS' | 'PLAN_REFERENCES' | 'SUBTASKS' | 'EVIDENCE_REFERENCES' | 'REVIEW_SEQUENCE'
    | 'ATTRIBUTION_CORRECTIONS' | 'ITEM_PROCESSING_RECORDS' | 'COMPLETION_HISTORY' | 'EXTERNAL_TASK_DEPENDENCIES';
  count: number;
  seconds?: number | null;
  dates: string[];
  refs: Reference[];
  taskDependencies?: { task: Reference; dependentTask: Reference }[];
};

export type ResidualTextMatch = { entityType: string; entityId: string; field: string; snippet: string };

export type DeletionPreview = {
  previewBasis: string;
  deletable: boolean;
  blockers: DeletionBlocker[];
  conditionCount?: number;
  noteCount?: number;
  phases?: Reference[];
  milestones?: Reference[];
  exclusiveTasksToDelete?: Reference[];
  tasksKeepingOtherGoals?: Reference[];
  sharedTaskAttributions?: { task: Reference; remainingGoals: Reference[] }[];
  rulesToDisable?: Reference[];
  rulesWithReducedScope?: Reference[];
  attributionGoals?: Reference[];
  removedPrecedences?: { predecessor: Reference; successor: Reference }[];
  residue: { matches: ResidualTextMatch[] };
};

function path(target: DeletionTarget) {
  return '/api/' + target.kind + 's/' + encodeURIComponent(target.id);
}

export function routeDeletion(goalId?: string) {
  async function preview(target: DeletionTarget, signal: AbortSignal) {
    const [row, space] = await Promise.all([readTarget(target, signal), readSpace(signal)]);

    if (!row) throw new Error('该对象已从目标路线移除');
    const result = (await request<DeletionPreview>(path(target) + '/deletion-preview', { method: 'POST', readOnly: true, signal })).data.data;
    return { result, version: row.version, name: row.name, space };
  }

  async function readSpace(signal?: AbortSignal) {
    const { data: { data } } = await getPlanningSpace(signal);
    if (data.status !== 'AVAILABLE') throw new Error('规划空间不可用。');
    return data.database.path;
  }

  async function requireSameSpace(space: string) {
    if (await readSpace() !== space) throw new Error('规划空间已更换。请关闭后重新预览。');
  }

  async function readTarget(target: DeletionTarget, signal?: AbortSignal) {
    if (target.kind === 'task') return (await request<TaskDetail>(path(target), { signal })).data.data.task;
    const detail = (await request<GoalDetail>('/api/goals/' + encodeURIComponent(goalId ?? target.id), { signal })).data.data;
    if (target.kind === 'goal') return detail.goal;
    return target.kind === 'phase'
      ? detail.phases.find(phase => phase.phaseId === target.id)
      : detail.milestones.find(milestone => milestone.milestoneId === target.id);
  }

  async function observe(target: DeletionTarget, prepared: Awaited<ReturnType<typeof preview>>) {
    await requireSameSpace(prepared.space);
    const readMissing = async <T>(read: () => Promise<T>) => {
      try {
        return { value: await read(), deleted: false };
      } catch (error) {
        if (error instanceof ProblemError && (error.status === 404 || error.status === 410)) {
          return { value: undefined, deleted: error.status === 410 };
        }
        throw error;
      }
    };
    const historyType = target.kind === 'task' ? 'TASK' : 'GOAL';
    const historyId = goalId ?? target.id;
    const [detail, history] = await Promise.all([
      readMissing(() => readTarget(target)),
      readMissing(() => readEntityHistory(historyType, historyId)),
    ]);
    const recorded = detail.deleted || (history.deleted && historyId === target.id)
      || history.value?.items.some(item => item.deletion === 'PERMANENT' && item.subject.id === target.id);
    const status = detail.value ? '当前仍可读取对象（版本 ' + detail.value.version + '）。'
      : recorded ? '该对象已有删除记录。' : '当前查询未找到对象或其删除记录。';

    let related = '';
    if (target.kind === 'goal' && !detail.value) {
      const shared = prepared.result.sharedTaskAttributions ?? [];
      const ruleIds = new Set([...prepared.result.rulesToDisable ?? [], ...prepared.result.rulesWithReducedScope ?? []]
        .map(row => row.id));
      const removed = new Set([target.id, ...[prepared.result.phases, prepared.result.milestones,
        prepared.result.exclusiveTasksToDelete].flatMap(items => items?.map(row => row.id) ?? [])]);
      const [tasks, rules, decisions] = await Promise.all([
        Promise.all(shared.map(row => readMissing(() => request<TaskDetail>('/api/tasks/' + row.task.id)))),
        request<RuleList>('/api/rules?includeDisabled=true'),
        request<DecisionList>('/api/decisions'),
      ]);
      const verifiedTasks = tasks.filter((row, index) => {
        const detail = row.value?.data.data;
        if (!detail) return false;
        const expected = new Set(shared[index]!.remainingGoals.map(goal => goal.id));
        return detail.attributions.length === expected.size && detail.attributions.every(path => expected.has(path.goal.id));
      }).length;
      const remainingRules = rules.data.data.items.filter(rule => ruleIds.has(rule.ruleId)
        && rule.scope.goals.some(row => row.goal.id === target.id)).length;
      const remainingDecisions = decisions.data.data.items.filter(decision =>
        decision.links.some(link => removed.has(link.id))).length;
      related = '共享任务当前归属与预览匹配 ' + verifiedTasks + '/' + shared.length
        + ' 项，仍引用此目标的受影响规则 ' + remainingRules + ' 项，仍引用预览删除对象的决策 ' + remainingDecisions + ' 项。';
    }
    await requireSameSpace(prepared.space);
    return { present: Boolean(detail.value), message: status + related + '原请求结果仍待核实。' };
  }

  async function remove(target: DeletionTarget, version: number, basis: string, space: string) {
    await requireSameSpace(space);
    const parameters = new URLSearchParams({ baseVersion: String(version), previewBasis: basis });
    await request<null>(path(target) + '?' + parameters, { method: 'DELETE' });
  }

  return { preview, remove, observe };
}
