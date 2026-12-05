import { z } from 'zod';
import { localDateTimeSchema } from '../../../lib/business-time-validation';
import { snowflakeIdSchema } from '../../../lib/snowflake-id-validation';

export const activityTagNameMax = 200;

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

export const saveScheduleTemplateSchema = z.object({
  baseSlots: z.array(templateSlotSchema).max(1440),
});

const exceptionSlotSchema = z.object({
  start: z.union([localDateTimeSchema, z.null()]),
  end: z.union([localDateTimeSchema, z.null()]),
  ...slotFields,
});

export const createScheduleExceptionSchema = z.object({
  businessDate: z.iso.date(),
  slots: z.array(exceptionSlotSchema).max(1440),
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
  name: activityTagNameSchema.optional(),
  colorKey: colorKeySchema.optional(),
  includeInPlan: z.boolean().optional(),
});

export const updateScheduleSettingsSchema = z.object({
  focusMinutes: z.int().min(1).optional(),
  restMinutes: z.int().min(0).optional(),
  researchAdviceEnabled: z.boolean().optional(),
});

export const scheduleSettingsSchema = z.object({
  focusMinutes: z.int().min(1),
  restMinutes: z.int().min(0),
  researchAdviceEnabled: z.boolean(),
});

export const activityTagSchema = createActivityTagSchema.extend({
  activityTagId: snowflakeIdSchema,
  builtinCode: z.string().nullable(),
  colorKey: colorKeySchema.nullable(),
  includeInPlan: z.boolean(),
  disabledAt: z.iso.datetime({ offset: true }).nullable(),
  allowedActions: z.array(z.enum(['UPDATE', 'DISABLE', 'ENABLE'])),
});

export const scheduleExceptionSchema = z.object({
  exceptionId: snowflakeIdSchema,
  businessDate: z.iso.date(),
  changedSlotSummary: z.array(z.string()),
  slots: z.array(z.object({})),
  editable: z.boolean(),
});
