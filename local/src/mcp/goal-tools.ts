import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { createdGoalResponse, goalDetailResponse } from "./goal-responses.js";
import { goal, goalListResponse, goalNature, goalStatus, phaseResponse, priority, updatedGoalResponse } from "../protocol/goal.js";
import { date, id, queryPath, uniqueFilter } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";
import { newGoalTaskDependency, taskFields, taskName } from "./task.js";

const name = z.string().min(1).max(200);
const description = z.string().max(4000).nullable().optional();
const optionalDate = date.nullable().optional();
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
const newPhase = z.strictObject({
  clientRef,
  name,
  description,
  predecessorRefs: z.array(clientRef).optional(),
  expectedDate: date.optional(),
});
const newTask = z.strictObject({
  clientRef,
  name: taskName,
  ...taskFields,
  parentRef: clientRef.optional(),
  parentTaskId: id.optional(),
  dependencies: z.array(newGoalTaskDependency(clientRef)).optional(),
  phaseRef: clientRef,
}).refine(({ parentRef, parentTaskId }) => !(parentRef && parentTaskId), "Use at most one parent reference.");

const phaseRef = z.union([z.strictObject({ phaseId: id }), z.strictObject({ clientRef })]);
const routeEdit = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("ADD_PHASE"),
    addPhase: z.strictObject({ clientRef, name, description, expectedDate: date.optional() }),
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
    kind: z.literal("ADD_TASK"),
    addTask: z.strictObject({ clientRef, name: taskName, parentTaskId: id.optional(), phase: phaseRef,
      executionScope: description, completionCriteria: description }),
  }),
  z.strictObject({
    kind: z.literal("UPDATE_TASK_SCOPE"),
    updateTaskScope: z.strictObject({ taskId: id, executionScope: description, completionCriteria: description })
      .refine(edit => edit.executionScope !== undefined || edit.completionCriteria !== undefined,
        "Supply the task scope or completion criteria to change."),
  }),
  z.strictObject({
    kind: z.literal("CANCEL_TASK"),
    cancelTask: z.strictObject({ taskId: id }),
  }),
]);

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
    description: "Read a goal with its phases, dependencies and progress.",
    inputSchema: z.strictObject({ goalId: id }),
    request: ({ goalId }) => ({ path: `/api/goals/${goalId}`, responses: { 200: goalDetailResponse } }),
  });

  registerWriteTool(server, "create_goal", {
    description: "Create a goal with optional phases and tasks in one transaction. For a plan composed by the assistant, first show the complete proposal and obtain explicit confirmation and permission to save that version. A user-authorized goal can be saved before its nature, deadline, completion criteria or route are settled. Use unique clientRef values and corresponding reference fields to link new objects, including forward references.",
    inputSchema: z.strictObject({
      name,
      ...goalProperties,
      phases: z.array(newPhase).optional(),
      tasks: z.array(newTask).optional(),
    }),
    request: args => ({ path: "/api/goals", method: "POST", body: args, responses: { 201: createdGoalResponse } }),
  });

  registerWriteTool(server, "update_goal", {
    description: "Update only supplied goal properties against the latest goal. Null clears nullable fields.",
    inputSchema: z.strictObject({ goalId: id, name: name.optional(), ...goalProperties })
      .refine(({ goalId, ...changes }) => Object.keys(changes).length > 0, "Supply a goal property to change.")
      .meta({ minProperties: 2 }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}`, method: "PATCH", body,
      responses: { 200: updatedGoalResponse },
    }),
  });

  for (const action of ["pause", "resume", "cancel"] as const) {
    registerWriteTool(server, `${action}_goal`, {
      description: `Apply the user's confirmed decision to ${action} this goal.`,
      inputSchema: z.strictObject({ goalId: id }),
      request: ({ goalId }) => ({
        path: `/api/goals/${goalId}/${action}`, method: "POST",
        responses: { 200: z.looseObject({ outcome: z.literal("APPLIED"), goal }) },
      }),
    });
  }

  registerWriteTool(server, "change_goal_route", {
    description: "Apply confirmed phase and task route edits atomically. Specify the owning phase for each new task.",
    inputSchema: z.strictObject({ goalId: id, edits: z.array(routeEdit).min(1) }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/route-changes`, method: "POST", body, responses: { 200: goalDetailResponse },
    }),
  });

  registerWriteTool(server, "create_phase", {
    description: "Append a not-started phase to the goal.",
    inputSchema: z.strictObject({
      goalId: id, name, description, predecessorPhaseIds: z.array(id).optional(),
      expectedDate: date.optional(),
    }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/phases`, method: "POST", body, responses: { 201: phaseResponse },
    }),
  });

  registerWriteTool(server, "update_phase", {
    description: "Update the supplied phase properties. Null clears the description or expected date.",
    inputSchema: z.strictObject({
      phaseId: id, name: name.optional(), description, expectedDate: optionalDate, predecessorPhaseIds: z.array(id).optional(),
    }).refine(({ phaseId, ...changes }) => Object.keys(changes).length > 0, "Supply a phase property to change.")
      .meta({ minProperties: 2 }),
    request: ({ phaseId, ...body }) => ({
      path: `/api/phases/${phaseId}`, method: "PATCH", body,
      responses: { 200: phaseResponse },
    }),
  });

  registerWriteTool(server, "switch_phase", {
    description: "Start the phases the user selected. Phase completion is derived from task completion.",
    inputSchema: z.strictObject({
      goalId: id, startPhaseIds: z.array(id),
    }),
    request: ({ goalId, ...body }) => ({
      path: `/api/goals/${goalId}/phase-switches`, method: "POST", body, responses: { 200: goalDetailResponse },
    }),
  });
}
