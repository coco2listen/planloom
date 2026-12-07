import { z } from "zod/v4";
import { text } from "./primitives.js";

export const status = z.enum(["TODO", "PAUSED", "COMPLETED", "CANCELLED"]);
export const minutes = z.int32().positive();
export const taskPlanningScope = z.object({
  description: text.nullable(),
  executionScope: text.nullable(),
  completionCriteria: text.nullable(),
});

export type TaskPlanningScope = z.output<typeof taskPlanningScope>;
export type TaskStatus = z.output<typeof status>;
