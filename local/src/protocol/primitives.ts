import { z } from "zod/v4";

export const id = z.string().regex(/^[0-9]{1,19}$/).describe("Object ID as a decimal string.");
export const date = z.iso.date().describe("Business date in YYYY-MM-DD format.");
export const timestamp = z.iso.datetime({ offset: true });
export const version = z.int().nonnegative();
export const text = z.string();
export const timeRange = z.looseObject({ startAt: timestamp, endAt: timestamp });
export const reference = z.looseObject({ type: text, id, name: text.nullable(), deleted: z.boolean() });
