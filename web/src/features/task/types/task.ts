import type { TaskBase, TaskDetailBase, TaskListBase, TaskPlanningScope, TaskStatus as SharedTaskStatus } from '../../../../../local/src/protocol/task.js';
import type { HistoryEntry } from '../../audit/types/history';
import type { ReviewSequence } from '../../repetition/types/repetition';
import type { TaskAttributionProposal } from './attribution-correction';
import type { DueHint, Priority, GoalStatus, phaseStatuses, milestoneStatuses } from '../../goal/types/goal';
import type { TimeRange } from '../../../types/business-time';
import type { ExecutionSegmentVO, ExecutionStatus, QuickFeedbackVO, UnplannedActivityVO } from '../../execution/types/execution';
import type { ActivityTagRefVO } from '../../schedule/types/schedule';

export const taskStatuses = { TODO: '待办', PAUSED: '已暂停', COMPLETED: '已完成', CANCELLED: '已取消' } as const;
export const taskDeadlines = { OVERDUE: '已逾期', DUE_WITHIN_7_DAYS: '7 天内到期', NONE: '无期限', RANGE: '自定义区间' } as const;
export const startedOptions = { STARTED: '已开始', NOT_STARTED: '未开始' } as const;
export const taskSorts = {
  DUE_DATE: '期限（近到远）', PRIORITY: '优先级（高到低）', LAST_EXECUTED: '最近执行（新到旧）',
  UPDATED_AT: '最近更新（新到旧）', NAME: '名称',
} as const;

export type TaskStatus = SharedTaskStatus;
export type TaskDeadline = keyof typeof taskDeadlines;
export type TaskSort = keyof typeof taskSorts;
export type Started = keyof typeof startedOptions;

export interface TaskSearch {
  q?: string;
  goalIds?: string;
  includeIndependent?: true;
  activityTagIds?: string;
  priority?: string;
  deadline?: TaskDeadline;
  deadlineFrom?: string;
  deadlineTo?: string;
  status?: string;
  started?: Started;
  includeArchived?: true;
  sort?: TaskSort;
}

export interface TaskListSearch extends TaskSearch {
  direction?: 'desc';
  includeUntagged?: true;
  includeScope?: true;
}

type Ref = { id: string; name: string };
type Attribution = { goal: Ref; phase: Ref | null; milestone: Ref | null };

export const notSchedulableReasons = {
  TASK_PAUSED: '任务已暂停',
  TASK_CANCELLED: '任务已取消',
  TASK_COMPLETED: '任务已完成',
  ANCESTOR_PAUSED_OR_CANCELLED: '上级任务已暂停或已取消',
  NO_ACTIVE_ATTRIBUTION_PATH: '没有完整有效的目标归属路径',
  DEPENDENCY_UNMET: '前置任务尚未完成',
  REVIEW_NOT_SCHEDULABLE: '复习不可排程',
} as const;

export type TaskUnmetPredecessor = Ref & {
  type: 'TASK';
  deleted: boolean;
  status: Exclude<TaskStatus, 'COMPLETED'>;
};

type TaskSummary = TaskListBase['items'][number];

export interface TaskListItem extends TaskSummary {
  parent: Ref | null;
  archived: boolean;
  started: boolean;
  attributions: Attribution[];
  scope?: TaskPlanningScope;
  activityTag: ActivityTagRefVO | null;
  dueDate: string | null;
  dueHint?: DueHint;
  ownActualSeconds: number | null;
  liveActualSeconds?: number;
  timerPaused?: boolean;
  estimatedMinutes: number | null;
  notSchedulableReasons: (keyof typeof notSchedulableReasons)[];
  unmetPredecessors?: TaskUnmetPredecessor[];
  hasPendingChange: boolean;
  lastExecutedAt: string | null;
  updatedAt: string;
}

export interface TaskList extends Omit<TaskListBase, 'items'> {
  items: TaskListItem[];
}

export interface RootTaskInput {
  name: string;
  attributions: { goalId: string }[];
  activityTagId?: string;
  priority: Priority;
  dueDate?: string;
  estimatedMinutes?: number;
  completionCriteria?: string;
  executionScope?: string;
}

export const taskTransitionLabels = {
  PAUSE: '暂停任务', RESUME: '恢复任务', CANCEL: '取消任务', RESTORE: '恢复任务',
} as const;
export type TaskTransition = keyof typeof taskTransitionLabels;
type TaskAction = TaskTransition | 'UPDATE_DETAILS' | 'COMPLETE' | 'UNDO_COMPLETION' | 'ARCHIVE' | 'UNARCHIVE' | 'DELETE' | 'CORRECT_ATTRIBUTION';
export type TaskField = 'NAME' | 'ACTIVITY_TAG' | 'DESCRIPTION' | 'PRIORITY' | 'DUE_DATE' | 'ESTIMATED_MINUTES'
  | 'COMPLETION_CRITERIA' | 'EXECUTION_SCOPE' | 'WAITING_FOR' | 'MATERIALS' | 'STEPS' | 'NEEDS_REVIEW';

export interface TaskView extends TaskBase {
  activityTag: ActivityTagRefVO | null;
  completionCriteria: string | null;
  executionScope: string | null;
  waitingFor?: string;
  materials: string | null;
  steps: string | null;
  archivedAt: string | null;
  completedAt: string | null;
  completedBusinessDate: string | null;
  parent: Ref | null;
  root: Ref | null;
  dueHint?: DueHint;
  lockedFields: TaskField[];
  allowedActions: TaskAction[];
  blockedActions: { action: TaskAction; reason: 'HAS_BUSINESS_HISTORY' | 'HAS_PENDING_CHANGE' }[];
}

type RecentExecutionDay = TaskDetailBase['recentExecutionDays'][number];

export interface TaskExecutionEntry extends Omit<RecentExecutionDay['entries'][number], 'segments'> {
  plannedTimeRange: TimeRange | null;
  executionStatus: ExecutionStatus | null;
  estimatedProgress: number | null;
  segments: ExecutionSegmentVO[];
  quickFeedback: QuickFeedbackVO[];
  executionPosition: string | null;
  issue: string | null;
  disposition: NonNullable<UnplannedActivityVO['disposition']> | null;
  note: string | null;
  reviewRound: number | null;
  reviewPassConfirmedAt: string | null;
}

export interface TaskExecutionDay extends Omit<RecentExecutionDay, 'entries'> {
  entries: TaskExecutionEntry[];
}

type Relation = { task: Ref; status: TaskStatus };
export type TaskPredecessor = Relation & {
  satisfied: boolean;
  cancelled: boolean;
  unmetReason?: { text: string; recordedAt: string };
};
export interface TaskExecutionHistoryPage {
  items: TaskExecutionDay[];
  total: number;
  nextCursor: string | null;
}

export interface TaskDetail extends Omit<TaskDetailBase, 'task' | 'attributions' | 'investment' | 'recentExecutionDays'> {
  task: TaskView;
  subtasks: (Relation & { ownActualSeconds: number | null })[];
  subtaskCounts: { done: number; total: number };
  predecessors: TaskPredecessor[];
  successors: Relation[];
  attributions: (Attribution & { goalStatus: GoalStatus; phaseStatus: keyof typeof phaseStatuses | null; milestoneStatus: keyof typeof milestoneStatuses | null; pathValid: boolean })[];
  inheritedFromRoot: boolean;
  schedulability: {
    result: 'SCHEDULABLE' | 'REVIEW_SCHEDULABLE' | 'NOT_PARTICIPATING' | 'NOT_SCHEDULABLE';
    reasons: (keyof typeof notSchedulableReasons)[];
  };
  investment: TaskDetailBase['investment'] & {
    estimatedMinutes: number | null;
  };
  review: { needsReview: boolean; locked: boolean; sequences: ReviewSequence[] };
  recentExecutionDays: TaskExecutionDay[];
  pendingChanges: TaskAttributionProposal[];
  recentHistory: HistoryEntry[];
}

export interface TaskCompletionPreview {
  previewBasis: string;
  task: Ref;
  completionCriteria: string | null;
  incompleteDescendants: Ref[];
  lockedFields: TaskField[];
  completionBusinessDate: string;
  reviewSequenceWillStart: boolean;
  firstReviewDueDate: string | null;
}

export interface TaskCompletionUndoPreview {
  previewBasis: string;
  reviewSequenceToVoid: Ref | null;
  passedRoundCount: number;
  successorsBecomingUnmet: Ref[];
  evidenceBecomingInvalid: Ref[];
}

export interface TaskCompletionResult {
  task: TaskView;
  taskId: string;
  taskVersion: number;
  completedAt: string;
  completedBusinessDate: string;
  reviewSequenceStarted: boolean;
  reviewSequenceId: string | null;
}
