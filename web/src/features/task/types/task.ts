import type { DueHint, Priority } from '../../goal/types/goal';
import type { ActivityTagRefVO } from '../../schedule/types/schedule';

export const taskStatuses = { TODO: '待办', PAUSED: '已暂停', COMPLETED: '已完成', CANCELLED: '已取消' } as const;
export const taskDeadlines = { OVERDUE: '已逾期', DUE_WITHIN_7_DAYS: '7 天内到期', NONE: '无期限', RANGE: '自定义区间' } as const;
export const startedOptions = { STARTED: '已开始', NOT_STARTED: '未开始' } as const;
export const taskSorts = {
  DUE_DATE: '期限（近到远）', PRIORITY: '优先级（高到低）', LAST_EXECUTED: '最近执行（新到旧）',
  UPDATED_AT: '最近更新（新到旧）', NAME: '名称',
} as const;

export type TaskStatus = keyof typeof taskStatuses;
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

type Ref = { id: string; name: string };
type Attribution = { goal: Ref; phase: Ref | null; milestone: Ref | null };

export const notSchedulableReasons = {
  TASK_PAUSED: '任务已暂停',
  TASK_CANCELLED: '任务已取消',
  TASK_COMPLETED: '任务已完成',
  ANCESTOR_PAUSED_OR_CANCELLED: '上级任务已暂停或已取消',
  NO_ACTIVE_ATTRIBUTION_PATH: '没有完整有效的目标归属路径',
  REVIEW_NOT_SCHEDULABLE: '复习不可排程',
} as const;

export interface TaskListItem {
  taskId: string;
  name: string;
  parent: Ref | null;
  status: TaskStatus;
  archived: boolean;
  started: boolean;
  attributions: Attribution[];
  activityTag: ActivityTagRefVO | null;
  priority: Priority;
  dueDate: string | null;
  dueHint?: DueHint;
  ownActualSeconds: number | null;
  estimatedMinutes: number | null;
  notSchedulableReasons: (keyof typeof notSchedulableReasons)[];
  hasPendingChange: boolean;
  lastExecutedAt: string | null;
  updatedAt: string;
}

export interface TaskList {
  items: TaskListItem[];
  total: number;
}

export interface IndependentTaskInput {
  name: string;
  activityTagId?: string;
  priority: Priority;
  dueDate?: string;
  estimatedMinutes?: number;
  completionCriteria?: string;
}
