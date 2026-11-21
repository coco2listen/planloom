import type { PendingChangeStatus } from '../../pendingchange/types/pending-change';
import type { GoalPendingChange } from './pending-changes';

export const goalStatuses = {
  ACTIVE: '进行中', PAUSED: '已暂停', COMPLETED: '已完成', CANCELLED: '已取消',
} as const;

export const priorities = { HIGH: '高', MEDIUM: '中', LOW: '低' } as const;
export const deadlines = { OVERDUE: '已逾期', DUE_WITHIN_7_DAYS: '7 天内到期', NONE: '无截止', RANGE: '自定义区间' } as const;
export const sorts = {
  PRIORITY: '优先级（高到低）', DEADLINE: '截止（近到远）', UPDATED_AT: '最近更新（新到旧）',
  INVESTMENT: '累计投入（高到低）', NAME: '名称',
} as const;

export type GoalStatus = keyof typeof goalStatuses;
export type Priority = keyof typeof priorities;
export type Deadline = keyof typeof deadlines;
export type GoalSort = keyof typeof sorts;

export interface GoalSearch {
  q?: string;
  status?: string;
  priority?: string;
  deadline?: Deadline;
  deadlineFrom?: string;
  deadlineTo?: string;
  includeArchived?: true;
  sort?: GoalSort;
}

export interface DueHint {
  kind: 'OVERDUE' | 'DUE_TODAY' | 'DAYS_LEFT';
  days: number;
}

export interface ProgressRatio {
  done: number;
  total: number;
}

export interface GoalListItem {
  goalId: string;
  name: string;
  description: string | null;
  status: GoalStatus;
  archived: boolean;
  hasPendingChange: boolean;
  priority: Priority;
  deadlineDate: string | null;
  deadlineHint?: DueHint;
  milestones: ProgressRatio;
  tasks: ProgressRatio;
  totalInvestmentSeconds: number | null;
  monthInvestmentSeconds: number | null;
  updatedAt: string;
}

export interface GoalList {
  items: GoalListItem[];
  total: number;
}

export interface Reference {
  id: string;
  name: string | null;
}

export interface OutcomeCondition {
  conditionId: string;
  version: number;
  content: string;
  referencedMilestone: Reference | null;
  evidence: {
    content: string;
    linkUrl: string | null;
    localPath: string | null;
    valid: boolean;
    invalidReason: 'TASK_NOT_COMPLETED' | null;
    task: Reference | null;
  } | null;
  allowedActions: ('RECORD_EVIDENCE' | 'WITHDRAW_EVIDENCE')[];
}

export interface EvidenceSummary {
  total: number;
  withEvidence: number;
  valid: number;
}

export const phaseStatuses = { NOT_STARTED: '未开始', IN_PROGRESS: '进行中', COMPLETED: '已完成', CANCELLED: '已取消' } as const;
export const milestoneStatuses = { NOT_ACHIEVED: '未达成', PAUSED: '已暂停', ACHIEVED: '已达成', CANCELLED: '已取消' } as const;

export interface Phase {
  phaseId: string;
  version: number;
  allowedActions: string[];
  name: string;
  description: string | null;
  status: keyof typeof phaseStatuses;
  blockedActions: { action: string; reason: string }[];
  predecessorPhaseIds: string[];
  successorPhaseIds: string[];
  exitConditions: OutcomeCondition[];
  evidenceSummary: EvidenceSummary;
  milestoneIds: string[];
}

export interface Milestone {
  milestoneId: string;
  version: number;
  allowedActions: string[];
  name: string;
  description: string | null;
  phaseId: string | null;
  expectedDate: string | null;
  achievedAt: string | null;
  status: keyof typeof milestoneStatuses;
  conditions: OutcomeCondition[];
  blockedActions: { action: string; reason: string; missingCount?: number }[];
  evidenceSummary: EvidenceSummary;
  linkedTaskCount: number;
  evidenceModifiedAfterAchievement: boolean;
  evidenceProblem: boolean;
}

export interface GoalHeader {
  goalId: string;
  statusChangedAt: string | null;
  version: number;
  allowedActions: string[];
  name: string;
  status: GoalStatus;
  priority: Priority;
  description: string | null;
  currentLevel: string | null;
  expectedOutcome: string | null;
  completionCriteria: string | null;
  resourceLimits: string | null;
  deadlineDate: string | null;
  deadlineHint?: DueHint;
  archivedAt: string | null;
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
  progress: {
    phaseCounts: { notStarted: number; inProgress: number; completed: number; cancelled: number };
    milestoneCounts: { notAchieved: number; paused: number; achieved: number; cancelled: number };
    tasks: ProgressRatio;
    totalInvestmentSeconds: number | null;
    monthInvestmentSeconds: number | null;
  };
  recentHistory: {
    operationId: string;
    operationType: string;
    occurredAt: string;
    channel: string;
    subject: Reference & { deleted: boolean };
    viaPendingChange: { pendingChangeId: string; changeType: string } | null;
    proposal: { pendingChangeId: string; changeType: string; status: PendingChangeStatus } | null;
  }[];
}
