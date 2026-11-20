import { z } from 'zod';

export const previewBusinessDayChangeSchema = z.object({
  boundaryTime: z.string().regex(/^([01][0-9]|2[0-3]):00$/),
  zoneId: z.string().min(1),
});

export const updateBusinessDaySettingsSchema = previewBusinessDayChangeSchema.extend({
  previewBasis: z.string().regex(/^pv1:[0-9a-f]{64}$/),
});
