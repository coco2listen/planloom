import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { date, id, queryPath, text, timeRange, timestamp, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const actions = z.array(text);
const timestampRange = { startAt: timestamp, endAt: timestamp };
const dayInterval = z.looseObject({ businessDate: date, durationMinutes: z.int().positive(), ...timestampRange });
const dayConfig = z.looseObject({ effectiveFromDate: date, zoneId: text, zoneDisplayName: text, boundaryTime: text });
const businessDaySettings = z.looseObject({
  configuration: dayConfig, currentBusinessDay: dayInterval, nextBusinessDay: dayInterval,
});

const kind = z.enum(["TASK", "REVIEW", "LIFE"]);
const dispositionKind = z.enum(["CONTINUE", "DEFER", "PAUSE", "CANCEL"]);
const activityCategory = z.enum(["TASK", "LIFE"]);
const activityTag = z.looseObject({
  activityTagId: id, category: activityCategory, name: text,
  colorKey: text.nullable(), builtinCode: text.nullable(),
});
const freeSlot = z.looseObject({ ...timestampRange, activityTag: activityTag.nullable() });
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
const planItemChangeInput = z.strictObject({ businessDate: date, change: planItemChange });
const scheduledItem = z.looseObject({
  planItemId: id, kind, activityTag, timeRange, title: text,
  task: z.looseObject({ taskId: id }).nullish(), review: z.looseObject({ reviewSequenceId: id, round: z.int32().positive() }).nullish(),
  workIntent: workIntent.optional(),
});
const executionStatus = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "INCOMPLETE"]);
export const savedDisposition = z.strictObject({ kind: dispositionKind, notBeforeDate: date.nullable() });
export const planItem = scheduledItem.extend({
  plannedMinutes: version,
  execution: z.looseObject({
    status: executionStatus, version, actualSeconds: version.nullable(),
    disposition: savedDisposition.optional(),
  }),
});
export const unplannedActivity = z.looseObject({
  unplannedActivityId: id, version, name: text, activityTag,
  disposition: savedDisposition.optional(),
});
export const businessDay = z.looseObject({
  businessDate: date, zoneId: text, ...timestampRange,
  scheduleConfigured: z.boolean(), planLayerFrozen: z.boolean(), relation: text,
  allowedActions: actions, blockedActions: z.array(z.looseObject({ action: text, reason: text })),
});
export const formalPlan = z.looseObject({ businessDate: date, itemCount: version, lifeItemCount: version, publishedAt: timestamp });
const dayPlan = z.looseObject({
  day: businessDay,
  formalPlan: formalPlan.nullish(),
  items: z.array(planItem), unplannedActivities: z.array(unplannedActivity),
  scheduleTrack: z.array(z.looseObject({ timeRange })), freeSlots: z.array(freeSlot),
  statusCounts: z.looseObject({ notStarted: version, inProgress: version, completed: version }),
});
const effectiveScheduleSource = z.enum(["BASE_TEMPLATE", "EXCEPTION", "UNCONFIGURED", "UNSCHEDULED", "MIXED"]);
const scheduleDay = z.looseObject({
  businessDate: date, ...timestampRange, configured: z.boolean(),
  source: effectiveScheduleSource,
  exceptionId: id.nullable(),
  slots: z.array(z.looseObject({
    timeRange, startLocal: text, endLocal: text, anchoredStart: z.boolean(), anchoredEnd: z.boolean(),
    activityTag: activityTag.nullable(), fixedOccupied: z.boolean(), allocatable: z.boolean(),
    source: effectiveScheduleSource,
    continuedFrom: text.nullable(), continuesUntil: text.nullable(),
  })),
  budget: z.looseObject({
    allocatableMinutes: version.nullable(), fixedOccupiedMinutes: version,
    byTag: z.array(z.looseObject({ activityTag, minutes: version })),
  }),
});
const scheduleSettings = {
  focusMinutes: z.int().positive(),
  restMinutes: version,
  researchAdviceEnabled: z.boolean(),
};
const effectiveSchedule = z.looseObject({ days: z.array(scheduleDay), ...scheduleSettings });
const tags = z.looseObject({
  items: z.array(activityTag.extend({ includeInPlan: z.boolean(), disabledAt: timestamp.nullable(), allowedActions: actions })),
  total: version,
});
const forDate = z.strictObject({ businessDate: date });

const createDayPlanInput = forDate.extend({
  items: z.array(scheduledItemInput),
});
const createDayPlanReceipt = z.looseObject({ formalPlan, items: z.array(planItem) });
const planItemChangeReceipt = z.looseObject({ businessDate: date, planItemId: id, item: planItem.nullish() });

export function registerPlanTools(server: McpServer) {
  registerReadTool(server, "get_business_day_settings", {
    description: "Read the current and next business dates with their actual time intervals, business timezone and boundary.",
    inputSchema: z.strictObject({}),
    request: () => ({ path: "/api/settings/business-day", responses: { 200: businessDaySettings } }),
  });
  registerReadTool(server, "get_day_plan", {
    description: "Read one business date's formal plan, schedule track, free slots, execution status and unplanned activities.",
    inputSchema: forDate,
    request: ({ businessDate }) => ({ path: `/api/days/${businessDate}`, responses: { 200: dayPlan } }),
  });
  registerWriteTool(server, "create_day_plan", {
    description: "After the user confirms the schedule, save the first formal plan for today or a future business date.",
    inputSchema: createDayPlanInput,
    request: ({ businessDate, ...body }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan`, body, responses: { 201: createDayPlanReceipt },
    }),
  });
  registerWriteTool(server, "apply_plan_item_change", {
    description: "Add, move or remove one item in a formal plan for today or a future business date.",
    inputSchema: planItemChangeInput,
    request: ({ businessDate, change }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan-item-changes`, body: change,
      responses: { 200: planItemChangeReceipt },
    }),
  });
  registerReadTool(server, "get_effective_schedule", {
    description: "Read effective time slots, budget and current focus/rest settings for an inclusive range of at most 31 business dates. Adjust one date's routine on its Planloom Web day plan at /day/<businessDate>.",
    inputSchema: z.strictObject({ from: date, to: date }),
    request: query => ({ path: queryPath("/api/schedule/effective", query), responses: { 200: effectiveSchedule } }),
  });
  registerReadTool(server, "list_activity_tags", {
    description: "List task and life activity tags. Disabled tags are excluded by default.",
    inputSchema: z.strictObject({ category: activityCategory.optional(), includeDisabled: z.boolean().optional() }),
    request: query => ({ path: queryPath("/api/activity-tags", query), responses: { 200: tags } }),
  });
  registerWriteTool(server, "update_plan_item_disposition", {
    description: "Save or clear the user's disposition for a formal plan item on a business date that has started.",
    inputSchema: z.strictObject({ planItemId: id, baseVersion: version.optional(), disposition: disposition.nullable() }),
    request: ({ planItemId, ...body }) => ({
      method: "PATCH", path: `/api/plan-items/${planItemId}/disposition`,
      body, responses: { 200: planItem },
    }),
  });
  registerWriteTool(server, "update_unplanned_activity_disposition", {
    description: "Save or clear the user's disposition for a task-linked unplanned activity on a business date that has started.",
    inputSchema: z.strictObject({ unplannedActivityId: id, baseVersion: version.optional(), disposition: disposition.nullable() }),
    request: ({ unplannedActivityId, ...body }) => ({
      method: "PATCH", path: `/api/unplanned-activities/${unplannedActivityId}/disposition`,
      body, responses: { 200: unplannedActivity },
    }),
  });
}
