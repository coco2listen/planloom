import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { priority } from "../protocol/goal.js";
import { attributionCorrection, minutes, reviewSequence, status, task, taskCandidateList, taskDetailCore, taskList, taskWriteResult } from "../protocol/task.js";
import { date, id, queryPath, reference, text, uniqueFilter, version } from "./schemas.js";
import { history } from "./read-context.js";
import { pendingChangeResponse, pendingOutcome, proposalMetadata, readProposalCandidates } from "./pending-change-response.js";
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
// 与 OpenAPI、HTTP 一致，排除 Unicode 空白、C0/C1 控制符和 BOM。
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
const attribution = z.strictObject({
  goalId: id,
  phaseId: id.optional(),
  milestoneId: id.optional(),
});

const canonicalOptionalId = (value: string | undefined) => value === undefined ? null : BigInt(value).toString();

const taskDetail = z.looseObject({ ...taskDetailCore, pendingChanges: z.array(pendingChangeResponse) });
const taskFieldReadBack = task.extend({
  parent: reference.nullable(),
  activityTag: z.object({ activityTagId: id }).nullable(),
  completionCriteria: z.string().nullable(),
  executionScope: z.string().nullable(),
  materials: z.string().nullable(),
  steps: z.string().nullable(),
});
const taskRecovery = taskDetail.extend({
  task: taskFieldReadBack,
  predecessors: z.array(z.object({ task: reference, unmetReason: z.object({ text: z.string() }).nullish() })),
});
const correctionProposal = pendingOutcome(pendingChangeResponse.safeExtend({
  changeType: z.literal("TASK_ATTRIBUTION_CORRECTION"),
  taskAttributionCorrection: attributionCorrection,
}));

export function registerTaskTools(server: McpServer) {
  registerReadTool(server, "list_tasks", {
    description: "List matching tasks once each. Supply the owning and related goal IDs and includeScope to compare attributions, scope and intended results before creating tasks. Filters are combined across dimensions. Status defaults to TODO and PAUSED; use ALL to include completed and cancelled candidates.",
    inputSchema: z.strictObject({
      q: text.min(1).max(200).optional(),
      goalIds: uniqueFilter(id).describe("Match any selected owning or related goal."),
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
    description: "Read the task scope, version, root, relationships and each current goal attribution with its phase and milestone. Use these facts to review which goals a shared task edit affects. Also includes recent execution days, recorded learning and review sequences, and pending changes.",
    inputSchema: z.strictObject({ taskId: id }),
    request: ({ taskId }) => ({ path: `/api/tasks/${taskId}`, responses: { 200: taskDetail } }),
  });

  registerWriteTool(server, "record_task_learning_completion", {
    legacyIdempotency: false,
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
    readBack: async ({ taskId, topic, businessDate, content }, read) => {
      const { data } = await read({ path: `/api/tasks/${taskId}`, responses: { 200: taskDetail } });
      const actual = data.review?.sequences.find(sequence => sequence.learningCompletion
        && sequence.learningCompletion.topic === topic?.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, ""));
      return {
        goalReached: actual?.baseBusinessDate === businessDate && actual.learningCompletion?.content === content,
        fields: { learningCompletion: actual?.learningCompletion ?? null, businessDate: actual?.baseBusinessDate ?? null },
        version: actual?.version,
      };
    },
  });

  registerWriteTool(server, "create_task", {
    legacyIdempotency: false,
    description: "Create a task for work with a clear scope or intended result. Add hard predecessors only when they block the work. Supply one or more goal attributions for a root task. A subtask inherits attributions from its root task. Compare the owning and related goals and other drafts in this batch; reuse an existing task for the same deliverable. Similar names and shared materials can describe separate deliverables.",
    inputSchema: z.strictObject({
      name: taskName,
      ...taskFields,
      parentTaskId: id.optional(),
      dependencies: z.array(newDependency).optional(),
      attributions: z.array(attribution).optional().describe("Required for a root task; omit for a subtask."),
    }),
    request: body => ({ path: "/api/tasks", method: "POST", body, responses: { 201: task } }),
    readBack: async ({ name, parentTaskId, attributions }, read) => {
      const { data } = await read({
        path: queryPath("/api/tasks", { q: name.trim(), status: "ALL", includeArchived: true, includeScope: true,
          goalIds: attributions?.map(({ goalId }) => goalId) }),
        responses: { 200: taskCandidateList },
      });
      const candidates = await Promise.all(data.items.filter(row => row.name === name.trim()).slice(0, 5)
        .map(async ({ taskId }) => ({
          current: (await read({ path: `/api/tasks/${taskId}`, responses: { 200: taskRecovery } })).data,
          history: (await read({ path: `/api/history/TASK/${taskId}`, responses: { 200: history } })).data,
        })));
      return { goalReached: false, fields: { candidates, parentTaskId: parentTaskId ?? null, attributions: attributions ?? null } };
    },
  });

  registerWriteTool(server, "update_task", {
    legacyIdempotency: false,
    description: "Update only the supplied task fields. Null clears nullable fields. Before adjusting shared work, read its current attributions and consider the impact on those goals. A parent change or dependency-list replacement requires baseVersion. Success includes the original operationId and the current task.",
    inputSchema: z.strictObject({
      taskId: id,
      baseVersion: version.optional().describe("Required when changing parentTaskId or replacing dependencies."),
      name: taskName.optional(),
      ...taskFields,
      waitingFor: text.min(1).max(2000).nullable().optional().describe("External reply or event the task is waiting for. Null clears it."),
      parentTaskId: id.nullable().optional().describe("Move to an attributed task tree. Detaching a subtask without its own goal attribution is rejected."),
      clearOwnAttributions: z.literal(true).optional()
        .describe("Required when assigning a parent to a root task that has its own attributions."),
      dependencies: z.array(dependency).optional().describe("Replace hard predecessors. An empty list removes all of them."),
    }).superRefine(({ taskId, baseVersion, clearOwnAttributions, ...fields }, ctx) => {
      if (!Object.keys(fields).length) {
        ctx.addIssue({ code: "custom", message: "Supply at least one field to update." });
      }
      if (baseVersion === undefined && (fields.parentTaskId !== undefined || fields.dependencies !== undefined)) {
        ctx.addIssue({ code: "custom", path: ["baseVersion"], message: "Supply baseVersion for a task relationship change." });
      }
    }).meta({ minProperties: 2, dependentRequired: { parentTaskId: ["baseVersion"], dependencies: ["baseVersion"] } }),
    readBack: async ({ taskId, baseVersion, parentTaskId, clearOwnAttributions, dependencies, ...fields }, read) => {
      const { data: detail } = await read({
        path: `/api/tasks/${taskId}`, responses: { 200: taskRecovery },
      });
      const { task: current } = detail;
      if (BigInt(current.taskId) !== BigInt(taskId)) return;
      const requested = { ...fields,
        activityTagId: fields.activityTagId === undefined ? undefined : BigInt(fields.activityTagId).toString(),
      };
      const values: Record<string, unknown> = {
        ...current,
        activityTagId: current.activityTag?.activityTagId ?? null,
        waitingFor: current.waitingFor ?? null,
      };
      const selected = Object.entries(requested).filter(([, value]) => value !== undefined);
      const relationship = parentTaskId !== undefined || dependencies !== undefined;
      const parentsMatch = parentTaskId === undefined || (current.parent?.id ?? null) === (parentTaskId === null ? null : BigInt(parentTaskId).toString());
      const actualPredecessors = new Map(detail.predecessors.map(row => [row.task.id, row.unmetReason?.text]));
      const dependenciesMatch = dependencies === undefined || (
        dependencies.length === actualPredecessors.size
        && new Set(dependencies.map(row => BigInt(row.dependsOnTaskId).toString())).size === dependencies.length
        && dependencies.every(row => {
          const predecessor = BigInt(row.dependsOnTaskId).toString();
          return actualPredecessors.has(predecessor)
            && (row.unmetReason === undefined || actualPredecessors.get(predecessor) === row.unmetReason);
        }));
      return {
        goalReached: parentsMatch && dependenciesMatch && (!clearOwnAttributions || detail.inheritedFromRoot)
          && selected.every(([field, value]) => values[field] === value),
        fields: { ...Object.fromEntries(selected.map(([field]) => [field, values[field]])),
          ...(relationship ? { parent: current.parent, predecessors: detail.predecessors,
            attributions: detail.attributions, inheritedFromRoot: detail.inheritedFromRoot } : {}),
          history: (await read({ path: `/api/history/TASK/${taskId}`, responses: { 200: history } })).data,
        },
        version: current.version,
      };
    },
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
      legacyIdempotency: false,
      description,
      inputSchema: z.strictObject({ taskId: id, baseVersion: version }),
      readBack: async ({ taskId }, read) => {
        const { data: { task: current } } = await read({
          path: `/api/tasks/${taskId}`, responses: { 200: taskDetail },
        });
        const desiredStatus = action === "pause" ? "PAUSED" : action === "cancel" ? "CANCELLED" : "TODO";
        return { goalReached: current.status === desiredStatus, version: current.version, fields: {
          status: current.status, history: (await read({ path: `/api/history/TASK/${taskId}`, responses: { 200: history } })).data,
        } };
      },
      request: ({ taskId, baseVersion }) => ({
        path: `/api/tasks/${taskId}/${action}`,
        method: "POST",
        body: { baseVersion },
        responses: { 200: task },
      }),
    });
  }

  registerWriteTool(server, "update_task_attributions", {
    legacyIdempotency: false,
    description: "Replace the full set of current goal attributions of a root task, retaining at least one goal. First read get_task_detail and review all affected goals, phases and milestones. Submit its version as baseVersion. Historical attributions and execution stay unchanged.",
    inputSchema: z.strictObject({ taskId: id, baseVersion: version, attributions: z.array(attribution) }),
    readBack: async ({ taskId, attributions }, read) => {
      const { data: current } = await read({
        path: `/api/tasks/${taskId}`,
        responses: { 200: z.object({ task: taskDetailCore.task, attributions: taskDetailCore.attributions,
          inheritedFromRoot: taskDetailCore.inheritedFromRoot }) },
      });
      if (BigInt(current.task.taskId) !== BigInt(taskId)) return;
      const proposed = new Map(attributions.map(row => [BigInt(row.goalId).toString(), row]));
      return {
        goalReached: !current.inheritedFromRoot && proposed.size === attributions.length
          && attributions.length === current.attributions.length && current.attributions.every(({ goal, phase, milestone }) => {
            const row = proposed.get(goal.id);
            return row !== undefined && (phase?.id ?? null) === canonicalOptionalId(row.phaseId)
              && (milestone?.id ?? null) === canonicalOptionalId(row.milestoneId);
          }),
        fields: { attributions: current.attributions, inheritedFromRoot: current.inheritedFromRoot,
          history: (await read({ path: `/api/history/TASK/${taskId}`, responses: { 200: history } })).data },
        version: current.task.version,
      };
    },
    request: ({ taskId, ...body }) => ({
      path: `/api/tasks/${taskId}/attributions`, method: "PUT", body, responses: { 200: task },
    }),
  });

  registerWriteTool(server, "correct_task_attribution_history", {
    legacyIdempotency: false,
    description: "Propose a historical attribution correction for Web review. The pending change reports the proposed dates and goals. Check the current execution segments and their materialized goal memberships in Planloom Web.",
    inputSchema: z.strictObject({
      taskId: id,
      baseVersion: version,
      dateFrom: date,
      dateTo: date,
      fromGoalId: id,
      toGoalId: id.nullable().describe("A current goal of this task, or null to remove the old attribution."),
      ...proposalMetadata,
      supersedesPendingChangeId: proposalMetadata.supersedesPendingChangeId.describe("ID of the pending correction to replace, when requested."),
    }),
    outcome: "wrapped",
    readBack: async ({ taskId, dateFrom, dateTo, fromGoalId, toGoalId }, read) => {
      const candidates = await readProposalCandidates(read, "TASK", taskId, "TASK_ATTRIBUTION_CORRECTION");
      return { ...candidates, fields: { ...candidates.fields, scope: { taskId, dateFrom, dateTo, fromGoalId, toGoalId },
        currentEffect: "VERIFY_SEGMENT_ATTRIBUTION_IN_WEB",
        history: (await read({ path: `/api/history/TASK/${taskId}`, responses: { 200: history } })).data } };
    },
    request: ({ taskId, ...body }) => ({
      path: `/api/tasks/${taskId}/attribution-corrections`, method: "POST", body, responses: { 202: correctionProposal },
    }),
  });
}
