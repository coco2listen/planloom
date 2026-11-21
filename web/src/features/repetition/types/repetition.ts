export interface RepetitionSettingsVO {
  version: number;
  round1Days: number;
  round2Days: number;
  round3Days: number;
  round4Days: number;
  round5Days: number;
}

export type ReviewSequenceAction = 'PAUSE' | 'RESUME' | 'ADJUST_INTERVALS';

export interface ReviewSequence {
  reviewSequenceId: string;
  version: number;
  status: 'ACTIVE' | 'PAUSED' | 'ENDED' | 'VOIDED';
  baseBusinessDate: string;
  voidedAt: string | null;
  allowedActions: ReviewSequenceAction[];
  rounds: {
    round: number;
    intervalDays: number;
    dueDate: string | null;
    overdueDays: number | null;
    passBusinessDate: string | null;
    passConfirmedAt: string | null;
  }[];
}
