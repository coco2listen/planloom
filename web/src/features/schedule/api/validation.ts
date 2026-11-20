import { z } from 'zod';
import { localDateTimeSchema } from '../../../lib/business-time-validation';
import { snowflakeIdSchema } from '../../../lib/snowflake-id-validation';

export const activityTagNameMax = 200;

const baseVersionSchema = z.int().min(0);
const clockTimeSchema = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);
const slotFields = {
  activityTagId: snowflakeIdSchema,
  activityName: z.string().max(200).nullish(),
  fixedOccupied: z.boolean(),
};
const weekTemplateSlotSchema = z.object({
  weekday: z.int().min(1).max(7),
  start: clockTimeSchema,
  end: clockTimeSchema,
  ...slotFields,
});

export const weekTemplateDraftSchema = z.object({
  baseCurrentVersionId: snowflakeIdSchema.nullable(),
  basePendingVersionId: snowflakeIdSchema.nullable(),
  basePendingVersion: baseVersionSchema.nullable(),
  effectiveFromDate: z.iso.date(),
  slots: z.array(weekTemplateSlotSchema).min(1),
});

export const saveWeekTemplateSchema = weekTemplateDraftSchema.extend({
  previewBasis: z.string().regex(/^pv1:[0-9a-f]{64}$/),
});

const exceptionSlotSchema = z.object({
  start: z.union([localDateTimeSchema, z.null()]),
  end: z.union([localDateTimeSchema, z.null()]),
  ...slotFields,
});

export const createScheduleExceptionSchema = z.object({
  businessDate: z.iso.date(),
  slots: z.array(exceptionSlotSchema).min(1),
});

export const updateScheduleExceptionSchema = z.object({
  baseVersion: baseVersionSchema,
  slots: z.array(exceptionSlotSchema).min(1),
});

export const deleteScheduleExceptionParamsSchema = z.object({
  baseVersion: baseVersionSchema,
});

const activityTagNameSchema = z.string().min(1).max(activityTagNameMax);
const colorKeySchema = z.enum(['study', 'review', 'practice', 'work', 'planning',
  'meal', 'exercise', 'sleep', 'rest', 'free']);

export const createActivityTagSchema = z.object({
  name: activityTagNameSchema,
  category: z.enum(['TASK', 'LIFE']),
  colorKey: colorKeySchema,
  includeInPlan: z.boolean().optional(),
});

export const updateActivityTagSchema = z.object({
  baseVersion: baseVersionSchema,
  name: activityTagNameSchema.optional(),
  colorKey: colorKeySchema.optional(),
  includeInPlan: z.boolean().optional(),
});

export const updateScheduleSettingsSchema = z.object({
  baseVersion: baseVersionSchema,
  focusMinutes: z.int().min(1).optional(),
  restMinutes: z.int().min(0).optional(),
  researchAdviceEnabled: z.boolean().optional(),
});
