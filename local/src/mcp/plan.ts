import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { date, id, queryPath, text, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const dispositionKind = z.enum(["CONTINUE", "DEFER", "PAUSE", "CANCEL"]);
const activityCategory = z.enum(["TASK", "LIFE"]);
const review = z.strictObject({ reviewSequenceId: id, round: z.int32().positive() });
const disposition = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("DEFER"), notBeforeDate: date.nullable().optional() }),
  z.strictObject({ kind: dispositionKind.exclude(["DEFER"]), notBeforeDate: z.null().optional() }),
]);
const localTime = z.strictObject({
  local: text.regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  offsetMinutes: z.int().min(-1080).max(1080).nullable().optional(),
});
const plannedTime = z.strictObject({ start: localTime, end: localTime });
const workIntent = z.enum(["OUTCOME", "PARTICIPATION"]);
const placement = { activityTagId: id, timeRange: plannedTime, aiReason: text.max(2000).nullable().optional() };
const workIntentInput = workIntent.nullish().describe("Outcome to finish or work advanced through the user’s own participation. Do not schedule passive waiting or background processing as work.");
const scheduledItemInput = z.discriminatedUnion("kind", [
  z.strictObject({
    ...placement, kind: z.literal("TASK"), taskId: id, review: z.null().optional(), workIntent: workIntentInput,
  }),
  z.strictObject({
    ...placement,
    kind: z.literal("REVIEW"),
    review,
    taskId: id.nullish().describe("If specified, must match the task linked to the review sequence."),
    workIntent: workIntentInput,
  }),
  z.strictObject({
    ...placement, kind: z.literal("LIFE"),
    taskId: z.null().optional(), review: z.null().optional(), workIntent: z.null().optional(),
  }),
]);
const planItemChange = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("ADD"), item: scheduledItemInput }),
  z.strictObject({ kind: z.literal("MOVE"), planItemId: id, timeRange: plannedTime }),
  z.strictObject({ kind: z.literal("REMOVE"), planItemId: id }),
]);
const forDate = z.strictObject({ businessDate: date });

export function registerPlanTools(server: McpServer) {
  registerReadTool(server, "get_business_day_settings", {
    description: "Read the current and next business dates with their actual time intervals, business timezone and boundary.",
    inputSchema: z.strictObject({}),
    request: () => ({ path: "/api/settings/business-day" }),
  });
  registerReadTool(server, "get_day_plan", {
    description: "Read one business date's formal plan, schedule track, free slots, execution status and unplanned activities. Existing ordinary plan items show current dependencyLock sources when blocked and remain eligible to start timing, mark in progress or move on that day under the usual execution rules.",
    inputSchema: forDate,
    request: ({ businessDate }) => ({ path: `/api/days/${businessDate}` }),
  });
  registerWriteTool(server, "create_day_plan", {
    description: "After the user confirms the schedule, save the first formal plan for today or a future business date.",
    inputSchema: forDate.extend({ items: z.array(scheduledItemInput) }),
    request: ({ businessDate, ...body }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan`, body, status: 201,
    }),
  });
  registerWriteTool(server, "apply_plan_item_change", {
    description: "Add, move or remove one item in a formal plan for today or a future business date.",
    inputSchema: z.strictObject({ businessDate: date, change: planItemChange }),
    request: ({ businessDate, change }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan-item-changes`, body: change,
    }),
  });
  registerReadTool(server, "get_effective_schedule", {
    description: "Read effective time slots, budget and current focus/rest settings for an inclusive range of at most 31 business dates. Adjust one date's routine on its Planloom Web day plan at /day/<businessDate>.",
    inputSchema: z.strictObject({ from: date, to: date }),
    request: query => ({ path: queryPath("/api/schedule/effective", query) }),
  });
  registerReadTool(server, "list_activity_tags", {
    description: "List task and life activity tags. Disabled tags are excluded by default.",
    inputSchema: z.strictObject({ category: activityCategory.optional(), includeDisabled: z.boolean().optional() }),
    request: query => ({ path: queryPath("/api/activity-tags", query) }),
  });
  registerWriteTool(server, "update_plan_item_disposition", {
    description: "Save or clear the user's disposition for a formal plan item on a business date that has started.",
    inputSchema: z.strictObject({ planItemId: id, baseVersion: version.optional(), disposition: disposition.nullable() }),
    request: ({ planItemId, ...body }) => ({ method: "PATCH", path: `/api/plan-items/${planItemId}/disposition`, body }),
  });
  registerWriteTool(server, "update_unplanned_activity_disposition", {
    description: "Save or clear the user's disposition for a task-linked unplanned activity on a business date that has started.",
    inputSchema: z.strictObject({ unplannedActivityId: id, baseVersion: version.optional(), disposition: disposition.nullable() }),
    request: ({ unplannedActivityId, ...body }) => ({ method: "PATCH", path: `/api/unplanned-activities/${unplannedActivityId}/disposition`, body }),
  });
}
