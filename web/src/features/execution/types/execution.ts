import type { TimeRange } from '../../../types/business-time';
import type { DependencyLock, TaskPredecessor } from '../../task/types/task';
import type { ReviewRoundVO, TaskRefVO } from '../../dayplan/types/dayplan';
import type { ActivityTagRefVO } from '../../schedule/types/schedule';

export type ExecutionStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'INCOMPLETE';
export type QuickFeedbackKind = 'TIME_SHORT' | 'TIME_LONG' | 'NOT_NOW';
export type ExecutionFact = 'STATUS' | 'SEGMENT' | 'QUICK_FEEDBACK' | 'NOTE' | 'ESTIMATED_PROGRESS' | 'EXECUTION_POSITION' | 'ISSUE' | 'DISPOSITION';
export type VersionedActionDTO = { baseVersion: number };
export type CreateScheduleActivityDTO = { activityTagId: string; timeRange: TimeRange };
export type UpdateExecutionStatusDTO = { baseVersion: number; status: ExecutionStatus; stopRunningSegmentId?: string };

export interface DispositionVO { kind: 'CONTINUE' | 'DEFER' | 'PAUSE' | 'CANCEL'; notBeforeDate: string | null }
export interface ExecutionSegmentVO {
  segmentId: string; version: number; ownerType: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY'; ownerId: string; ownerName: string;
  businessDate: string; ownerBusinessDate?: string; startedAt: string; endedAt: string | null;
  state: 'RUNNING' | 'ENDED'; voided: boolean; voidSource: 'SELF' | 'ACTIVITY' | null;
}
export interface ExecutionStatusCountsVO { notStarted: number; inProgress: number; completed: number; incomplete: number; total: number; lifeItemCount: number }
interface ExecutionDetailsVO {
  version: number; estimatedProgress: number | null; executionPosition: string | null; issue: string | null;
  note?: { text: string; voided: boolean }; disposition?: DispositionVO;
  segments: ExecutionSegmentVO[]; actualSeconds: number | null; timerPaused?: boolean;
}
export interface QuickFeedbackVO {
  quickFeedbackId: string; planItemId?: string; unplannedActivityId?: string; version: number;
  kind: QuickFeedbackKind; reasonableMinutes: number | null; reconsiderDate: string | null; voided: boolean;
}
export interface PlanItemExecutionVO extends ExecutionDetailsVO { status: ExecutionStatus; quickFeedback: QuickFeedbackVO[] }

type UnplannedActivityAction = 'EDIT' | 'EDIT_DISPOSITION' | 'START_TIMER' | 'STOP_TIMER' | 'ADD_SEGMENT'
  | 'VOID' | 'RESTORE' | 'DELETE' | 'COMPLETE_TASK' | 'CONFIRM_REVIEW_PASS' | 'UNDO_REVIEW_PASS';

export interface UnplannedActivityVO extends ExecutionDetailsVO {
  executionResult?: 'COMPLETED' | 'INCOMPLETE'; quickFeedback: QuickFeedbackVO[]; unplannedActivityId: string;
  businessDate: string; name: string; activityTag: ActivityTagRefVO; scheduleTimeRange?: TimeRange;
  task?: TaskRefVO; review?: ReviewRoundVO; voided: boolean; allowedActions: UnplannedActivityAction[];
  executionDependencies?: TaskPredecessor[]; dependencyLock?: DependencyLock;
  blockedActions: {
    action: UnplannedActivityAction;
    reason: 'NOT_LINKED_TO_TASK' | 'CARRIES_REVIEW_PASS' | 'NOT_VOIDED' | 'TIMER_RUNNING' | 'LATER_ROUND_PASSED' | 'EXECUTION_DEPENDENCY_UNMET' | 'TASK_DELETED';
  }[];
}
export interface UnplannedActivityDeletionPreviewVO {
  unplannedActivityId: string; deletable: boolean; blockedReasons: ('NOT_VOIDED' | 'TIMER_RUNNING' | 'CARRIES_REVIEW_PASS')[];
  segmentCount: number; dispositionCount: number; revokedReviewPassCount: number;
}
export const statusLabels: Record<ExecutionStatus, string> = {
  NOT_STARTED: '未开始', IN_PROGRESS: '进行中', COMPLETED: '已完成', INCOMPLETE: '未完成',
};
export const quickFeedbackLabels: Record<QuickFeedbackKind, string> = {
  TIME_SHORT: '时间不够', TIME_LONG: '时间太长', NOT_NOW: '暂时不想做',
};
