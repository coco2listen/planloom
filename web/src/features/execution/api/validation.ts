import { z } from 'zod';
import { localDateTimeSchema } from '../../../lib/business-time-validation';
import { snowflakeIdSchema } from '../../../lib/snowflake-id-validation';
import { reviewRefSchema, timeRangeSchema } from '../../dayplan/api/validation';

export const activityNameMax = 200;
export const executionNoteMax = 4000;

export const quickFeedbackKindSchema = z.enum(['TIME_SHORT', 'TIME_LONG', 'NOT_NOW']);

export const executionStatusSchema = z.enum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'INCOMPLETE']);

const baseVersion = z.int().min(0);
const activityName = z.string().min(1).max(activityNameMax);
const note = z.string().max(executionNoteMax);
export const dispositionSchema = z.object({
  kind: z.enum(['CONTINUE', 'DEFER', 'PAUSE', 'CANCEL']),
  notBeforeDate: z.iso.date().nullish(),
}).refine(value => value.notBeforeDate == null || value.kind === 'DEFER', {
  path: ['notBeforeDate'],
  message: '不早于日期仅适用于延期',
});
const executionFields = {
  estimatedProgress: z.int().min(0).max(100).nullish(),
  executionPosition: z.string().max(2000).nullish(),
  issue: z.string().max(2000).nullish(),
  note: note.nullish(),
  disposition: z.union([dispositionSchema, z.null()]).optional(),
};

export const createUnplannedActivitySchema = z.object({
  name: activityName,
  activityTagId: snowflakeIdSchema,
  taskId: snowflakeIdSchema.optional(),
  review: reviewRefSchema.optional(),
  timeRange: timeRangeSchema.optional(),
  note: note.optional(),
});

export const updateUnplannedActivitySchema = z.object({
  baseVersion: baseVersion.optional(),
  name: activityName.optional(),
  activityTagId: snowflakeIdSchema.optional(),
  taskId: snowflakeIdSchema.nullish(),
  review: z.union([reviewRefSchema, z.null()]).optional(),
  ...executionFields,
});

export const updatePlanItemExecutionSchema = z.object({
  baseVersion: baseVersion.optional(),
  ...executionFields,
});

export const updateExecutionStatusSchema = z.object({
  baseVersion,
  status: executionStatusSchema,
  stopRunningSegmentId: snowflakeIdSchema.optional(),
});

export const recordActivityResultSchema = z.object({
  baseVersion,
  result: z.enum(['COMPLETED', 'INCOMPLETE']),
  stopRunningSegmentId: snowflakeIdSchema.optional(),
  taskCompletion: z.object({
    baseVersion,
    previewBasis: z.string().regex(/^pv1:[0-9a-f]{64}$/),
  }).optional(),
});

export const startUnplannedActivityTimerSchema = z.object({
  baseVersion,
  stopRunningSegmentId: snowflakeIdSchema.optional(),
});

export const startPlanItemTimerSchema = startUnplannedActivityTimerSchema.extend({
  resumeExecution: z.boolean().optional(),
});

export const stopTimerSchema = z.object({
  baseVersion,
  endedAt: localDateTimeSchema.optional(),
  pause: z.boolean().optional(),
});

export const createPlanItemSegmentSchema = z.object({ baseVersion, timeRange: timeRangeSchema });
export const createUnplannedActivitySegmentSchema = z.object({ timeRange: timeRangeSchema });
export const updateExecutionSegmentSchema = z.object({ baseVersion, timeRange: timeRangeSchema });
export const versionedActionSchema = z.object({ baseVersion });
export const createQuickFeedbackSchema = z.object({
  kind: quickFeedbackKindSchema,
  replaces: z.object({ quickFeedbackId: snowflakeIdSchema, baseVersion }).optional(),
});
export const updateQuickFeedbackSchema = z.object({
  baseVersion,
  reasonableMinutes: z.int().min(1).nullable().optional(),
  reconsiderDate: z.iso.date().nullable().optional(),
});
