import { z } from 'zod';
import { localDateTimeSchema } from '../../../lib/business-time-validation';
import { snowflakeIdSchema } from '../../../lib/snowflake-id-validation';

export const activityTagNameMax = 200;

const baseVersionSchema = z.int().min(0);
const clockTimeSchema = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);
const slotFields = {
  activityTagId: snowflakeIdSchema,
  fixedOccupied: z.boolean(),
};
const templateSlotSchema = z.object({
  startTime: clockTimeSchema,
  endTime: clockTimeSchema,
  ...slotFields,
});

export const scheduleTemplateVersionSchema = z.object({
  versionId: snowflakeIdSchema,
  effectiveAt: z.iso.datetime(),
  savedAt: z.iso.datetime(),
  superseded: z.boolean(),
});

export const saveScheduleTemplateSchema = z.object({
  baseSlots: z.array(templateSlotSchema),
  weekdayOverrides: z.array(z.object({ weekday: z.int().min(1).max(7), slots: z.array(templateSlotSchema) })).max(7),
});

const exceptionSlotSchema = z.object({
  start: z.union([localDateTimeSchema, z.null()]),
  end: z.union([localDateTimeSchema, z.null()]),
  ...slotFields,
});

export const createScheduleExceptionSchema = z.object({
  businessDate: z.iso.date(),
  slots: z.array(exceptionSlotSchema),
});

export const updateScheduleExceptionSchema = z.object({
  baseVersion: baseVersionSchema,
  slots: z.array(exceptionSlotSchema),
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
  requireOnTimeRest: z.boolean().optional(),
  researchAdviceEnabled: z.boolean().optional(),
});

export const scheduleSettingsSchema = z.object({
  version: baseVersionSchema,
  focusMinutes: z.int().min(1),
  restMinutes: z.int().min(0),
  requireOnTimeRest: z.boolean().optional(),
  researchAdviceEnabled: z.boolean(),
});

export const activityTagSchema = createActivityTagSchema.extend({
  activityTagId: snowflakeIdSchema,
  version: baseVersionSchema,
  builtinCode: z.string().nullable(),
  colorKey: colorKeySchema.nullable(),
  includeInPlan: z.boolean(),
  disabledAt: z.iso.datetime().nullable(),
  allowedActions: z.array(z.enum(['UPDATE', 'DISABLE', 'ENABLE'])),
});

export const scheduleExceptionSchema = z.object({
  exceptionId: snowflakeIdSchema,
  version: baseVersionSchema,
  businessDate: z.iso.date(),
  changedSlotSummary: z.array(z.string()),
  effectiveAt: z.iso.datetime({ offset: true }),
  slots: z.array(z.object({})),
  editable: z.boolean(),
});
