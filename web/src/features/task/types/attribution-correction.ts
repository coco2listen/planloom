import type { AttributionCorrectionBase } from '../../../../../local/src/protocol/task.js';

type GoalRef = AttributionCorrectionBase['fromGoal'];

export interface AttributionCorrectionPreview extends AttributionCorrectionBase {
  previewBasis: string;
  affectedSegmentIds?: string[];
  deltas: { goal: GoalRef; month: string; deltaSeconds: number; alreadyCounted: boolean }[];
  globalTotalUnchanged: boolean;
  futureBackfillApplies: boolean;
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
