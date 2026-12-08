import type { ReviewInvestmentVO } from '../../repetition/types/repetition';
import type { DependencyLock, TaskPredecessor, UnmetPredecessorGoal, UnmetPredecessorPhase } from '../../task/types/task';
import type { LocalDateTimeDTO, TimeRange } from '../../../types/business-time';
import type { ExecutionFact, ExecutionSegmentVO, ExecutionStatusCountsVO, PlanItemExecutionVO, UnplannedActivityVO } from '../../execution/types/execution';
import type { ActivityTagRefVO, ScheduleExceptionVO } from '../../schedule/types/schedule';

type PlanItemKind = 'TASK' | 'REVIEW' | 'LIFE';
export type TimeRangeDTO = { start: LocalDateTimeDTO; end: LocalDateTimeDTO };
export type CreatePlanItemDTO = {
  kind: PlanItemKind; taskId?: string; review?: { reviewSequenceId: string; round: number };
  activityTagId: string; timeRange: TimeRangeDTO;
};
export type UpdatePlanItemDTO = { timeRange: TimeRangeDTO };

type DayAction = 'CREATE_PLAN_ITEM' | 'CREATE_UNPLANNED_ACTIVITY' | 'ADJUST_SCHEDULE';
type PlanItemAction = 'EDIT_TIME_RANGE' | 'DELETE' | 'START_TIMER' | 'STOP_TIMER' | 'CHANGE_STATUS' | 'MARK_IN_PROGRESS'
  | 'COMPLETE_WITH_TASK' | 'ADD_SEGMENT' | 'EDIT_EXECUTION' | 'EDIT_NOTE' | 'ADD_QUICK_FEEDBACK'
  | 'CONFIRM_REVIEW_PASS' | 'UNDO_REVIEW_PASS';

export interface BusinessDayVO {
  businessDate: string; startAt: string; endAt: string; zoneId: string; relation: 'PAST' | 'TODAY' | 'FUTURE';
  planLayerFrozen: boolean; scheduleConfigured: boolean; allowedActions: DayAction[];
  blockedActions: { action: DayAction; reason: 'PLAN_LAYER_FROZEN' | 'NO_FORMAL_PLAN' | 'FUTURE_DATE' }[];
}

export interface ScheduleTrackSegmentVO {
  timeRange: TimeRange; activityTag: ActivityTagRefVO; fixedOccupation: boolean;
  continuedFrom: string | null; continuesUntil: string | null;
}

export interface FreeSlotVO extends TimeRange { activityTag: ActivityTagRefVO | null }
export interface TaskRefVO { taskId: string; name: string; goalPath: string[] }

export interface ReviewRoundVO {
  reviewSequenceId: string; round: number; dueDate: string; sourceTaskName: string; topic?: string;
  lockedScope: string; completionCriteria: string; passedAt: string | null;
  investments?: ReviewInvestmentVO[]; roundPlanItems: { planItemId: string; timeRange: TimeRange }[];
}

export type SchedulingConflictType = 'TIME_OVERLAP' | 'CAPACITY_EXCEEDED' | 'DEPENDENCY_UNMET'
  | 'FIXED_OCCUPATION' | 'SLEEP_OR_FREE_TIME' | 'MISSING_BREAK' | 'NOT_SCHEDULABLE';

export interface SchedulingConflictVO {
  type: SchedulingConflictType; planItemIds: string[]; anchorAt: string;
  capacity?: { scheduledMinutes: number; allocatableMinutes: number | null; scheduleNotConfigured: boolean };
  dependency?: { taskId: string; taskName: string; predecessorCancelled: boolean; phase?: never; goal?: never }
    | { phase: UnmetPredecessorPhase; goal?: never; taskId?: never; taskName?: never; predecessorCancelled?: never }
    | { goal: UnmetPredecessorGoal; phase?: never; taskId?: never; taskName?: never; predecessorCancelled?: never };
  occupation?: { activityTag: ActivityTagRefVO; timeRange: TimeRange };
  missingBreak?: { gapMinutes: number; requiredMinutes: number; focusLimitMinutes?: number; delayedRestUnavailable?: boolean };
  notSchedulable?: {
    taskId: string; changedAt: string | null;
    reason: 'TASK_PAUSED' | 'TASK_CANCELLED' | 'TASK_COMPLETED' | 'ANCESTOR_PAUSED_OR_CANCELLED'
      | 'NO_ACTIVE_ATTRIBUTION_PATH' | 'REVIEW_NOT_SCHEDULABLE';
  };
}

export interface DayPlanItemVO {
  workIntent?: 'OUTCOME' | 'PARTICIPATION'; planItemId: string; kind: PlanItemKind; title: string;
  task?: TaskRefVO; activityTag: ActivityTagRefVO; timeRange: TimeRange; review?: ReviewRoundVO;
  plannedMinutes: number; aiReason: string | null; schedulingConflicts: SchedulingConflictVO[];
  hints: { reachedPlannedTime: boolean; overPlannedDuration: boolean };
  execution: PlanItemExecutionVO; executionDependencies?: TaskPredecessor[]; dependencyLock?: DependencyLock; allowedActions: PlanItemAction[];
  blockedActions: {
    action: PlanItemAction; facts?: ExecutionFact[];
    reason: 'HAS_EXECUTION_FACTS' | 'PLAN_ITEM_TIME_RANGE_LOCKED' | 'PLAN_LAYER_FROZEN' | 'FUTURE_DATE_NOTE_ONLY'
      | 'EXECUTION_NOT_RESUMED' | 'NOT_LINKED_TO_TASK' | 'LATER_ROUND_PASSED' | 'TASK_DELETED';
  }[];
}

export interface FormalPlanSummaryVO { businessDate: string; publishedAt: string; itemCount: number; lifeItemCount: number }

export interface DayPlanVO {
  businessNow?: string; day: BusinessDayVO; formalPlan?: FormalPlanSummaryVO;
  scheduleTrack: ScheduleTrackSegmentVO[]; freeSlots: FreeSlotVO[]; items: DayPlanItemVO[];
  unplannedActivities: UnplannedActivityVO[]; scheduleActivities?: UnplannedActivityVO[];
  statusCounts: ExecutionStatusCountsVO; runningTimer?: ExecutionSegmentVO; scheduleException?: ScheduleExceptionVO;
}
