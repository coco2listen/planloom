import { z } from "zod/v4";
import { date, reference, text, timeRange, timestamp, version as count } from "./primitives.js";

const flag = z.boolean();
export const statsPeriod = z.enum(["DAY", "WEEK", "MONTH"]);
export const statsDimension = z.enum(["GOAL", "ACTIVITY_TAG"]);
const statsResponseDimension = statsDimension.or(z.literal("PHASE"));
const statsCategoryKind = statsResponseDimension.or(z.literal("UNASSIGNED"));
const dateRange = { startDate: date, endDate: date };
const actual = { plannedActualSeconds: count, unplannedActualSeconds: count };
const actualTotal = { totalActualSeconds: count, ...actual };
const basisPoints = count.max(10000).nullable();
const peak = z.looseObject({ startDate: date, startAt: timestamp, actualSeconds: count }).nullable();

export const statsResponse = z.looseObject({
  period: statsPeriod, dimension: statsResponseDimension, currentBusinessDate: date,
  range: z.looseObject({ ...dateRange, asOfDate: date, complete: flag }),
  filter: z.looseObject({
    kind: z.enum(["ALL", "UNASSIGNED", "OBJECT"]), ref: reference.nullable(),
  }),
  measures: z.looseObject({
    ...actualTotal, plannedMinutes: count.nullable(), plannedDeltaSeconds: z.int().nullable(),
    plannedActualShareBasisPoints: basisPoints, recordedSegmentCount: count,
    recordedDateCount: count, recordedDailyAverageSeconds: count.nullable(), confirmedTaskCount: count.optional(),
  }),
  buckets: z.array(timeRange.extend({
    businessDate: date, beyondAsOf: flag, actualSeconds: count.nullable(),
    plannedActualSeconds: count.nullable(), unplannedActualSeconds: count.nullable(),
    plannedMinutes: count.nullable(),
  })),
  recordedBucketCount: count,
  peakBucket: peak,
  trend: z.looseObject({
    points: z.array(z.looseObject({
      ...dateRange, complete: flag, actualSeconds: count.nullable(), plannedMinutes: count.nullable(),
    })),
    completeAverageSeconds: count.nullable(), completeRecordedCount: count, peak,
  }),
  breakdown: z.looseObject({
    ...actualTotal, overlapSeconds: count,
    items: z.array(z.looseObject({
      category: z.looseObject({
        kind: statsCategoryKind, ref: reference.nullable(),
        colorKey: text.nullable(),
      }),
      actualSeconds: count, ...actual, shareBasisPoints: basisPoints, distributionBasisPoints: basisPoints,
    })),
  }),
  runningSegment: z.looseObject({ startedAt: timestamp, businessDate: date }).nullable(),
});

export type StatsResponse = z.output<typeof statsResponse>;
