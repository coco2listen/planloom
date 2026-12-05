import type { BusinessDayVO, DayPlanItemVO, FormalPlanSummaryVO } from '../../dayplan/types/dayplan';
import type { ExecutionSegmentVO, UnplannedActivityVO } from '../../execution/types/execution';

export interface DayReviewItemVO {
  item: DayPlanItemVO;
  actualMinusPlannedSeconds: number | null;
}

export interface DayReviewVO {
  day: BusinessDayVO;
  formalPlan?: FormalPlanSummaryVO;
  actualSegments: ExecutionSegmentVO[];
  summary: {
    plannedMinutes: number | null;
    plannedActualSeconds: number;
    unplannedActualSeconds: number;
    totalActualSeconds: number;
    reviewActualSeconds: number | null;
    itemsWithRecords: number;
    unplannedActivityCount: number;
    unfinishedSegmentCount: number;
    unfinishedSince: string | null;
  };
  items: DayReviewItemVO[];
  unplannedActivities: UnplannedActivityVO[];
  runningTimer?: ExecutionSegmentVO;
}
