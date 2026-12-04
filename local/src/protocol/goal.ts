import { z } from "zod/v4";
import { date, id, reference as ref, text, timestamp, version, type KnownFields } from "./primitives.js";

export const goalStatus = z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]);
export const goalNature = z.enum(["OUTCOME", "ONGOING"]);
export const priority = z.enum(["HIGH", "MEDIUM", "LOW"]);
export const phaseStatus = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]);
export const milestoneStatus = z.enum(["NOT_ACHIEVED", "PAUSED", "ACHIEVED", "CANCELLED"]);

const count = z.int().nonnegative();
export const dueHint = z.looseObject({ kind: z.enum(["OVERDUE", "DUE_TODAY", "DAYS_LEFT"]), days: count });
const ratio = z.looseObject({ done: count, total: count });
const evidenceSummary = z.looseObject({ total: count, withEvidence: count, valid: count });
const actions = {
  allowedActions: z.array(text),
  blockedActions: z.array(z.looseObject({ action: text, reason: text })),
};
const condition = z.looseObject({
  conditionId: id,
  version,
  content: text,
  referencedMilestone: ref.nullable(),
  evidence: z.looseObject({
    evidenceId: id,
    content: text,
    linkUrl: text.nullable(),
    localPath: text.nullable(),
    task: ref.nullable(),
    valid: z.boolean(),
    invalidReason: z.literal("TASK_NOT_COMPLETED").nullable(),
    recordedAt: timestamp,
  }).nullable(),
  ...actions,
});

export const goal = z.looseObject({
  goalId: id,
  version,
  name: text,
  status: goalStatus,
  archivedAt: timestamp.nullable(),
  statusChangedAt: timestamp.nullable(),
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
  impact: z.looseObject({ openMilestoneCount: count, todoTaskCount: count }).optional(),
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
    hasPendingChange: z.boolean(),
    priority,
    nature: goalNature.nullable().optional(),
    recentFocus: z.boolean().optional(),
    deadlineDate: date.nullable(),
    deadlineHint: dueHint.optional(),
    milestones: ratio,
    tasks: ratio,
    ...investment,
    createdAt: timestamp.optional(),
    updatedAt: timestamp,
  })),
  total: count,
});

export const phaseResponse = z.looseObject({
  phaseId: id,
  version,
  name: text,
  description: text.nullable(),
  status: phaseStatus,
  completedAt: timestamp.nullable(),
  skipped: z.boolean(),
  displayOrder: count,
  predecessorPhaseIds: z.array(id),
  successorPhaseIds: z.array(id),
  exitConditions: z.array(condition),
  evidenceSummary,
  milestoneIds: z.array(id),
  ...actions,
});

export const milestoneResponse = z.looseObject({
  milestoneId: id,
  version,
  name: text,
  description: text.nullable(),
  phaseId: id.nullable(),
  expectedDate: date.nullable(),
  status: milestoneStatus,
  achievedAt: timestamp.nullable(),
  conditions: z.array(condition),
  evidenceSummary,
  evidenceModifiedAfterAchievement: z.boolean(),
  evidenceProblem: z.boolean(),
  linkedTaskCount: count,
  ...actions,
});

const goalProgress = z.looseObject({
  phaseCounts: z.looseObject({ notStarted: count, inProgress: count, completed: count, cancelled: count }),
  milestoneCounts: z.looseObject({ notAchieved: count, paused: count, achieved: count, cancelled: count }),
  tasks: ratio,
  ...investment,
  month: z.string().regex(/^\d{4}-\d{2}$/),
});

export const goalDetailCore = {
  phases: z.array(phaseResponse),
  milestones: z.array(milestoneResponse),
  progress: goalProgress,
  recentHistory: z.array(z.looseObject({
    operationId: id,
    occurredAt: timestamp,
    channel: z.enum(["WEB", "MCP", "SYSTEM"]),
    operationType: text,
    subject: ref,
    changes: z.array(z.looseObject({ subject: ref, field: text, contentDeleted: z.boolean() })),
  })),
};

export type GoalPriority = z.output<typeof priority>;
export type GoalStatus = z.output<typeof goalStatus>;
export type DueHint = KnownFields<z.output<typeof dueHint>>;
export type ProgressRatio = KnownFields<z.output<typeof ratio>>;
export type EvidenceSummary = KnownFields<z.output<typeof evidenceSummary>>;
export type GoalListBase = KnownFields<z.output<typeof goalListResponse>>;
export type GoalBase = KnownFields<z.output<typeof goal>>;
export type OutcomeConditionBase = KnownFields<z.output<typeof condition>>;
export type PhaseBase = KnownFields<z.output<typeof phaseResponse>>;
export type MilestoneBase = KnownFields<z.output<typeof milestoneResponse>>;
export type GoalProgress = KnownFields<z.output<typeof goalProgress>>;
