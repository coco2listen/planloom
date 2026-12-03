import type { z } from 'zod';
import type { TaskPredecessor } from '../../task/types/task';
import type { TimeRange } from '../../../types/business-time';
import type { ExecutionFact, ExecutionSegmentVO, ExecutionStatusCountsVO, PlanItemExecutionVO, UnplannedActivityVO } from '../../execution/types/execution';
import type { ActivityTagRefVO, ScheduleExceptionVO } from '../../schedule/types/schedule';
import type {
  createDraftItemSchema, createPlanItemSchema, planItemKindSchema, publishDraftSchema, rejectDraftSchema,
  reviewRefSchema, timeRangeSchema, updateDraftItemSchema, updatePlanItemSchema,
} from '../api/validation';

export type CreateDraftItemDTO = z.output<typeof createDraftItemSchema>;
export type CreatePlanItemDTO = z.output<typeof createPlanItemSchema>;
export type PublishDraftDTO = z.output<typeof publishDraftSchema>;
export type RejectDraftDTO = z.output<typeof rejectDraftSchema>;
export type ReviewRefDTO = z.output<typeof reviewRefSchema>;
export type TimeRangeDTO = z.output<typeof timeRangeSchema>;
export type UpdateDraftItemDTO = z.output<typeof updateDraftItemSchema>;
export type UpdatePlanItemDTO = z.output<typeof updatePlanItemSchema>;
export type PlanItemWriteResultVO = { planItemId: string };
type PlanItemKind = z.output<typeof planItemKindSchema>;

export interface ReplaceDraftDTO {
  draftId: string | null;
  baseDraftVersion: number | null;
  items: {
    planItemId?: string;
    kind: PlanItemKind;
    taskId?: string;
    review?: ReviewRefDTO;
    activityTagId: string;
    timeRange: TimeRangeDTO;
    aiReason: string | null;
  }[];
  unscheduledTasks: { taskId: string; reason: string }[];
  aiSummary: string | null;
}

type DayAction = 'CREATE_PLAN_ITEM' | 'CREATE_UNPLANNED_ACTIVITY' | 'CONFIRM_REVIEW' | 'ADJUST_SCHEDULE';

export interface BusinessDayVO {
  businessDate: string;
  startAt: string;
  endAt: string;
  zoneId: string;
  relation: 'PAST' | 'TODAY' | 'FUTURE';
  planLayerFrozen: boolean;
  scheduleConfigured: boolean;
  allowedActions: DayAction[];
  blockedActions: {
    action: DayAction;
    reason: 'PLAN_LAYER_FROZEN' | 'NO_FORMAL_PLAN' | 'FUTURE_DATE' | 'REVIEW_ALREADY_CONFIRMED';
  }[];
}

export interface ScheduleTrackSegmentVO {
  timeRange: TimeRange;
  activityTag: ActivityTagRefVO;
  fixedOccupation: boolean;
  continuedFrom: string | null;
  continuesUntil: string | null;
}

export interface FreeSlotVO extends TimeRange {
  activityTag: ActivityTagRefVO | null;
}

export interface TaskRefVO {
  taskId: string;
  name: string;
  goalPath: string[];
}

interface ReviewRefVO {
  reviewSequenceId: string;
  round: number;
  dueDate: string;
}

export interface ReviewRoundVO extends ReviewRefVO {
  sourceTaskName: string;
  lockedScope: string;
  completionCriteria: string;
  passedAt: string | null;
  roundPlanItems: { planItemId: string; timeRange: TimeRange }[];
}

export type SchedulingConflictType = 'TIME_OVERLAP' | 'CAPACITY_EXCEEDED' | 'DEPENDENCY_UNMET'
  | 'FIXED_OCCUPATION' | 'SLEEP_OR_FREE_TIME' | 'MISSING_BREAK' | 'NOT_SCHEDULABLE';

export interface SchedulingConflictVO {
  type: SchedulingConflictType;
  planItemIds: string[];
  anchorAt: string;
  capacity?: { scheduledMinutes: number; allocatableMinutes: number | null; scheduleNotConfigured: boolean };
  dependency?: { taskId: string; taskName: string; predecessorCancelled: boolean };
  occupation?: { activityTag: ActivityTagRefVO; timeRange: TimeRange };
  missingBreak?: { gapMinutes: number; requiredMinutes: number };
  notSchedulable?: {
    taskId: string;
    reason: 'TASK_PAUSED' | 'TASK_CANCELLED' | 'TASK_COMPLETED' | 'ANCESTOR_PAUSED_OR_CANCELLED'
      | 'NO_ACTIVE_ATTRIBUTION_PATH' | 'REVIEW_NOT_SCHEDULABLE';
    changedAt: string | null;
  };
}

type PlanItemAction = 'EDIT_TIME_RANGE' | 'DELETE' | 'START_TIMER' | 'STOP_TIMER' | 'CHANGE_STATUS' | 'MARK_IN_PROGRESS'
  | 'COMPLETE_WITH_TASK' | 'ADD_SEGMENT' | 'EDIT_EXECUTION' | 'EDIT_NOTE' | 'ADD_QUICK_FEEDBACK'
  | 'CONFIRM_REVIEW_PASS' | 'UNDO_REVIEW_PASS';

interface PlanItemSummaryVO {
  planItemId: string;
  kind: PlanItemKind;
  title: string;
  task?: TaskRefVO;
  activityTag: ActivityTagRefVO;
  timeRange: TimeRange;
  review?: ReviewRefVO;
}

export interface DayPlanItemVO extends PlanItemSummaryVO {
  planVersion: number;
  review?: ReviewRoundVO;
  plannedMinutes: number;
  aiReason: string | null;
  schedulingConflicts: SchedulingConflictVO[];
  hints: { reachedPlannedTime: boolean; overPlannedDuration: boolean };
  execution: PlanItemExecutionVO;
  executionDependencies?: TaskPredecessor[];
  allowedActions: PlanItemAction[];
  blockedActions: {
    action: PlanItemAction;
    reason: 'HAS_EXECUTION_FACTS' | 'PLAN_ITEM_TIME_RANGE_LOCKED' | 'PLAN_LAYER_FROZEN' | 'FUTURE_DATE_NOTE_ONLY'
      | 'EXECUTION_NOT_RESUMED' | 'NOT_LINKED_TO_TASK' | 'LATER_ROUND_PASSED' | 'EXECUTION_DEPENDENCY_UNMET' | 'TASK_DELETED';
    facts?: ExecutionFact[];
  }[];
}

export interface FormalPlanSummaryVO {
  businessDate: string;
  versionNo: number;
  versionCount: number;
  planVersion: number;
  publishedAt: string;
  itemCount: number;
  lifeItemCount: number;
}

interface AiRevisionSummaryVO {
  kind: 'GENERATED' | 'UPDATED';
  revisionAt: string;
  clientLabel: string | null;
  webEditedAfter: boolean;
}

interface DraftSummaryVO {
  draftId: string;
  draftVersion: number;
  expired: boolean;
  itemCount: number;
  unresolvedConflictCount: number;
  latestAiRevision?: AiRevisionSummaryVO;
}

export interface DayPlanVO {
  businessNow?: string;
  day: BusinessDayVO;
  formalPlan?: FormalPlanSummaryVO;
  draftSummary?: DraftSummaryVO;
  scheduleTrack: ScheduleTrackSegmentVO[];
  freeSlots: FreeSlotVO[];
  items: DayPlanItemVO[];
  unplannedActivities: UnplannedActivityVO[];
  scheduleActivities?: UnplannedActivityVO[];
  statusCounts: ExecutionStatusCountsVO;
  runningTimer?: ExecutionSegmentVO;
  scheduleException?: ScheduleExceptionVO;
}

export type DraftChangeKind = 'ADDED' | 'REMOVED' | 'MOVED' | 'FIELD_CHANGED';
export type DraftItemField = 'TIME_RANGE' | 'KIND' | 'TASK' | 'REVIEW' | 'ACTIVITY_TAG';

interface DraftRevisionItemVO extends PlanItemSummaryVO {
  aiReason: string | null;
}

export interface DraftItemVO extends DraftRevisionItemVO {
  plannedMinutes: number;
  changes?: {
    kind: DraftChangeKind;
    field?: DraftItemField;
    sources: ('AI' | 'WEB')[];
    baselineTimeRange?: TimeRange;
    baselineKind?: PlanItemKind;
    baselineTask?: TaskRefVO;
    baselineReview?: ReviewRefVO;
    baselineActivityTag?: ActivityTagRefVO;
  }[];
  adjudications?: { field: DraftItemField; outcome: 'AI_CHANGED_WEB_EDIT' | 'AI_KEPT_WEB_EDIT' }[];
  allowedActions: ('EDIT' | 'DELETE')[];
}

type DraftAction = 'CREATE_ITEM' | 'PUBLISH' | 'REJECT';

interface CapacitySnapshotVO {
  status: 'CONFIGURED' | 'SCHEDULE_NOT_CONFIGURED';
  allocatableMinutes: number | null;
  scheduledMinutes: number;
  remainingMinutes: number | null;
}

interface UnscheduledTaskVO {
  taskId: string;
  name: string;
  reason: string;
}

export interface DraftVO {
  freeSlots: FreeSlotVO[];
  draftId: string;
  businessDate: string;
  draftVersion: number;
  expired: boolean;
  scheduleConfigured: boolean;
  latestAiRevision?: AiRevisionSummaryVO;
  diffSummary?: { added: number; removed: number; moved: number; fieldChanged: number };
  items: DraftItemVO[];
  removedItems?: DraftItemVO[];
  schedulingConflicts: SchedulingConflictVO[];
  aiRationale?: {
    sourceRevision: AiRevisionSummaryVO;
    summary: string | null;
    capacity?: CapacitySnapshotVO;
    unscheduledTasks: UnscheduledTaskVO[];
  };
  allowedActions: DraftAction[];
  blockedActions: { action: DraftAction; reason: 'UNRESOLVED_CONFLICTS' | 'SCHEDULE_NOT_CONFIGURED' | 'EXPIRED' }[];
}

type DraftStatus = 'ACTIVE' | 'PUBLISHED' | 'REJECTED';

export interface DraftRecordVO {
  draftId: string;
  businessDate: string;
  status: DraftStatus;
  expired: boolean;
  draftVersion: number;
  createdAt: string;
  resolvedAt: string | null;
  rejectedReason: string | null;
}

interface LastChange {
  channel: 'WEB' | 'MCP' | 'SYSTEM';
  clientLabel: string | null;
  changedAt: string;
}

interface DraftRevisionVO {
  revisionId: string;
  revisionNo: number;
  kind: 'AI_GENERATED' | 'AI_UPDATED' | 'WEB_EDIT';
  change: LastChange;
  items: DraftRevisionItemVO[];
  aiSummary: string | null;
  capacity?: CapacitySnapshotVO;
  unscheduledTasks: UnscheduledTaskVO[];
}

interface HistoryPage<T> {
  items: T[];
  total: number;
  nextCursor: string | null;
}

export type DraftHistoryPageVO = HistoryPage<{ draft: DraftRecordVO; revisions: DraftRevisionVO[] }>;

interface PlanVersionVO {
  versionNo: number;
  isCurrent: boolean;
  isFinal: boolean;
  change: LastChange;
  origin: 'PUBLISHED_FROM_DRAFT' | 'CREATED_DIRECTLY' | 'PLAN_EDIT';
  draftOrigin?: { aiGenerated: boolean; webEditedBeforePublish: boolean };
  itemCount: number;
  changes: {
    planItemId: string;
    title: string;
    kind: 'ADDED' | 'REMOVED' | 'MOVED';
    before?: TimeRange;
    after?: TimeRange;
    inCurrentPlan: boolean;
  }[];
  items: (PlanItemSummaryVO & { aiReason: string | null })[];
}

export type PlanVersionPageVO = HistoryPage<PlanVersionVO>;
