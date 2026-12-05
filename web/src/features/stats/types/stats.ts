import type { StatsResponse } from '../../../../../local/src/protocol/stats.js';

export const statsPeriods = ['DAY', 'WEEK', 'MONTH'] as const satisfies readonly StatsPeriod[];
export const statsDimensions = ['GOAL', 'PHASE', 'ACTIVITY_TAG'] as const satisfies readonly StatsDimension[];

export type StatsPeriod = StatsVO['period'];
export type StatsDimension = StatsVO['dimension'];

export interface StatsSearch {
  period?: StatsPeriod;
  anchor?: string;
  dimension?: StatsDimension;
  filter?: string;
}

export type StatsVO = StatsResponse;
export type StatsBucket = StatsVO['buckets'][number];
export type StatsPeak = NonNullable<StatsVO['peakBucket']>;
