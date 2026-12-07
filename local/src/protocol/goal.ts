import { z } from "zod/v4";

export const goalStatus = z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]);
export const goalNature = z.enum(["OUTCOME", "ONGOING"]);
export const priority = z.enum(["HIGH", "MEDIUM", "LOW"]);
export const phaseStatus = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]);
export const dueHint = z.looseObject({ kind: z.enum(["OVERDUE", "DUE_TODAY", "DAYS_LEFT"]), days: z.int().nonnegative() });

export type GoalPriority = z.output<typeof priority>;
export type GoalStatus = z.output<typeof goalStatus>;
export type DueHint = { kind: "OVERDUE" | "DUE_TODAY" | "DAYS_LEFT"; days: number };
export type ProgressRatio = { done: number; total: number };
