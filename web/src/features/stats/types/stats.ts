export const statsPeriods = ['DAY', 'WEEK', 'MONTH'] as const;
export const statsDimensions = ['GOAL', 'ACTIVITY_TAG'] as const;

export type StatsPeriod = typeof statsPeriods[number];
export type StatsDimension = typeof statsDimensions[number];

export interface StatsSearch {
  period?: StatsPeriod;
  anchor?: string;
  dimension?: StatsDimension;
  filter?: string;
}

interface StatsRef {
  id: string;
  name: string | null;
  type: StatsDimension;
  deleted: boolean;
}

export interface StatsBucket {
  businessDate: string;
  startAt: string;
  endAt: string;
  beyondAsOf: boolean;
  actualSeconds: number | null;
  plannedActualSeconds: number | null;
  unplannedActualSeconds: number | null;
  plannedMinutes: number | null;
}

export interface StatsPeak {
  startDate: string;
  startAt: string;
  actualSeconds: number;
}

export interface StatsVO {
  period: StatsPeriod;
  dimension: StatsDimension;
  currentBusinessDate: string;
  range: { startDate: string; endDate: string; asOfDate: string; complete: boolean };
  filter: { kind: 'ALL' | 'UNASSIGNED' | 'OBJECT'; ref: StatsRef | null };
  measures: {
    totalActualSeconds: number;
    plannedActualSeconds: number;
    unplannedActualSeconds: number;
    plannedMinutes: number | null;
    plannedDeltaSeconds: number | null;
    plannedActualShareBasisPoints: number | null;
    recordedSegmentCount: number;
    recordedDateCount: number;
    recordedDailyAverageSeconds: number | null;
  };
  buckets: StatsBucket[];
  recordedBucketCount: number;
  peakBucket: StatsPeak | null;
  runningSegment: { startedAt: string; businessDate: string } | null;
  breakdown: {
    totalActualSeconds: number;
    plannedActualSeconds: number;
    unplannedActualSeconds: number;
    overlapSeconds: number;
    items: {
      category: { kind: 'GOAL' | 'ACTIVITY_TAG' | 'UNASSIGNED'; ref: StatsRef | null; colorKey: string | null };
      actualSeconds: number;
      plannedActualSeconds: number;
      unplannedActualSeconds: number;
      shareBasisPoints: number | null;
      distributionBasisPoints: number | null;
    }[];
  };
  trend: {
    points: {
      startDate: string; endDate: string; complete: boolean;
      actualSeconds: number | null; plannedMinutes: number | null;
    }[];
    completeAverageSeconds: number | null;
    completeRecordedCount: number;
    peak: StatsPeak | null;
  };
}
