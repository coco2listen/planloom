import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import {
  createdGoalResponse, goalCancelResponse, goalDetailResponse, goalListResponse, goalPauseResponse,
  goalResumeResponse, goalStatus, milestoneCancelResponse, milestonePauseResponse, milestonePostponeResponse,
  milestoneResponse, milestoneResumeResponse, phaseResponse, phaseSwitchResponse, priority, routeChangeResponse,
  updatedGoalResponse,
} from "./goal-responses.js";
import { date, id, queryPath, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const name = z.string().min(1).max(200);
const description = z.string().max(4000).nullable().optional();
const content = z.string().min(1).max(2000);
const optionalDate = date.nullable().optional();
const baseVersion = version.describe("Latest version of the object being changed.");
const clientRef = z.string().min(1).max(64).describe("Reference to a new object in this request.");
const proposal = { aiNote: content.optional(), supersedesPendingChangeId: id.optional() };
const goalProperties = {
  description,
  currentLevel: description,
  expectedOutcome: description,
  completionCriteria: description,
  deadlineDate: optionalDate,
  resourceLimits: description,
  priority: priority.optional(),
};
const milestoneCondition = z.strictObject({ content });
const phaseCondition = milestoneCondition.extend({ referencedMilestoneId: id.optional() });
const milestoneFields = {
  name,
  description,
  conditions: z.array(milestoneCondition).optional(),
};
const newPhase = z.strictObject({
  clientRef,
  name,
  description,
  predecessorRefs: z.array(clientRef).optional(),
  exitConditions: z.array(milestoneCondition.extend({ referencedMilestoneRef: clientRef.optional() })).optional(),
});
const newMilestone = z.strictObject({
  ...milestoneFields,
  clientRef,
  phaseRef: clientRef.optional(),
  expectedDate: date.optional(),
});
const taskDependency = z.union([
  z.strictObject({ taskRef: clientRef, unmetReason: content.optional() }),
  z.strictObject({ taskId: id, unmetReason: content.optional() }),
]);
const newTask = z.strictObject({
  clientRef,
  name,
  description,
  activityTagId: id.optional(),
  priority: priority.optional(),
  dueDate: optionalDate,
  estimatedMinutes: z.int32().positive().nullable().optional(),
  completionCriteria: description,
  executionScope: description,
  materials: description,
  steps: description,
  needsReview: z.boolean().optional(),
  parentRef: clientRef.optional(),
  parentTaskId: id.optional(),
  dependencies: z.array(taskDependency).optional(),
  attribution: z.strictObject({ phaseRef: clientRef.optional(), milestoneRef: clientRef.optional() }).optional()
    .describe("For a root task directly under the new goal, send an empty object. Add a phase or milestone reference when applicable. Omission creates a standalone root task. Child tasks inherit attribution."),
}).refine(({ parentRef, parentTaskId, attribution }) =>
  !(parentRef && parentTaskId) && !(attribution && (parentRef || parentTaskId)),
  "Use at most one parent reference. Only root tasks can carry an attribution.");

const phaseRef = z.union([z.strictObject({ phaseId: id }), z.strictObject({ clientRef })]);
const routeEdit = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("ADD_PHASE"),
    addPhase: z.strictObject({ clientRef, name, description, exitConditions: z.array(phaseCondition).optional() }),
  }),
  z.strictObject({ kind: z.literal("CANCEL_PHASE"), cancelPhase: z.strictObject({ phaseId: id }) }),
  z.strictObject({
    kind: z.literal("ADD_PRECEDENCE"),
    addPrecedence: z.strictObject({ predecessor: phaseRef, successor: phaseRef }),
  }),
  z.strictObject({
    kind: z.literal("REMOVE_PRECEDENCE"),
    removePrecedence: z.strictObject({ predecessorPhaseId: id, successorPhaseId: id }),
  }),
  z.strictObject({
    kind: z.literal("REPLACE_PHASE_EXIT_CONDITIONS"),
    replacePhaseExitConditions: z.strictObject({ phase: phaseRef, conditions: z.array(phaseCondition) }),
  }),
  z.strictObject({
    kind: z.literal("REPLACE_MILESTONE_CONDITIONS"),
    replaceMilestoneConditions: z.strictObject({ milestoneId: id, conditions: z.array(milestoneCondition) }),
  }),
  z.strictObject({
    kind: z.literal("MOVE_MILESTONE"),
    moveMilestone: z.strictObject({ milestoneId: id, phase: phaseRef.nullable() }),
  }),
]);

const goalLifecycle = [
  { action: "pause", description: "Propose pausing an active goal for Web review.", schema: goalPauseResponse },
  { action: "resume", description: "Propose resuming a paused goal for Web review.", schema: goalResumeResponse },
  { action: "cancel", description: "Propose cancelling an active or paused goal for Web review.", schema: goalCancelResponse },
];
const milestoneLifecycle = [
  { action: "pause", description: "Propose pausing an unachieved milestone for Web review.", schema: milestonePauseResponse },
  { action: "resume", description: "Propose resuming a paused milestone for Web review.", schema: milestoneResumeResponse },
  { action: "cancel", description: "Propose cancelling an unachieved or paused milestone for Web review.", schema: milestoneCancelResponse },
];

const pendingOutcome = <S extends z.ZodType>(schema: S) =>
  z.looseObject({ outcome: z.literal("PENDING_CHANGE"), pendingChange: schema });

function uniqueFilters<T extends z.ZodType>(item: T) {
  return z.array(item).min(1).refine(items => new Set(items).size === items.length, "Filter values must be unique.")
    .meta({ uniqueItems: true }).optional();
}

export function registerGoalTools(server: McpServer) {
  registerReadTool(server, "list_goals", {
    description: "List goals matching optional filters. Status defaults to ACTIVE and PAUSED; use ALL alone for all statuses. Deadline RANGE requires both dates.",
    inputSchema: z.strictObject({
      q: z.string().min(1).max(200).optional(),
      status: uniqueFilters(z.enum([...goalStatus.options, "ALL"])),
      priority: uniqueFilters(priority),
      deadline: z.enum(["OVERDUE", "DUE_WITHIN_7_DAYS", "NONE", "RANGE"]).optional(),
      deadlineFrom: date.optional(),
      deadlineTo: date.optional(),
      includeArchived: z.boolean().optional(),
      includeDependencyBlockers: z.boolean().optional().describe("Include direct dependency blockers when all TODO tasks for a goal are locked."),
      sort: z.enum(["PRIORITY", "DEADLINE", "UPDATED_AT", "CREATED_AT", "INVESTMENT", "NAME"]).optional(),
    }),
    request: args => ({ path: queryPath("/api/goals", args), responses: { 200: goalListResponse } }),
  });

  registerReadTool(server, "get_goal_detail", {
    description: "Read a goal with its route, milestones, progress, pending changes and recent history.",
    inputSchema: z.strictObject({ goalId: id }),
    request: ({ goalId }) => ({ path: `/api/goals/${goalId}`, responses: { 200: goalDetailResponse } }),
  });

  registerWriteTool(server, "create_goal", {
    description: "Create a goal with optional phases, milestones and tasks in one transaction. For a plan composed by the assistant, first show the complete proposal and obtain explicit confirmation and permission to save that version. If the goal, acceptance criteria or plan still need to be decided, keep the operation read-only. Use unique clientRef values and corresponding reference fields to link new objects, including forward references.",
    inputSchema: z.strictObject({
      name,
      ...goalProperties,
      phases: z.array(newPhase).optional(),
      milestones: z.array(newMilestone).optional(),
      tasks: z.array(newTask).optional(),
    }),
    request: args => ({ path: "/api/goals", method: "POST", body: args, responses: { 201: createdGoalResponse } }),
  });

  registerWriteTool(server, "update_goal", {
    description: "Update ordinary goal properties using its current version. Omit unchanged fields and send null to clear a nullable field.",
    inputSchema: z.strictObject({ goalId: id, baseVersion, name: name.optional(), ...goalProperties })
      .refine(({ goalId, baseVersion, ...changes }) => Object.keys(changes).length > 0, "Supply a goal property to change.")
      .meta({ minProperties: 3 }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}`, method: "PATCH", body, responses: { 200: updatedGoalResponse },
    }),
  });

  for (const { action, description, schema } of goalLifecycle) {
    registerWriteTool(server, `${action}_goal`, {
      description,
      inputSchema: z.strictObject({ goalId: id, baseVersion, ...proposal }),
      outcome: "wrapped",
      request: ({ goalId, ...body }) => ({
        path: `/api/goals/${goalId}/${action}`, method: "POST", body, responses: { 202: pendingOutcome(schema) },
      }),
    });
  }

  registerWriteTool(server, "change_goal_route", {
    description: "Propose major route edits together for Web review. Each edit takes the field block named by its kind.",
    inputSchema: z.strictObject({ goalId: id, baseVersion, edits: z.array(routeEdit).min(1), ...proposal }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/route-changes`, method: "POST", body, responses: { 202: routeChangeResponse },
    }),
  });

  registerWriteTool(server, "create_phase", {
    description: "Append a not-started phase to the goal. baseVersion is the goal's version.",
    inputSchema: z.strictObject({
      goalId: id, baseVersion, name, description, predecessorPhaseIds: z.array(id).optional(),
      exitConditions: z.array(phaseCondition).optional(),
    }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/phases`, method: "POST", body, responses: { 201: phaseResponse },
    }),
  });

  registerWriteTool(server, "update_phase", {
    description: "Update a phase's name or description, or replace a not-started phase's exit conditions. baseVersion is the phase's version.",
    inputSchema: z.strictObject({
      phaseId: id, baseVersion, name: name.optional(), description, exitConditions: z.array(phaseCondition).optional(),
    }).refine(({ phaseId, baseVersion, ...changes }) => Object.keys(changes).length > 0, "Supply a phase property to change.")
      .meta({ minProperties: 3 }),
    request: ({ phaseId, ...body }) => ({
      path: `/api/phases/${phaseId}`, method: "PATCH", body, responses: { 200: phaseResponse },
    }),
  });

  registerWriteTool(server, "switch_phase", {
    description: "Propose completion and/or start of phases for Web review. Supply both ID lists (one may be empty) and the goal's baseVersion.",
    inputSchema: z.strictObject({
      goalId: id, baseVersion, completePhaseIds: z.array(id), startPhaseIds: z.array(id), ...proposal,
    }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/phase-switches`, method: "POST", body, responses: { 202: phaseSwitchResponse },
    }),
  });

  registerWriteTool(server, "create_milestone", {
    description: "Create a milestone in a goal, optionally attached to a phase of the goal.",
    inputSchema: z.strictObject({ goalId: id, phaseId: id.optional(), ...milestoneFields, expectedDate: date.optional() }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/milestones`, method: "POST", body, responses: { 201: milestoneResponse },
    }),
  });

  registerWriteTool(server, "update_milestone", {
    description: "Update ordinary milestone properties. Postponing or clearing an existing date must be the only business change and requires Web review. Use proposal metadata only for postponement.",
    inputSchema: z.strictObject({
      milestoneId: id, baseVersion, ...milestoneFields, name: name.optional(), expectedDate: optionalDate, ...proposal,
    }).refine(({ name, description, conditions, expectedDate, aiNote, supersedesPendingChangeId }) => {
      if (aiNote !== undefined || supersedesPendingChangeId !== undefined) {
        return expectedDate !== undefined && name === undefined && description === undefined && conditions === undefined;
      }
      return [name, description, conditions, expectedDate].some(field => field !== undefined);
    }, "Supply a milestone property to change. Proposal metadata is only applicable to a date-only postponement.")
      .meta({ minProperties: 3 }),
    outcome: "wrapped",
    request: ({ milestoneId, ...body }) => ({
      path: `/api/milestones/${milestoneId}`,
      method: "PATCH",
      body,
      responses: {
        200: z.looseObject({ outcome: z.literal("APPLIED"), milestone: milestoneResponse }),
        202: pendingOutcome(milestonePostponeResponse),
      },
    }),
  });

  for (const { action, description, schema } of milestoneLifecycle) {
    registerWriteTool(server, `${action}_milestone`, {
      description,
      inputSchema: z.strictObject({ milestoneId: id, baseVersion, ...proposal }),
      outcome: "wrapped",
      request: ({ milestoneId, ...body }) => ({
        path: `/api/milestones/${milestoneId}/${action}`, method: "POST", body, responses: { 202: pendingOutcome(schema) },
      }),
    });
  }
}
