import { z } from "zod/v4";

export const statsPeriod = z.enum(["DAY", "WEEK", "MONTH"]);
export const statsDimension = z.enum(["GOAL", "ACTIVITY_TAG"]);

type Ref = { type: string; id: string; name: string | null; deleted: boolean };
type Peak = { startDate: string; startAt: string; actualSeconds: number } | null;

export interface StatsResponse {
  period: z.output<typeof statsPeriod>;
  dimension: z.output<typeof statsDimension> | "PHASE";
  currentBusinessDate: string;
  range: { startDate: string; endDate: string; asOfDate: string; complete: boolean };
  filter: { kind: "ALL" | "UNASSIGNED" | "OBJECT"; ref: Ref | null };
  measures: {
    totalActualSeconds: number; plannedActualSeconds: number; unplannedActualSeconds: number;
    plannedMinutes: number | null; plannedDeltaSeconds: number | null;
    plannedActualShareBasisPoints: number | null; recordedSegmentCount: number;
    recordedDateCount: number; recordedDailyAverageSeconds: number | null; confirmedTaskCount?: number;
  };
  buckets: {
    startAt: string; endAt: string; businessDate: string; beyondAsOf: boolean;
    actualSeconds: number | null; plannedActualSeconds: number | null;
    unplannedActualSeconds: number | null; plannedMinutes: number | null;
  }[];
  recordedBucketCount: number;
  peakBucket: Peak;
  trend: {
    points: { startDate: string; endDate: string; complete: boolean; actualSeconds: number | null; plannedMinutes: number | null }[];
    completeAverageSeconds: number | null; completeRecordedCount: number; peak: Peak;
  };
  breakdown: {
    totalActualSeconds: number; plannedActualSeconds: number; unplannedActualSeconds: number; overlapSeconds: number;
    items: {
      category: { kind: z.output<typeof statsDimension> | "PHASE" | "UNASSIGNED"; ref: Ref | null; colorKey: string | null };
      actualSeconds: number; plannedActualSeconds: number; unplannedActualSeconds: number;
      shareBasisPoints: number | null; distributionBasisPoints: number | null;
    }[];
  };
  runningSegment: { startedAt: string; businessDate: string } | null;
}
