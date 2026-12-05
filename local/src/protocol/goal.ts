import { z } from "zod/v4";
import { date, id, text, timestamp, type KnownFields } from "./primitives.js";

export const goalStatus = z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]);
export const goalNature = z.enum(["OUTCOME", "ONGOING"]);
export const priority = z.enum(["HIGH", "MEDIUM", "LOW"]);
export const phaseStatus = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]);

const count = z.int().nonnegative();
export const dueHint = z.looseObject({ kind: z.enum(["OVERDUE", "DUE_TODAY", "DAYS_LEFT"]), days: count });
const ratio = z.looseObject({ done: count, total: count });
const actions = {
  allowedActions: z.array(text),
  blockedActions: z.array(z.looseObject({ action: text, reason: text })),
};
export const goal = z.looseObject({
  goalId: id,
  name: text,
  status: goalStatus,
  archivedAt: timestamp.nullable(),
  description: text.nullable(),
  currentLevel: text.nullable(),
  expectedOutcome: text.nullable(),
  completionCriteria: text.nullable(),
  deadlineDate: date.nullable(),
  resourceLimits: text.nullable(),
  priority,
  nature: goalNature.nullable().optional(),
  progressNote: text.nullable().optional(),
  recentFocus: z.boolean().optional(),
  deadlineHint: dueHint.optional(),
  ...actions,
});

export const updatedGoalResponse = z.looseObject({
  goal,
  impact: z.looseObject({ todoTaskCount: count }).optional(),
});

const investment = {
  totalInvestmentSeconds: count.nullable(),
  monthInvestmentSeconds: count.nullable(),
};

export const goalListResponse = z.looseObject({
  items: z.array(z.looseObject({
    goalId: id,
    name: text,
    description: text.nullable(),
    status: goalStatus,
    archived: z.boolean(),
    priority,
    nature: goalNature.nullable().optional(),
    recentFocus: z.boolean().optional(),
    deadlineDate: date.nullable(),
    deadlineHint: dueHint.optional(),
    phases: ratio,
    tasks: ratio,
    ...investment,
    createdAt: timestamp.optional(),
    updatedAt: timestamp,
  })),
  total: count,
});

export const phaseResponse = z.looseObject({
  phaseId: id,
  name: text,
  description: text.nullable(),
  status: phaseStatus,
  displayOrder: count,
  predecessorPhaseIds: z.array(id),
  successorPhaseIds: z.array(id),
  expectedDate: date.nullable(),
  tasks: ratio,
  ...actions,
});

const goalProgress = z.looseObject({
  phaseCounts: z.looseObject({ notStarted: count, inProgress: count, completed: count, cancelled: count }),
  tasks: ratio,
  ...investment,
  month: z.string().regex(/^\d{4}-\d{2}$/),
});

export const goalDetailCore = {
  phases: z.array(phaseResponse),
  progress: goalProgress,
};

export type GoalPriority = z.output<typeof priority>;
export type GoalStatus = z.output<typeof goalStatus>;
export type DueHint = KnownFields<z.output<typeof dueHint>>;
export type ProgressRatio = KnownFields<z.output<typeof ratio>>;
export type GoalListBase = KnownFields<z.output<typeof goalListResponse>>;
export type GoalBase = KnownFields<z.output<typeof goal>>;
export type PhaseBase = KnownFields<z.output<typeof phaseResponse>>;
export type GoalProgress = KnownFields<z.output<typeof goalProgress>>;
