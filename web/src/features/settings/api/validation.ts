import { z } from 'zod';

export const updateBusinessDaySettingsSchema = z.strictObject({
  boundaryTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  zoneId: z.string().min(1),
  baseVersion: z.int().nonnegative(),
});
