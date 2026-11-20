import { z } from 'zod';

export const setupNameMax = 60;
export const setupLocationMax = 1024;

export const startSetupSchema = z.object({
  name: z.string().min(1).max(setupNameMax),
  location: z.string().min(1).max(setupLocationMax),
  zoneId: z.string().min(1),
  boundaryTime: z.string().regex(/^([01][0-9]|2[0-3]):00$/),
});
