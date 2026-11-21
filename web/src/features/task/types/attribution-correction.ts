import type { PendingChange } from '../../pendingchange/types/pending-change';

type GoalRef = { type: 'GOAL'; id: string; name: string | null; deleted: boolean };

export interface AttributionCorrectionPreview {
  previewBasis: string;
  dateFrom: string;
  dateTo: string;
  fromGoal: GoalRef;
  toGoal: GoalRef | null;
  segmentCount: number;
  dayCount: number;
  totalSeconds: number | null;
  deltas: { goal: GoalRef; month: string; deltaSeconds: number; alreadyCounted: boolean }[];
  globalTotalUnchanged: boolean;
  futureBackfillApplies: boolean;
}

export interface TaskAttributionProposal extends PendingChange {
  changeType: 'TASK_ATTRIBUTION_CORRECTION';
  taskAttributionCorrection: AttributionCorrectionPreview;
}

export interface AppliedAttributionCorrection {
  outcome: 'APPLIED';
  correction: {
    correctionId: string;
    taskId: string;
    dateFrom: string;
    dateTo: string;
    fromGoal: GoalRef;
    toGoal: GoalRef | null;
    confirmedAt: string;
  };
}
