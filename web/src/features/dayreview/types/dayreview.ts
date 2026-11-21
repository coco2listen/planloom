import type { BusinessDayVO, DayPlanItemVO, FormalPlanSummaryVO } from '../../dayplan/types/dayplan';
import type { ExecutionSegmentVO, UnplannedActivityVO } from '../../execution/types/execution';

export interface PendingCheckVO {
  kind: 'RUNNING_TIMER' | 'IN_PROGRESS_ITEM';
  ownerType: ExecutionSegmentVO['ownerType'];
  ownerId: string;
  ownerName: string;
  segment?: ExecutionSegmentVO;
}

export interface DayReviewItemVO {
  item: DayPlanItemVO;
  actualMinusPlannedSeconds: number | null;
}

export interface DayReviewConfirmationVO {
  businessDate: string;
  confirmedAt: string;
}

export interface DayReviewConfirmationStateVO {
  firstConfirmedAt: string;
  updatedAfterConfirmation: boolean;
  lastUpdatedAt: string | null;
}

export interface DayReviewVO {
  confirmation?: DayReviewConfirmationStateVO;
  day: BusinessDayVO;
  formalPlan?: FormalPlanSummaryVO;
  pendingChecks: PendingCheckVO[];
  summary: {
    plannedMinutes: number | null;
    plannedActualSeconds: number;
    unplannedActualSeconds: number;
    totalActualSeconds: number;
    itemsWithRecords: number;
    unplannedActivityCount: number;
    unfinishedSegmentCount: number;
    unfinishedSince: string | null;
  };
  items: DayReviewItemVO[];
  unplannedActivities: UnplannedActivityVO[];
  runningTimer?: ExecutionSegmentVO;
}
