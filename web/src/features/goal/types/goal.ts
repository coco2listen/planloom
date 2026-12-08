import type { TaskUnmetPredecessor, UnmetPredecessorGoal, UnmetPredecessorPhase } from '../../task/types/task';

export const goalStatuses = { ACTIVE: '进行中', PAUSED: '已暂停', COMPLETED: '已完成', CANCELLED: '已取消' } as const;
export const goalNatures = { OUTCOME: '结果型', ONGOING: '持续型' } as const;
export const priorities = { HIGH: '高', MEDIUM: '中', LOW: '低' } as const;
export const deadlines = { OVERDUE: '已逾期', DUE_WITHIN_7_DAYS: '7 天内到期', NONE: '无截止', RANGE: '自定义区间' } as const;
export const sorts = { DEADLINE: '截止日期', PRIORITY: '优先级', CREATED_AT: '创建时间', INVESTMENT: '累计投入', NAME: '名称' } as const;
export const phaseStatuses = { NOT_STARTED: '未开始', IN_PROGRESS: '进行中', COMPLETED: '已完成', CANCELLED: '已取消' } as const;

export function distinctGoalLabels(names: Map<string, string>, reserved: readonly string[] = []) {
  const counts = new Map(reserved.map(name => [name, 1]));
  for (const name of names.values()) counts.set(name, (counts.get(name) ?? 0) + 1);
  const seen = new Map<string, number>();
  return new Map(Array.from(names, ([id, name]) => {
    if (counts.get(name) === 1) return [id, name];
    const index = (seen.get(name) ?? 0) + 1;
    seen.set(name, index);
    return [id, `${name}（目标 ${index}）`];
  }));
}

export type GoalStatus = keyof typeof goalStatuses;
export type Priority = keyof typeof priorities;
export type Deadline = keyof typeof deadlines;
export type GoalSort = keyof typeof sorts;
export type GoalSortDirection = 'asc' | 'desc';
export type GoalTransition = 'PAUSE' | 'RESUME' | 'CANCEL' | 'ARCHIVE' | 'UNARCHIVE';
export type DueHint = { kind: 'DUE_TODAY' | 'OVERDUE' | 'DAYS_LEFT'; days: number };
export type ProgressRatio = { done: number; total: number };

export const defaultGoalSort: GoalSort = 'DEADLINE';
export const goalSortDirections: Record<GoalSort, { default: GoalSortDirection; asc: string; desc: string }> = {
  DEADLINE: { default: 'asc', asc: '近到远', desc: '远到近' },
  PRIORITY: { default: 'desc', asc: '低到高', desc: '高到低' },
  CREATED_AT: { default: 'desc', asc: '旧到新', desc: '新到旧' },
  INVESTMENT: { default: 'desc', asc: '低到高', desc: '高到低' },
  NAME: { default: 'asc', asc: '正序', desc: '逆序' },
};

export interface GoalSearch {
  q?: string; status?: string; priority?: string; deadline?: Deadline; deadlineFrom?: string; deadlineTo?: string;
  includeArchived?: true; sort?: GoalSort; direction?: GoalSortDirection;
}

export interface GoalListItem {
  goalId: string; name: string; description: string | null; status: GoalStatus; archived: boolean;
  priority: Priority; nature: keyof typeof goalNatures | null; recentFocus: boolean; deadlineDate: string | null;
  deadlineHint?: DueHint; phases: ProgressRatio; tasks: ProgressRatio; totalInvestmentSeconds: number | null;
  monthInvestmentSeconds: number | null; createdAt: string; updatedAt: string;
  predecessorGoalIds: string[]; successorGoalIds: string[];
  unmetPredecessorGoals: UnmetPredecessorGoal[]; dependencyLocked: boolean;
  dependencyBlockers?: GoalTaskDependency[];
}
type GoalTaskDependency = {
  task: { id: string; name: string };
  unmetPredecessors: TaskUnmetPredecessor[];
  unmetPredecessorPhases: UnmetPredecessorPhase[];
  unmetPredecessorGoals: UnmetPredecessorGoal[];
}
export interface GoalList { items: GoalListItem[]; total: number }

export interface Phase {
  phaseId: string; name: string; description: string | null; status: keyof typeof phaseStatuses;
  expectedDate: string | null; displayOrder: number; predecessorPhaseIds: string[]; successorPhaseIds: string[];
  unmetPredecessorPhases: UnmetPredecessorPhase[]; unmetPredecessorGoals: UnmetPredecessorGoal[];
  tasks: ProgressRatio; allowedActions: ('UPDATE_INFO' | 'DELETE')[];
  blockedActions: { action: 'UPDATE_INFO' | 'DELETE'; reason: 'HAS_TASKS' | 'GOAL_CANCELLED' }[];
}

export interface GoalHeader extends Pick<GoalListItem,
  'goalId' | 'name' | 'description' | 'status' | 'priority' | 'nature' | 'recentFocus' | 'deadlineDate' | 'deadlineHint'
  | 'predecessorGoalIds' | 'successorGoalIds' | 'unmetPredecessorGoals' | 'dependencyLocked'> {
  predecessorGoals: UnmetPredecessorGoal[]; successorGoals: UnmetPredecessorGoal[];
  dependencyBlockers: GoalTaskDependency[];
  archivedAt: string | null; currentLevel: string | null; expectedOutcome: string | null;
  completionCriteria: string | null; resourceLimits: string | null; progressNote: string | null;
  allowedActions: (GoalTransition | 'UPDATE' | 'DELETE')[]; blockedActions: { action: 'DELETE'; reason: 'HAS_TASKS' }[];
}

export interface GoalDetail {
  goal: GoalHeader; phases: Phase[];
  progress: {
    phaseCounts: { notStarted: number; inProgress: number; completed: number; cancelled: number };
    tasks: ProgressRatio; totalInvestmentSeconds: number | null; monthInvestmentSeconds: number | null; month: string;
  };
}
