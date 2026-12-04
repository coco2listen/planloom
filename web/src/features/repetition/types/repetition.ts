import type { TaskDetail } from '../../task/types/task';

export interface RepetitionSettingsVO {
  version: number;
  round1Days: number;
  round2Days: number;
  round3Days: number;
  round4Days: number;
  round5Days: number;
}

export interface ReviewInvestmentVO {
  businessDate: string;
  segmentId: string;
  ownerType: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY';
  ownerId: string;
  startedAt: string;
  endedAt: string;
}

export interface DueReviewRoundVO {
  reviewSequenceId: string;
  task: { type: 'TASK'; id: string; name: string; deleted: false };
  round: number;
  dueDate: string;
  overdueDays: number | null;
  intervalDays: number;
  reviewSchedulable: TaskDetail['schedulability'];
  topic?: string;
  lockedScope: string | null;
  completionCriteria: string | null;
  investments?: ReviewInvestmentVO[];
}

export interface DueReviewRoundListVO {
  items: DueReviewRoundVO[];
  total: number;
}

export type ReviewSequenceAction = 'PAUSE' | 'RESUME' | 'ADJUST_INTERVALS' | 'APPEND_ROUND' | 'END';

export interface ReviewSequence {
  reviewSequenceId: string;
  version: number;
  status: 'ACTIVE' | 'PAUSED' | 'ENDED' | 'VOIDED';
  baseBusinessDate: string;
  learningCompletion?: { topic?: string; content: string };
  voidedAt: string | null;
  allowedActions: ReviewSequenceAction[];
  rounds: {
    round: number;
    intervalDays: number;
    dueDate: string | null;
    overdueDays: number | null;
    passBusinessDate: string | null;
    passConfirmedAt: string | null;
    investments?: ReviewInvestmentVO[];
  }[];
}
