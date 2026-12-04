import type {
  GoalBase, GoalListBase, GoalPriority, GoalProgress, GoalStatus as SharedGoalStatus,
  MilestoneBase, OutcomeConditionBase, PhaseBase,
} from '../../../../../local/src/protocol/goal.js';
export type { DueHint, EvidenceSummary, ProgressRatio } from '../../../../../local/src/protocol/goal.js';
import type { HistoryEntry } from '../../audit/types/history';
import type { TaskUnmetPredecessor } from '../../task/types/task';
import type { GoalPendingChange } from './pending-changes';

export const goalStatuses = {
  ACTIVE: '进行中', PAUSED: '已暂停', COMPLETED: '已完成', CANCELLED: '已取消',
} as const;

export const goalNatures = { OUTCOME: '结果型', ONGOING: '持续型' } as const;

export const priorities = { HIGH: '高', MEDIUM: '中', LOW: '低' } as const;
export const deadlines = { OVERDUE: '已逾期', DUE_WITHIN_7_DAYS: '7 天内到期', NONE: '无截止', RANGE: '自定义区间' } as const;
export const sorts = {
  DEADLINE: '截止日期', PRIORITY: '优先级', CREATED_AT: '创建时间', INVESTMENT: '累计投入', NAME: '名称',
} as const;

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

export type GoalStatus = SharedGoalStatus;
export type Priority = GoalPriority;
export type Deadline = keyof typeof deadlines;
export type GoalSort = keyof typeof sorts;
export type GoalSortDirection = 'asc' | 'desc';

export const defaultGoalSort: GoalSort = 'DEADLINE';
export const goalSortDirections: Record<GoalSort, { default: GoalSortDirection; asc: string; desc: string }> = {
  DEADLINE: { default: 'asc', asc: '近到远', desc: '远到近' },
  PRIORITY: { default: 'desc', asc: '低到高', desc: '高到低' },
  CREATED_AT: { default: 'desc', asc: '旧到新', desc: '新到旧' },
  INVESTMENT: { default: 'desc', asc: '低到高', desc: '高到低' },
  NAME: { default: 'asc', asc: '正序', desc: '逆序' },
};

export interface GoalSearch {
  q?: string;
  status?: string;
  priority?: string;
  deadline?: Deadline;
  deadlineFrom?: string;
  deadlineTo?: string;
  includeArchived?: true;
  sort?: GoalSort;
  direction?: GoalSortDirection;
}

export interface GoalListItem extends Omit<GoalListBase['items'][number], 'createdAt'> {
  createdAt: string;
  dependencyBlockers?: { task: { id: string; name: string }; unmetPredecessors: TaskUnmetPredecessor[] }[];
}

export interface GoalList extends Omit<GoalListBase, 'items'> {
  items: GoalListItem[];
}

export interface Reference {
  id: string;
  name: string | null;
}

type EvidenceBase = NonNullable<OutcomeConditionBase['evidence']>;

export interface OutcomeCondition extends Omit<OutcomeConditionBase, 'referencedMilestone' | 'evidence' | 'allowedActions' | 'blockedActions'> {
  referencedMilestone: Reference | null;
  evidence: (Omit<EvidenceBase, 'evidenceId' | 'recordedAt' | 'task'> & { task: Reference | null }) | null;
  allowedActions: ('RECORD_EVIDENCE' | 'WITHDRAW_EVIDENCE')[];
}

export const phaseStatuses = { NOT_STARTED: '未开始', IN_PROGRESS: '进行中', COMPLETED: '已完成', CANCELLED: '已取消' } as const;
export const milestoneStatuses = { NOT_ACHIEVED: '未达成', PAUSED: '已暂停', ACHIEVED: '已达成', CANCELLED: '已取消' } as const;

export interface Phase extends Omit<PhaseBase, 'completedAt' | 'skipped' | 'displayOrder' | 'exitConditions'> {
  exitConditions: OutcomeCondition[];
}

export interface Milestone extends Omit<MilestoneBase, 'conditions' | 'blockedActions'> {
  conditions: OutcomeCondition[];
  blockedActions: (MilestoneBase['blockedActions'][number] & { missingCount?: number })[];
}

export interface GoalHeader extends Omit<GoalBase, 'blockedActions'> {
  blockedActions?: GoalBase['blockedActions'];
}

export interface GoalImpact {
  openMilestoneCount: number;
  todoTaskCount: number;
}

export interface GoalUpdateResult {
  goal: GoalHeader;
  impact?: GoalImpact;
}

export interface GoalDetail {
  goal: GoalHeader;
  pendingChanges: GoalPendingChange[];
  phases: Phase[];
  milestones: Milestone[];
  progress: Omit<GoalProgress, 'month'>;
  recentHistory: HistoryEntry[];
}
