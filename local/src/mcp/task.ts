import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { priority } from "../protocol/goal.js";
import { minutes, reviewSequence, status, task, taskCandidateList, taskDetailCore, taskList, taskWriteResult } from "../protocol/task.js";
import { date, id, queryPath, text, uniqueFilter } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

export const taskName = text.min(1).max(200).describe("Name the work. Add its scope or intended result if the name alone is too broad.");
const taskText = text.max(4000).nullable().optional();
export const taskFields = {
  description: taskText.describe("Task context. Optional recommended order can be recorded here without adding a hard predecessor."),
  activityTagId: id.optional(),
  priority: priority.optional().describe("Current priority, independent of recommended order and hard predecessors."),
  dueDate: date.nullable().optional(),
  estimatedMinutes: minutes.nullable().optional().describe("Estimated work time in minutes, if known."),
  completionCriteria: taskText.describe("Intended result or requirements explicitly set by the user."),
  executionScope: taskText.describe("Work scope and conditions to check before scheduling, including partial results that do not warrant a separate task."),
  materials: taskText,
  steps: taskText,
  needsReview: z.boolean().optional(),
};
const unmetReason = text.min(1).max(2000)
  .regex(/[^\u0000-\u0020\u007f-\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/)
  .describe("Concrete reason why the predecessor blocks work.");
const newDependency = z.strictObject({ dependsOnTaskId: id, unmetReason });
const dependency = z.strictObject({
  dependsOnTaskId: id,
  unmetReason: unmetReason.optional().describe("Required for a new predecessor. Omit for an existing predecessor to retain its recorded reason."),
});
export const newGoalTaskDependency = (clientRef: z.ZodType<string>) => z.union([
  z.strictObject({ taskRef: clientRef, unmetReason }),
  z.strictObject({ taskId: id, unmetReason }),
]);
const taskDetail = z.looseObject(taskDetailCore);

export function registerTaskTools(server: McpServer) {
  registerReadTool(server, "list_tasks", {
    description: "List matching tasks once each. Supply the owning goal IDs and includeScope to compare current phase ownership, scope and intended results before creating tasks. Filters are combined across dimensions. Status defaults to TODO and PAUSED; use ALL to include completed and cancelled candidates.",
    inputSchema: z.strictObject({
      q: text.min(1).max(200).optional(),
      goalIds: uniqueFilter(id).describe("Match any selected owning goal."),
      includeScope: z.boolean().optional().describe("Include each task’s description, work scope and intended result."),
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
      responses: { 200: args.includeScope ? taskCandidateList : taskList },
    }),
  });

  registerReadTool(server, "get_task_detail", {
    description: "Read task scope, current phase and goal, relationships, recent execution, and review sequences.",
    inputSchema: z.strictObject({ taskId: id }),
    request: ({ taskId }) => ({ path: `/api/tasks/${taskId}`, responses: { 200: taskDetail } }),
  });

  registerWriteTool(server, "record_task_learning_completion", {
    description: "Save an explicitly authorized learning completion and its actual business date on the original task. Use a topic only for a whole completed topic. Do not infer completion from a plan or time spent. This does not complete the task, record time, or confirm a review round.",
    inputSchema: z.strictObject({
      taskId: id,
      businessDate: date.describe("Actual business date the user finished learning this scope."),
      topic: text.min(1).max(200).regex(/\S/).optional().describe("Completed topic name. Omit only when the whole task was learned."),
      content: text.min(1).max(4000).regex(/\S/).describe("What the user explicitly reported learning."),
    }),
    request: ({ taskId, ...body }) => ({
      path: `/api/tasks/${taskId}/learning-completion`, method: "PUT", body,
      responses: { 200: reviewSequence, 201: reviewSequence },
    }),
  });

  registerWriteTool(server, "create_task", {
    description: "Create a task for work with a clear scope or intended result. Add hard predecessors only when they block the work. Supply the owning phase when adding work to a goal. Compare existing tasks and other drafts and reuse an existing task for the same deliverable. Similar names and shared materials can describe separate deliverables.",
    inputSchema: z.strictObject({
      name: taskName,
      ...taskFields,
      parentTaskId: id.optional(),
      dependencies: z.array(newDependency).optional(),
      phaseId: id.optional().describe("The single owning phase. Independent tasks may omit it."),
    }),
    request: body => ({ path: "/api/tasks", method: "POST", body, responses: { 201: task } }),
  });

  registerWriteTool(server, "update_task", {
    description: "Update only the supplied task fields. Null clears nullable fields. Confirm material scope, relationship or ownership changes with the user.",
    inputSchema: z.strictObject({
      taskId: id,
      name: taskName.optional(),
      ...taskFields,
      waitingFor: text.min(1).max(2000).nullable().optional().describe("External reply or event the task is waiting for. Null clears it."),
      parentTaskId: id.nullable().optional(),
      phaseId: id.nullable().optional(),
      dependencies: z.array(dependency).optional().describe("Replace hard predecessors. An empty list removes all of them."),
    }).refine(({ taskId, ...fields }) => Object.keys(fields).length > 0, "Supply at least one field to update.")
      .meta({ minProperties: 2 }),
    request: ({ taskId, ...body }) => ({
      path: `/api/tasks/${taskId}`, method: "PATCH", body,
      responses: { 200: taskWriteResult },
    }),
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
      inputSchema: z.strictObject({ taskId: id }),
      request: ({ taskId }) => ({
        path: `/api/tasks/${taskId}/${action}`,
        method: "POST",
        responses: { 200: task },
      }),
    });
  }
}
