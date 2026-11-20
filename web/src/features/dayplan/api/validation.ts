import { z } from 'zod';
import { localDateTimeSchema } from '../../../lib/business-time-validation';
import { snowflakeIdSchema } from '../../../lib/snowflake-id-validation';

export const planItemKindSchema = z.enum(['TASK', 'REVIEW', 'LIFE']);
export const reviewRefSchema = z.object({
  reviewSequenceId: snowflakeIdSchema,
  round: z.int().min(1).max(5),
});

export const timeRangeSchema = z.object({
  start: localDateTimeSchema,
  end: localDateTimeSchema,
});

const version = z.int().min(0);
const newPlanItem = {
  kind: planItemKindSchema,
  taskId: snowflakeIdSchema.optional(),
  review: reviewRefSchema.optional(),
  activityTagId: snowflakeIdSchema,
  timeRange: timeRangeSchema,
};

export const createDraftItemSchema = z.object({
  baseDraftVersion: version,
  ...newPlanItem,
});

export const updateDraftItemSchema = z.object({
  baseDraftVersion: version,
  taskId: snowflakeIdSchema.optional(),
  activityTagId: snowflakeIdSchema.optional(),
  timeRange: timeRangeSchema.optional(),
});

export const publishDraftSchema = z.object({ baseDraftVersion: version });

export const draftRejectionReasonMax = 2000;
export const rejectDraftSchema = z.object({
  baseDraftVersion: version,
  reason: z.string().max(draftRejectionReasonMax).nullable(),
});

export const createPlanItemSchema = z.object({
  basePlanVersion: version,
  ...newPlanItem,
});

export const updatePlanItemSchema = z.object({
  basePlanVersion: version,
  timeRange: timeRangeSchema,
});
