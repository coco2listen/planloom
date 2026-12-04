import { z } from "zod/v4";
import { priority } from "./goal.js";
import { date, id, text, version, type KnownFields } from "./primitives.js";

export const status = z.enum(["TODO", "PAUSED", "COMPLETED", "CANCELLED"]);
export const minutes = z.int32().positive();

const taskSummary = z.looseObject({ taskId: id, name: text, status, priority });
export const task = taskSummary.extend({
  version,
  description: text.nullable(),
  dueDate: date.nullable(),
  estimatedMinutes: minutes.nullable(),
  needsReview: z.boolean(),
  waitingFor: text.optional(),
});
const goalRef = z.looseObject({ id, name: text.nullable(), type: z.literal("GOAL"), deleted: z.boolean() });
export const taskDetailCore = {
  task,
  started: z.looseObject({ started: z.boolean(), firstExecutedDate: date.nullable() }),
  attributions: z.array(z.looseObject({ goal: goalRef, pathValid: z.boolean() })),
  investment: z.looseObject({
    ownActualSeconds: version.nullable(),
    includingSubtasksSeconds: version.nullable(),
  }),
  recentExecutionDays: z.array(z.looseObject({
    businessDate: date,
    ownActualSeconds: version.nullable(),
    entries: z.array(z.looseObject({
      kind: z.enum(["PLAN_ITEM", "UNPLANNED_ACTIVITY"]),
      id,
      title: text,
      actualSeconds: version.nullable(),
      segments: z.array(z.looseObject({ segmentId: id })),
    })),
  })),
  executionDayCount: version,
  executionHistoryNextCursor: text.nullable(),
};

export const taskList = z.looseObject({ items: z.array(taskSummary), total: version });

export type TaskStatus = z.output<typeof status>;
export type TaskListBase = KnownFields<z.output<typeof taskList>>;
export type TaskBase = KnownFields<z.output<typeof task>>;
export type TaskDetailBase = KnownFields<z.output<z.ZodObject<typeof taskDetailCore>>>;

export const attributionCorrection = z.looseObject({
  dateFrom: date,
  dateTo: date,
  fromGoal: goalRef,
  toGoal: goalRef.nullable(),
  segmentCount: version,
  dayCount: version,
  totalSeconds: version.nullable(),
});

export type AttributionCorrectionBase = KnownFields<z.output<typeof attributionCorrection>>;
