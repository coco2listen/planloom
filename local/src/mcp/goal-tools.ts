import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import {
  createdGoalResponse, goalCancelResponse, goalDetailResponse, goalListResponse, goalPauseResponse,
  goalResumeResponse, milestoneCancelResponse, milestonePauseResponse, milestonePostponeResponse,
  milestoneResponse, milestoneResumeResponse, phaseResponse, phaseSwitchResponse, priority, routeChangeResponse,
  updatedGoalResponse,
} from "./goal-responses.js";
import type { WriteReadBack } from "./http.js";
import { history } from "./read-context.js";
import { pendingOutcome, proposalMetadata, readProposalCandidates } from "./pending-change-response.js";
import { goalNature } from "../protocol/goal.js";
import { goalStatus } from "./goal-status.js";
import { date, id, queryPath, uniqueFilter, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";
import { newGoalTaskDependency, taskFields, taskName } from "./task.js";

const name = z.string().min(1).max(200);
const description = z.string().max(4000).nullable().optional();
const content = z.string().min(1).max(2000);
const optionalDate = date.nullable().optional();
const baseVersion = version.describe("Latest version of the object being changed.");
const clientRef = z.string().min(1).max(64).describe("Reference to a new object in this request.");
const goalProperties = {
  description,
  currentLevel: description,
  expectedOutcome: description,
  completionCriteria: description,
  deadlineDate: optionalDate,
  resourceLimits: description,
  priority: priority.optional(),
  nature: goalNature.nullable().optional().describe("Goal nature explicitly provided by the user. Omit if unspecified."),
  progressNote: description.describe("Actual outcome progress the user reported. Include a proportion only with a reliable basis."),
  recentFocus: z.boolean().optional().describe("Current focus, independent of long-term priority. Multiple goals can be in focus."),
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
const newTask = z.strictObject({
  clientRef,
  name: taskName,
  ...taskFields,
  parentRef: clientRef.optional(),
  parentTaskId: id.optional(),
  dependencies: z.array(newGoalTaskDependency(clientRef)).optional(),
  attribution: z.strictObject({ phaseRef: clientRef.optional(), milestoneRef: clientRef.optional() }).optional()
    .describe("Required for a root task. Send an empty object for attribution to the new goal, or include a phase or milestone reference. Omit for a child task, which inherits its root attribution."),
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
  z.strictObject({
    kind: z.literal("ADD_TASK"),
    addTask: z.strictObject({ clientRef, name: taskName, parentTaskId: id.optional(),
      executionScope: description, completionCriteria: description }),
  }),
  z.strictObject({
    kind: z.literal("UPDATE_TASK_SCOPE"),
    updateTaskScope: z.strictObject({ taskId: id, baseVersion, executionScope: description, completionCriteria: description })
      .refine(edit => edit.executionScope !== undefined || edit.completionCriteria !== undefined,
        "Supply the task scope or completion criteria to change."),
  }),
  z.strictObject({
    kind: z.literal("CANCEL_TASK"),
    cancelTask: z.strictObject({ taskId: id, baseVersion }),
  }),
]);

type Read = Parameters<WriteReadBack>[0];

async function readGoal(goalId: string, read: Read) {
  const { data } = await read({ path: `/api/goals/${goalId}`, responses: { 200: goalDetailResponse } });
  return data;
}

async function readGoalHistory(goalId: string, read: Read) {
  return (await read({ path: `/api/history/GOAL/${goalId}`, responses: { 200: history } })).data;
}

async function readRouteTarget(target: "phase" | "milestone", targetId: string, read: Read) {
  const { data } = await read({
    path: queryPath("/api/goals", { status: "ALL", includeArchived: true }), responses: { 200: goalListResponse },
  });
  const id = BigInt(targetId).toString();
  for (const { goalId } of data.items) {
    const detail = await readGoal(goalId, read);
    const row = target === "phase"
      ? detail.phases.find(phase => phase.phaseId === id)
      : detail.milestones.find(milestone => milestone.milestoneId === id);
    if (row) return { goalReached: false, version: row.version,
      fields: { goalId, current: row, history: await readGoalHistory(goalId, read) } };
  }
}

const goalLifecycle = [
  { action: "pause", description: "Propose pausing an active goal for Web review.", schema: goalPauseResponse },
  { action: "resume", description: "Propose resuming a paused goal for Web review.", schema: goalResumeResponse },
  { action: "cancel", description: "Propose cancelling an active or paused goal for Web review.", schema: goalCancelResponse },
];
const updateMilestoneResponses = {
  200: z.looseObject({ outcome: z.literal("APPLIED"), milestone: milestoneResponse }),
  202: pendingOutcome(milestonePostponeResponse),
};
const milestoneLifecycle = [
  { action: "pause", description: "Propose pausing an unachieved milestone for Web review.", schema: milestonePauseResponse },
  { action: "resume", description: "Propose resuming a paused milestone for Web review.", schema: milestoneResumeResponse },
  { action: "cancel", description: "Propose cancelling an unachieved or paused milestone for Web review.", schema: milestoneCancelResponse },
];

export function registerGoalTools(server: McpServer) {
  registerReadTool(server, "list_goals", {
    description: "List goals matching optional filters. Status defaults to ACTIVE and PAUSED; use ALL alone for all statuses. Deadline RANGE requires both dates.",
    inputSchema: z.strictObject({
      q: z.string().min(1).max(200).optional(),
      status: uniqueFilter(z.enum([...goalStatus.options, "ALL"]), "Filter values must be unique."),
      priority: uniqueFilter(priority, "Filter values must be unique."),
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
    legacyIdempotency: false,
    description: "Create a goal with optional phases, milestones and tasks in one transaction. For a plan composed by the assistant, first show the complete proposal and obtain explicit confirmation and permission to save that version. A user-authorized goal can be saved before its nature, deadline, completion criteria or route are settled. Use unique clientRef values and corresponding reference fields to link new objects, including forward references.",
    inputSchema: z.strictObject({
      name,
      ...goalProperties,
      phases: z.array(newPhase).optional(),
      milestones: z.array(newMilestone).optional(),
      tasks: z.array(newTask).optional(),
    }),
    request: args => ({ path: "/api/goals", method: "POST", body: args, responses: { 201: createdGoalResponse } }),
    readBack: async ({ name }, read) => {
      const { data } = await read({
        path: queryPath("/api/goals", { q: name.trim(), status: "ALL", includeArchived: true }),
        responses: { 200: goalListResponse },
      });
      const matches = data.items.filter(goal => goal.name === name.trim());
      const candidates = await Promise.all(matches.slice(0, 5)
        .map(async ({ goalId }) => ({ current: await readGoal(goalId, read), history: await readGoalHistory(goalId, read) })));
      return { goalReached: false, fields: { candidates, matchedNames: matches.length } };
    },
  });

  registerWriteTool(server, "update_goal", {
    legacyIdempotency: false,
    description: "Update only supplied goal properties against the latest goal. Null clears nullable fields.",
    inputSchema: z.strictObject({ goalId: id, baseVersion: baseVersion.optional(), name: name.optional(), ...goalProperties })
      .refine(({ goalId, baseVersion, ...changes }) => Object.keys(changes).length > 0, "Supply a goal property to change.")
      .meta({ minProperties: 2 }),
    readBack: async ({ goalId, baseVersion, ...fields }, read) => {
      const { goal: current } = await readGoal(goalId, read);
      const selected = Object.entries(fields).filter(([, value]) => value !== undefined);
      return { goalReached: selected.every(([field, value]) => (current[field] ?? null) === value),
        version: current.version, fields: { submittedFields: Object.fromEntries(
          selected.map(([field]) => [field, current[field] ?? null])),
          history: await readGoalHistory(goalId, read) } };
    },
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}`, method: "PATCH", body,
      responses: { 200: updatedGoalResponse },
    }),
  });

  for (const { action, description, schema } of goalLifecycle) {
    const response = pendingOutcome(schema);
    registerWriteTool(server, `${action}_goal`, {
      legacyIdempotency: false,
      description,
      inputSchema: z.strictObject({ goalId: id, baseVersion, ...proposalMetadata }),
      readBack: ({ goalId }, read) => readProposalCandidates(read, "GOAL", goalId, "GOAL_" + action.toUpperCase()),
      outcome: "wrapped",
      request: ({ goalId, ...body }) => ({
        path: `/api/goals/${goalId}/${action}`, method: "POST", body, responses: { 202: response },
      }),
    });
  }

  registerWriteTool(server, "change_goal_route", {
    legacyIdempotency: false,
    description: "Propose atomic stage or task edits for Web confirmation. For a merge, revise the task that will continue and explicitly cancel obsolete work. For a split, revise the original scope and add the new work. Existing history and goal links stay on their original tasks. Read each shared task's affected goals before proposing. New subtasks inherit the existing parent's links; new root tasks belong to this goal.",
    readBack: async ({ goalId }, read) => {
      const candidates = await readProposalCandidates(read, "GOAL", goalId, "ROUTE_CHANGE");
      return { ...candidates, fields: { routeChanges: candidates.fields.proposals, nextCursor: candidates.fields.nextCursor } };
    },
    inputSchema: z.strictObject({ goalId: id, baseVersion, edits: z.array(routeEdit).min(1), ...proposalMetadata }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/route-changes`, method: "POST", body, responses: { 202: routeChangeResponse },
    }),
  });

  registerWriteTool(server, "create_phase", {
    legacyIdempotency: false,
    description: "Append a not-started phase to the goal. baseVersion is the goal's version.",
    inputSchema: z.strictObject({
      goalId: id, baseVersion, name, description, predecessorPhaseIds: z.array(id).optional(),
      exitConditions: z.array(phaseCondition).optional(),
    }),
    readBack: async ({ goalId }, read) => {
      const current = await readGoal(goalId, read);
      return { goalReached: false, version: current.goal.version,
        fields: { phases: current.phases, history: await readGoalHistory(goalId, read) } };
    },
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/phases`, method: "POST", body, responses: { 201: phaseResponse },
    }),
  });

  registerWriteTool(server, "update_phase", {
    legacyIdempotency: false,
    description: "Update only supplied phase properties. Supply baseVersion when replacing exit conditions of a not-started phase. Null clears the description.",
    inputSchema: z.strictObject({
      phaseId: id, baseVersion: baseVersion.optional(), name: name.optional(), description, exitConditions: z.array(phaseCondition).optional(),
    }).refine(({ phaseId, baseVersion, ...changes }) => Object.keys(changes).length > 0, "Supply a phase property to change.")
      .refine(args => args.exitConditions === undefined || args.baseVersion !== undefined, {
      path: ["baseVersion"], error: "Supply baseVersion when replacing conditions.",
    }).meta({ minProperties: 2, dependentRequired: { exitConditions: ["baseVersion"] } }),
    readBack: ({ phaseId }, read) => readRouteTarget("phase", phaseId, read),
    request: ({ phaseId, ...body }) => ({
      path: `/api/phases/${phaseId}`, method: "PATCH", body,
      responses: { 200: phaseResponse },
    }),
  });

  registerWriteTool(server, "switch_phase", {
    legacyIdempotency: false,
    description: "Propose completion and/or start of phases for Web review. Supply both ID lists (one may be empty) and the goal's baseVersion.",
    inputSchema: z.strictObject({
      goalId: id, baseVersion, completePhaseIds: z.array(id), startPhaseIds: z.array(id), ...proposalMetadata,
    }),
    readBack: ({ goalId }, read) => readProposalCandidates(read, "GOAL", goalId, "PHASE_SWITCH"),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/phase-switches`, method: "POST", body, responses: { 202: phaseSwitchResponse },
    }),
  });

  registerWriteTool(server, "create_milestone", {
    legacyIdempotency: false,
    description: "Create a milestone in a goal, optionally attached to a phase of the goal.",
    inputSchema: z.strictObject({ goalId: id, phaseId: id.optional(), ...milestoneFields, expectedDate: date.optional() }),
    readBack: async ({ goalId }, read) => {
      const current = await readGoal(goalId, read);
      return { goalReached: false, version: current.goal.version,
        fields: { milestones: current.milestones, history: await readGoalHistory(goalId, read) } };
    },
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/milestones`, method: "POST", body, responses: { 201: milestoneResponse },
    }),
  });

  registerWriteTool(server, "update_milestone", {
    legacyIdempotency: false,
    description: "Update only supplied milestone properties. Supply baseVersion when replacing outcome conditions. The service compares against the current expected date. Postponing or clearing it must be the only business change and requires Web review. Use proposal metadata only for postponement.",
    inputSchema: z.strictObject({
      milestoneId: id, baseVersion: baseVersion.optional(), ...milestoneFields, name: name.optional(), expectedDate: optionalDate, ...proposalMetadata,
    }).refine(({ name, description, conditions, expectedDate, aiNote, supersedesPendingChangeId }) => {
      if (aiNote !== undefined || supersedesPendingChangeId !== undefined) {
        return expectedDate !== undefined && name === undefined && description === undefined && conditions === undefined;
      }
      return [name, description, conditions, expectedDate].some(field => field !== undefined);
    }, "Supply a milestone property to change. Proposal metadata is only applicable to a date-only postponement.")
      .refine(args => args.conditions === undefined || args.baseVersion !== undefined, {
      path: ["baseVersion"], error: "Supply baseVersion when replacing conditions.",
    }).meta({ minProperties: 2, dependentRequired: { conditions: ["baseVersion"] } }),
    outcome: "wrapped",
    appliedField: "milestone",
    readBack: async ({ milestoneId, expectedDate }, read) => {
      const current = await readRouteTarget("milestone", milestoneId, read);
      if (expectedDate === undefined) return current;
      const candidates = await readProposalCandidates(read, "MILESTONE", milestoneId, "MILESTONE_POSTPONE");
      return { ...candidates, fields: { ...current?.fields, ...candidates.fields }, version: current?.version };
    },
    request: ({ milestoneId, ...body }) => ({
      path: `/api/milestones/${milestoneId}`,
      method: "PATCH",
      body,
      responses: updateMilestoneResponses,
    }),
  });

  for (const { action, description, schema } of milestoneLifecycle) {
    const response = pendingOutcome(schema);
    registerWriteTool(server, `${action}_milestone`, {
      legacyIdempotency: false,
      description,
      inputSchema: z.strictObject({ milestoneId: id, baseVersion, ...proposalMetadata }),
      readBack: ({ milestoneId }, read) => readProposalCandidates(read, "MILESTONE", milestoneId, "MILESTONE_" + action.toUpperCase()),
      outcome: "wrapped",
      request: ({ milestoneId, ...body }) => ({
        path: `/api/milestones/${milestoneId}/${action}`, method: "POST", body, responses: { 202: response },
      }),
    });
  }
}
