import { z } from "zod/v4";
import { date, id, timestamp } from "./primitives.js";

export const itemCollection = z.object({ collectionId: id, name: z.string() });
export const itemCollectionList = z.object({ items: z.array(itemCollection), total: z.int().nonnegative() });

export const collectionItem = z.object({ itemId: id, title: z.string(), content: z.string().nullable() });
export const itemCollectionDetail = itemCollection.extend({ items: z.array(collectionItem) });

export const itemProcessingRecord = z.object({
  recordId: id, taskId: id.nullish(), taskName: z.string().nullish(), businessDate: date, result: z.string().nullable(), recordedAt: timestamp,
});
export const itemProcessingHistory = z.object({
  items: z.array(itemProcessingRecord), total: z.int().nonnegative(), nextCursor: z.string().nullable(),
});
