import { z } from "zod/v4";
import { dueHint, priority } from "./goal.js";
import { date, id, reference, text, timestamp, version, type KnownFields } from "./primitives.js";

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
export const taskWriteResult = task.extend({
  activityTag: z.looseObject({
    activityTagId: id,
    name: text,
    category: z.enum(["TASK", "LIFE"]),
    builtinCode: text.nullable(),
    colorKey: text.nullable(),
  }).nullable(),
  completionCriteria: text.nullable(),
  executionScope: text.nullable(),
  materials: text.nullable(),
  steps: text.nullable(),
  archivedAt: timestamp.nullable(),
  completedAt: timestamp.nullable(),
  completedBusinessDate: date.nullable(),
  statusChangedAt: timestamp.nullable(),
  parent: reference.nullable(),
  root: reference.nullable(),
  dueHint: dueHint.optional(),
  lockedFields: z.array(text),
  allowedActions: z.array(text),
  blockedActions: z.array(z.looseObject({ action: text, reason: text })),
});
const goalRef = z.looseObject({ id, name: text.nullable(), type: z.literal("GOAL"), deleted: z.boolean() });
const taskAttribution = z.looseObject({
  goal: goalRef,
  phase: reference.extend({ type: z.literal("PHASE") }).nullable(),
  milestone: reference.extend({ type: z.literal("MILESTONE") }).nullable(),
});
export const taskPlanningScope = z.object({
  description: text.nullable(),
  executionScope: text.nullable(),
  completionCriteria: text.nullable(),
});

export const reviewInvestment = z.looseObject({
  businessDate: date, segmentId: id, ownerType: z.enum(["PLAN_ITEM", "UNPLANNED_ACTIVITY"]), ownerId: id,
  startedAt: timestamp, endedAt: timestamp,
});

export const reviewSequence = z.looseObject({
  reviewSequenceId: id, version, baseBusinessDate: date, status: z.enum(["ACTIVE", "PAUSED", "ENDED", "VOIDED"]),
  learningCompletion: z.looseObject({ topic: text.optional(), content: text }).optional(),
  rounds: z.array(z.looseObject({
    round: z.int32().positive(), intervalDays: version, dueDate: text.nullable(),
    overdueDays: z.int().positive().nullable(), passBusinessDate: date.nullable(),
    passConfirmedAt: timestamp.nullable(), investments: z.array(reviewInvestment).optional(),
  })),
});

export const taskDetailCore = {
  task: task.extend({ ...taskPlanningScope.shape, root: reference.nullable() }),
  review: z.looseObject({ sequences: z.array(reviewSequence) }).optional(),
  started: z.looseObject({ started: z.boolean(), firstExecutedDate: date.nullable() }),
  attributions: z.array(taskAttribution.extend({ pathValid: z.boolean() })),
  inheritedFromRoot: z.boolean(),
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
export const taskCandidateList = taskList.extend({
  items: z.array(taskSummary.extend({ attributions: z.array(taskAttribution), scope: taskPlanningScope })),
});
export type TaskPlanningScope = z.output<typeof taskPlanningScope>;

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
