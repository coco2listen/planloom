import { z } from "zod/v4";

export const id = z.string().regex(/^[0-9]{1,19}$/).describe("Object ID as a decimal string.");
export const date = z.iso.date().describe("Business date in YYYY-MM-DD format.");
export const timestamp = z.iso.datetime({ offset: true });
export const version = z.int().nonnegative();
export const text = z.string();
export const timeRange = z.looseObject({ startAt: timestamp, endAt: timestamp });

export const webReviewPath = z.string().regex(/^\/(goals|tasks|rules)(\/[0-9]{1,19})?$/);

export const reference = z.looseObject({ type: text, id, name: text.nullable(), deleted: z.boolean() });

// Web 消费固定字段，Local 解析仍保留服务端扩展。
export type KnownFields<T> = T extends (infer Item)[]
  ? KnownFields<Item>[]
  : T extends object
    ? { [Key in keyof T as string extends Key ? never : Key]: KnownFields<T[Key]> }
    : T;
