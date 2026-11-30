import { z } from 'zod';

export const localDateTimeSchema = z.object({
  local: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  offsetMinutes: z.int().min(-1080).max(1080).nullish(),
});

const dateRange = z.object({ deadlineFrom: z.iso.date(), deadlineTo: z.iso.date() });

export function parseDeadlineRange(search: Record<string, unknown>) {
  const range = dateRange.safeParse(search);
  return range.success && range.data.deadlineFrom <= range.data.deadlineTo ? range.data : undefined;
}
