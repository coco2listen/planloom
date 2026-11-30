import { z } from "zod/v4";

export const id = z.string().regex(/^[0-9]{1,19}$/).describe("Object ID as a decimal string.");
export const date = z.iso.date().describe("Business date in YYYY-MM-DD format.");
export const timestamp = z.iso.datetime({ offset: true });
export const version = z.int().nonnegative();
export const text = z.string();
export const timeRange = z.looseObject({ startAt: timestamp, endAt: timestamp });

export const webReviewPath = z.string().regex(/^\/(goals|tasks|rules)(\/[0-9]{1,19})?$/);

export function uniqueStrings<T extends z.ZodType<string>>(schema: z.ZodArray<T>, message = "Values must be unique.") {
  return schema.refine(values => new Set(values).size === values.length, message)
    .meta({ uniqueItems: true });
}

export function uniqueFilter<T extends z.ZodType<string>>(item: T, message?: string) {
  return uniqueStrings(z.array(item).min(1), message).optional();
}

export function queryPath(path: string, args: Record<string, string | number | boolean | readonly string[] | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(args)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) value.forEach(item => query.append(key, item));
    else query.set(key, String(value));
  }
  return query.size ? `${path}?${query}` : path;
}
