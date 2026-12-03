import type { z } from 'zod';
import type { LastChange } from '../../../types/api';
import type { TimeRange } from '../../../types/business-time';
import type { TaskPredecessor } from '../../task/types/task';
import type { ResidualTextMatch } from '../../goal/api/route-deletion';
import type { ReviewRoundVO, TaskRefVO } from '../../dayplan/types/dayplan';
import type { ActivityTagRefVO } from '../../schedule/types/schedule';
import type {
  createPlanItemSegmentSchema, createUnplannedActivitySchema, createUnplannedActivitySegmentSchema,
  executionStatusSchema, startPlanItemTimerSchema, startUnplannedActivityTimerSchema, stopTimerSchema,
  updateExecutionSegmentSchema, updateExecutionStatusSchema, updatePlanItemExecutionSchema,
  updateUnplannedActivitySchema, versionedActionSchema,
} from '../api/validation';

export type CreatePlanItemSegmentDTO = z.output<typeof createPlanItemSegmentSchema>;
export type CreateUnplannedActivityDTO = z.output<typeof createUnplannedActivitySchema>;
export type CreateScheduleActivityDTO = { activityTagId: string; timeRange: TimeRange };
export type CreateUnplannedActivitySegmentDTO = z.output<typeof createUnplannedActivitySegmentSchema>;
export type ExecutionStatus = z.output<typeof executionStatusSchema>;
export type StartPlanItemTimerDTO = z.output<typeof startPlanItemTimerSchema>;
export type StartUnplannedActivityTimerDTO = z.output<typeof startUnplannedActivityTimerSchema>;
export type StopTimerDTO = z.output<typeof stopTimerSchema>;
export type UpdateExecutionSegmentDTO = z.output<typeof updateExecutionSegmentSchema>;
export type UpdateExecutionStatusDTO = z.output<typeof updateExecutionStatusSchema>;
export type UpdatePlanItemExecutionDTO = z.output<typeof updatePlanItemExecutionSchema>;
export type UpdateUnplannedActivityDTO = z.output<typeof updateUnplannedActivitySchema>;
export type VersionedActionDTO = z.output<typeof versionedActionSchema>;

export type ExecutionFact = 'STATUS' | 'SEGMENT' | 'QUICK_FEEDBACK' | 'NOTE' | 'ESTIMATED_PROGRESS'
  | 'EXECUTION_POSITION' | 'ISSUE' | 'DISPOSITION';

export interface ExecutionSegmentVO {
  segmentId: string;
  version: number;
  ownerType: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY';
  ownerId: string;
  ownerName: string;
  businessDate: string;
  ownerBusinessDate?: string;
  startedAt: string;
  endedAt: string | null;
  state: 'RUNNING' | 'ENDED';
  voided: boolean;
  voidSource: 'SELF' | 'ACTIVITY' | null;
}

export interface ExecutionStatusCountsVO {
  notStarted: number;
  inProgress: number;
  completed: number;
  incomplete: number;
  total: number;
  lifeItemCount: number;
}

export interface DispositionVO {
  kind: 'CONTINUE' | 'DEFER' | 'PAUSE' | 'CANCEL';
  notBeforeDate: string | null;
}

interface ExecutionDetailsVO {
  version: number;
  estimatedProgress: number | null;
  executionPosition: string | null;
  issue: string | null;
  note?: { text: string; voided: boolean };
  disposition?: DispositionVO;
  dispositionChange?: LastChange;
  segments: ExecutionSegmentVO[];
  actualSeconds: number | null;
  timerPaused?: boolean;
}

export type QuickFeedbackKind = 'TIME_SHORT' | 'TIME_LONG' | 'NOT_NOW';

export interface QuickFeedbackVO {
  quickFeedbackId: string;
  planItemId: string;
  version: number;
  kind: QuickFeedbackKind;
  reasonableMinutes: number | null;
  reconsiderDate: string | null;
  voided: boolean;
}

export interface PlanItemExecutionVO extends ExecutionDetailsVO {
  status: ExecutionStatus;
  quickFeedback: QuickFeedbackVO[];
}

type UnplannedActivityAction = 'EDIT' | 'EDIT_DISPOSITION' | 'START_TIMER' | 'STOP_TIMER' | 'ADD_SEGMENT'
  | 'VOID' | 'RESTORE' | 'DELETE' | 'COMPLETE_TASK' | 'CONFIRM_REVIEW_PASS' | 'UNDO_REVIEW_PASS';

export interface UnplannedActivityVO extends ExecutionDetailsVO {
  executionResult?: 'COMPLETED' | 'INCOMPLETE';
  unplannedActivityId: string;
  businessDate: string;
  name: string;
  activityTag: ActivityTagRefVO;
  scheduleTimeRange?: TimeRange;
  task?: TaskRefVO;
  review?: ReviewRoundVO;
  voided: boolean;
  allowedActions: UnplannedActivityAction[];
  executionDependencies?: TaskPredecessor[];
  blockedActions: {
    action: UnplannedActivityAction;
    reason: 'NOT_LINKED_TO_TASK' | 'CARRIES_REVIEW_PASS' | 'NOT_VOIDED' | 'TIMER_RUNNING' | 'LATER_ROUND_PASSED' | 'EXECUTION_DEPENDENCY_UNMET' | 'TASK_DELETED';
  }[];
}

export interface UnplannedActivityDeletionPreviewVO {
  unplannedActivityId: string;
  previewBasis: string;
  deletable: boolean;
  blockedReasons: ('NOT_VOIDED' | 'TIMER_RUNNING' | 'CARRIES_REVIEW_PASS')[];
  segmentCount: number;
  dispositionCount: number;
  revokedReviewPassCount: number;
  residualTextMatches: ResidualTextMatch[];
}

export const statusLabels: Record<ExecutionStatus, string> = {
  NOT_STARTED: '未开始', IN_PROGRESS: '进行中', COMPLETED: '已完成', INCOMPLETE: '未完成',
};

export const quickFeedbackLabels: Record<QuickFeedbackKind, string> = {
  TIME_SHORT: '时间不够', TIME_LONG: '时间太长', NOT_NOW: '暂时不想做',
};
