import type { AttributionCorrectionBase } from '../../../../../local/src/protocol/task.js';
import type { PendingChange } from '../../pendingchange/types/pending-change';

type GoalRef = AttributionCorrectionBase['fromGoal'];

export interface AttributionCorrectionPreview extends AttributionCorrectionBase {
  previewBasis: string;
  affectedSegmentIds?: string[];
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
