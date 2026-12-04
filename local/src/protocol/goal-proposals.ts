import { z } from "zod/v4";
import { goalStatus, milestoneStatus, phaseStatus } from "./goal.js";
import { pendingChangeCore } from "./pending-change.js";
import { date, id, reference as ref, text, version as count, type KnownFields } from "./primitives.js";

const previewBasis = z.string().regex(/^pv1:[0-9a-f]{64}$/);
const pendingChangeInvalidation = z.looseObject({
  pendingChangeId: id,
  changeType: pendingChangeCore.changeType,
  target: ref.extend({ type: z.enum(["GOAL", "MILESTONE"]) }),
});
export const goalImpact = z.looseObject({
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
export const milestoneImpact = z.looseObject({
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
export const milestonePostpone = z.looseObject({
  previewBasis, milestone: ref, fromDate: date, toDate: date.nullable(), linkedTaskCount: count,
});
export const phaseSwitch = z.looseObject({
  previewBasis,
  complete: z.array(z.looseObject({
    phase: ref, missingCount: count,
    exitConditions: z.array(z.looseObject({ condition: ref, hasEvidence: z.boolean(), valid: z.boolean() })),
  })),
  start: z.array(ref),
  goalActive: z.boolean(),
});
const conditionPair = z.looseObject({ content: text, referencedMilestone: ref.nullable() });
export const routeChange = z.looseObject({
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
  taskEdits: z.array(z.looseObject({
    kind: z.enum(["ADD_TASK", "UPDATE_TASK_SCOPE", "CANCEL_TASK"]),
    task: ref,
    parent: ref.nullable(),
    affectedGoals: z.array(ref),
    dependentTasks: z.array(ref),
    blockedDescendants: z.array(ref).optional(),
    scopeBefore: text.nullable(),
    scopeAfter: text.nullable(),
    criteriaBefore: text.nullable(),
    criteriaAfter: text.nullable(),
  })).optional(),
});

// Web 的普通影响引用只读取 ID 和名称，类型明确的引用保留其原有判别字段。
type BriefReferences<T> = T extends (infer Item)[]
  ? BriefReferences<Item>[]
  : T extends { type: string; id: string; name: string | null; deleted: boolean }
    ? string extends T['type'] ? Pick<T, 'id' | 'name'> : T
    : T extends object ? { [Field in keyof T]: BriefReferences<T[Field]> } : T;

type Preview<T extends z.ZodType> = BriefReferences<KnownFields<z.output<T>>>;

export type GoalImpactBase = Preview<typeof goalImpact>;
export type MilestoneImpactBase = Preview<typeof milestoneImpact>;
export type MilestonePostpone = Preview<typeof milestonePostpone>;
export type PhaseSwitchBase = Preview<typeof phaseSwitch>;
export type RouteChangeBase = Preview<typeof routeChange>;
