import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { date, id, queryPath, text, version } from "./schemas.js";
import { pendingChangeResponse } from "./rule-create.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const priority = z.enum(["HIGH", "MEDIUM", "LOW"]);
const status = z.enum(["TODO", "PAUSED", "COMPLETED", "CANCELLED"]);
const minutes = z.int32().positive();
const taskName = text.min(1).max(200);
const taskText = text.max(4000).nullable().optional();
const taskFields = {
  description: taskText,
  activityTagId: id.optional(),
  priority: priority.optional(),
  dueDate: date.nullable().optional(),
  estimatedMinutes: minutes.nullable().optional(),
  completionCriteria: taskText,
  executionScope: taskText,
  materials: taskText,
  steps: taskText,
  needsReview: z.boolean().optional(),
};
const dependency = z.strictObject({
  dependsOnTaskId: id,
  unmetReason: text.min(1).max(2000).optional(),
});
const attribution = z.strictObject({
  goalId: id,
  phaseId: id.optional(),
  milestoneId: id.optional(),
});

const taskSummary = z.looseObject({ taskId: id, name: text, status, priority });
const task = taskSummary.extend({
  version,
  description: text.nullable(),
  dueDate: date.nullable(),
  estimatedMinutes: minutes.nullable(),
  needsReview: z.boolean(),
});
const goalRef = z.looseObject({ id, name: text.nullable(), type: z.literal("GOAL"), deleted: z.boolean() });
const taskDetail = z.looseObject({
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
  pendingChanges: z.array(pendingChangeResponse),
});
const correctionProposal = z.looseObject({
  outcome: z.literal("PENDING_CHANGE"),
  pendingChange: pendingChangeResponse.extend({
    changeType: z.literal("TASK_ATTRIBUTION_CORRECTION"),
    taskAttributionCorrection: z.looseObject({
      dateFrom: date,
      dateTo: date,
      fromGoal: goalRef,
      toGoal: goalRef.nullable(),
      segmentCount: version,
      dayCount: version,
      totalSeconds: version.nullable(),
    }),
  }),
});

function uniqueFilter<T extends z.ZodType<string>>(item: T) {
  return z.array(item).min(1).refine(values => new Set(values).size === values.length, "Values must be unique.")
    .meta({ uniqueItems: true }).optional();
}

export function registerTaskTools(server: McpServer) {
  registerReadTool(server, "list_tasks", {
    description: "List matching tasks once each. Filters are combined across dimensions. Status defaults to TODO and PAUSED.",
    inputSchema: z.strictObject({
      q: text.min(1).max(200).optional(),
      goalIds: uniqueFilter(id),
      includeIndependent: z.boolean().optional().describe("Include tasks without goals alongside the selected goals."),
      activityTagIds: uniqueFilter(id),
      priority: uniqueFilter(priority),
      deadline: z.enum(["OVERDUE", "DUE_WITHIN_7_DAYS", "NONE", "RANGE"]).optional(),
      deadlineFrom: date.optional().describe("Inclusive first date. Required with deadline RANGE."),
      deadlineTo: date.optional().describe("Inclusive last date. Required with deadline RANGE."),
      status: uniqueFilter(status.or(z.literal("ALL"))).describe("Use ALL on its own."),
      started: z.enum(["STARTED", "NOT_STARTED"]).optional(),
      includeArchived: z.boolean().optional(),
      schedulable: z.boolean().optional(),
      includeUnmetPredecessors: z.boolean().optional().describe("Include direct predecessors that are not completed."),
      sort: z.enum(["DUE_DATE", "PRIORITY", "LAST_EXECUTED", "UPDATED_AT", "NAME"]).optional(),
    }),
    request: args => ({
      path: queryPath("/api/tasks", args),
      responses: { 200: z.looseObject({ items: z.array(taskSummary), total: version }) },
    }),
  });

  registerReadTool(server, "get_task_detail", {
    description: "Read a task with its version, relationships, current goal attributions, recent execution days and pending changes.",
    inputSchema: z.strictObject({ taskId: id }),
    request: ({ taskId }) => ({ path: `/api/tasks/${taskId}`, responses: { 200: taskDetail } }),
  });

  registerWriteTool(server, "create_task", {
    description: "Create a task with optional parent, dependencies or goal attributions. A subtask inherits its root task's goal attributions.",
    inputSchema: z.strictObject({
      name: taskName,
      ...taskFields,
      parentTaskId: id.optional(),
      dependencies: z.array(dependency).optional(),
      attributions: z.array(attribution).optional(),
    }),
    request: body => ({ path: "/api/tasks", method: "POST", body, responses: { 201: task } }),
  });

  registerWriteTool(server, "update_task", {
    description: "Modify task fields using its current version. Null clears nullable fields. Dependencies replace the entire list when supplied.",
    inputSchema: z.strictObject({
      taskId: id,
      baseVersion: version,
      name: taskName.optional(),
      ...taskFields,
      parentTaskId: id.nullable().optional(),
      clearOwnAttributions: z.literal(true).optional()
        .describe("Required when assigning a parent to a root task that has its own attributions."),
      dependencies: z.array(dependency).optional(),
    }).refine(args => Object.keys(args).length > 2, "Supply at least one field to update.")
      .meta({ minProperties: 3 }),
    request: ({ taskId, ...body }) => ({ path: `/api/tasks/${taskId}`, method: "PATCH", body, responses: { 200: task } }),
  });

  const transitions = {
    pause: "Pause a TODO task. Subtasks keep their status.",
    resume: "Resume a PAUSED task to TODO. Subtasks keep their status.",
    cancel: "Cancel a TODO or PAUSED task. Subtasks keep their status.",
    restore: "Restore a CANCELLED task to TODO. Subtasks keep their status.",
  };
  for (const [action, description] of Object.entries(transitions)) {
    registerWriteTool(server, `${action}_task`, {
      description,
      inputSchema: z.strictObject({ taskId: id, baseVersion: version }),
      request: ({ taskId, baseVersion }) => ({
        path: `/api/tasks/${taskId}/${action}`,
        method: "POST",
        body: { baseVersion },
        responses: { 200: task },
      }),
    });
  }

  registerWriteTool(server, "update_task_attributions", {
    description: "Replace the current goal attributions of a root task. Use an empty list for an independent task. Historical investment stays unchanged.",
    inputSchema: z.strictObject({ taskId: id, baseVersion: version, attributions: z.array(attribution) }),
    request: ({ taskId, ...body }) => ({
      path: `/api/tasks/${taskId}/attributions`, method: "PUT", body, responses: { 200: task },
    }),
  });

  registerWriteTool(server, "correct_task_attribution_history", {
    description: "Propose a historical attribution correction for Web review. The inclusive business date range and old and new goals are returned in the pending change.",
    inputSchema: z.strictObject({
      taskId: id,
      baseVersion: version,
      dateFrom: date,
      dateTo: date,
      fromGoalId: id,
      toGoalId: id.nullable().describe("A current goal of this task, or null to remove the old attribution."),
      aiNote: text.min(1).max(2000).optional(),
      supersedesPendingChangeId: id.optional().describe("ID of the pending correction to replace, when requested."),
    }),
    outcome: "wrapped",
    request: ({ taskId, ...body }) => ({
      path: `/api/tasks/${taskId}/attribution-corrections`, method: "POST", body, responses: { 202: correctionProposal },
    }),
  });
}
