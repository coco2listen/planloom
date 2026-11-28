import { z } from "zod/v4";
import { pendingChangeResponse } from "./rule-create.js";
import { date, id, text, timestamp, version } from "./schemas.js";

export const priority = z.enum(["HIGH", "MEDIUM", "LOW"]);
export const goalStatus = z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]);
const phaseStatus = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]);
const milestoneStatus = z.enum(["NOT_ACHIEVED", "PAUSED", "ACHIEVED", "CANCELLED"]);

const count = z.int().nonnegative();
const dueHint = z.looseObject({ kind: z.enum(["OVERDUE", "DUE_TODAY", "DAYS_LEFT"]), days: count });
const ratio = z.looseObject({ done: count, total: count });
const evidenceSummary = z.looseObject({ total: count, withEvidence: count, valid: count });
const actions = {
  allowedActions: z.array(text),
  blockedActions: z.array(z.looseObject({ action: text, reason: text })),
};
const ref = z.looseObject({ type: text, id, name: text.nullable(), deleted: z.boolean() });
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

const goal = z.looseObject({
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
  deadlineHint: dueHint.optional(),
  ...actions,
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

export const goalDetailResponse = z.looseObject({
  goal,
  pendingChanges: z.array(pendingChangeResponse),
  phases: z.array(phaseResponse),
  milestones: z.array(milestoneResponse),
  progress: z.looseObject({
    phaseCounts: z.looseObject({ notStarted: count, inProgress: count, completed: count, cancelled: count }),
    milestoneCounts: z.looseObject({ notAchieved: count, paused: count, achieved: count, cancelled: count }),
    tasks: ratio,
    ...investment,
    month: z.string().regex(/^\d{4}-\d{2}$/),
  }),
  recentHistory: z.array(z.looseObject({
    operationId: id,
    occurredAt: timestamp,
    channel: z.enum(["WEB", "MCP", "SYSTEM"]),
    operationType: text,
    subject: ref,
    changes: z.array(z.looseObject({ subject: ref, field: text, contentDeleted: z.boolean() })),
  })),
});

export const createdGoalResponse = z.looseObject({
  goal: goalDetailResponse,
  idMappings: z.array(z.looseObject({ clientRef: text, type: z.enum(["PHASE", "MILESTONE", "TASK"]), id })),
});

export const updatedGoalResponse = z.looseObject({
  goal,
  impact: z.looseObject({ openMilestoneCount: count, todoTaskCount: count }).optional(),
});

const previewBasis = z.string().regex(/^pv1:[0-9a-f]{64}$/);
const pendingChangeInvalidation = z.looseObject({
  pendingChangeId: id,
  changeType: pendingChangeResponse.shape.changeType,
  target: ref.extend({ type: z.enum(["GOAL", "MILESTONE"]) }),
});
const goalImpact = z.looseObject({
  previewBasis,
  goal: ref,
  fromStatus: goalStatus,
  toStatus: goalStatus,
  activePhases: z.array(ref),
  openMilestones: z.array(ref),
  tasksLosingSchedulability: z.array(ref),
  tasksRegainingSchedulability: z.array(ref),
  sharedTasksStillSchedulableCount: count,
  readOnlyObjects: z.array(ref.extend({ type: z.enum(["PHASE", "MILESTONE", "OUTCOME_EVIDENCE"]) })).optional(),
  pendingChangesToInvalidate: z.array(ref),
  pendingChangeInvalidations: z.array(pendingChangeInvalidation).optional(),
  sharedTasksStillSchedulable: z.array(ref).optional(),
});
const milestoneImpact = z.looseObject({
  previewBasis,
  milestone: ref,
  fromStatus: milestoneStatus,
  toStatus: milestoneStatus,
  tasksLosingSchedulability: z.array(ref),
  tasksRegainingSchedulability: z.array(ref),
  exitConditionsReferencing: z.array(ref),
  pendingChangesToInvalidate: z.array(ref),
  pendingChangeInvalidations: z.array(pendingChangeInvalidation).optional(),
  sharedTasksStillSchedulable: z.array(ref).optional(),
});
export const goalPauseResponse = pendingChangeResponse.extend({ changeType: z.literal("GOAL_PAUSE"), goalPause: goalImpact });
export const goalResumeResponse = pendingChangeResponse.extend({ changeType: z.literal("GOAL_RESUME"), goalResume: goalImpact });
export const goalCancelResponse = pendingChangeResponse.extend({ changeType: z.literal("GOAL_CANCEL"), goalCancel: goalImpact });
export const milestonePauseResponse = pendingChangeResponse.extend({
  changeType: z.literal("MILESTONE_PAUSE"), milestonePause: milestoneImpact,
});
export const milestoneResumeResponse = pendingChangeResponse.extend({
  changeType: z.literal("MILESTONE_RESUME"), milestoneResume: milestoneImpact,
});
export const milestoneCancelResponse = pendingChangeResponse.extend({
  changeType: z.literal("MILESTONE_CANCEL"), milestoneCancel: milestoneImpact,
});
export const milestonePostponeResponse = pendingChangeResponse.extend({
  changeType: z.literal("MILESTONE_POSTPONE"),
  milestonePostpone: z.looseObject({
    previewBasis, milestone: ref, fromDate: date, toDate: date.nullable(), linkedTaskCount: count,
  }),
});
export const phaseSwitchResponse = pendingChangeResponse.extend({
  changeType: z.literal("PHASE_SWITCH"),
  phaseSwitch: z.looseObject({
    previewBasis,
    complete: z.array(z.looseObject({
      phase: ref, missingCount: count,
      exitConditions: z.array(z.looseObject({ condition: ref, hasEvidence: z.boolean(), valid: z.boolean() })),
    })),
    start: z.array(ref),
    goalActive: z.boolean(),
  }),
});
const conditionPair = z.looseObject({ content: text, referencedMilestone: ref.nullable() });
export const routeChangeResponse = pendingChangeResponse.extend({
  changeType: z.literal("ROUTE_CHANGE"),
  routeChange: z.looseObject({
    previewBasis,
    edits: z.array(z.looseObject({
      kind: text,
      phase: ref.nullable(),
      milestone: ref.nullable(),
      predecessor: ref.nullable(),
      successor: ref.nullable(),
      newPhaseName: text.nullable(),
      fromPhase: ref.nullable(),
      toPhase: ref.nullable(),
      conditionsBefore: z.array(conditionPair),
      conditionsAfter: z.array(conditionPair),
    })),
    successorImpacts: z.array(z.looseObject({ phase: ref, unblockedBy: z.array(ref), stillWaitingFor: z.array(ref) })),
    resultingRoute: z.array(z.looseObject({ phase: ref, status: phaseStatus, predecessors: z.array(ref) })),
    affectedTaskCount: count,
  }),
});
