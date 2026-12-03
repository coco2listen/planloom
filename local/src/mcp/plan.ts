import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { PlanloomError, requestPlanloom } from "./http.js";
import { date, id, queryPath, text, timeRange, timestamp, version } from "./schemas.js";
import { registerPlanloomTool, registerReadTool } from "./tools.js";
import { registerWriteTool, requestId, writePlanloom } from "./write.js";

const actions = z.array(text);
const timestampRange = { startAt: timestamp, endAt: timestamp };
const dayInterval = z.looseObject({ businessDate: date, durationMinutes: z.int().positive(), ...timestampRange });
const dayConfig = z.looseObject({ effectiveFromDate: date, zoneId: text, zoneDisplayName: text, boundaryTime: text });
const businessDaySettings = z.looseObject({
  current: dayConfig, currentBusinessDay: dayInterval, nextBusinessDay: dayInterval,
  lastSaved: dayConfig, version, allowedActions: actions,
  blockedActions: z.array(z.looseObject({ action: text, reason: text })),
});

const kind = z.enum(["TASK", "REVIEW", "LIFE"]);
const dispositionKind = z.enum(["CONTINUE", "DEFER", "PAUSE", "CANCEL"]);
const activityCategory = z.enum(["TASK", "LIFE"]);
const activityTag = z.looseObject({
  activityTagId: id, category: activityCategory, name: text,
  colorKey: text.nullable(), builtinCode: text.nullable(),
});
const freeSlot = z.looseObject({ ...timestampRange, activityTag: activityTag.nullable() });
const review = z.strictObject({ reviewSequenceId: id, round: z.int().min(1).max(5) });
const disposition = z.strictObject({ kind: dispositionKind, notBeforeDate: date.nullable().optional() });
const localTime = z.strictObject({
  local: text.regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  offsetMinutes: z.int().min(-1080).max(1080).nullable().optional(),
});
const plannedTime = z.strictObject({ start: localTime, end: localTime });
const scheduledItemInput = {
  kind, activityTagId: id, taskId: id.optional(), review: review.optional(),
  timeRange: plannedTime, aiReason: text.max(2000).nullable(),
};
const draftItemInput = z.strictObject({ planItemId: id.optional(), ...scheduledItemInput });
const planItemChange = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("ADD"), item: z.strictObject(scheduledItemInput) }),
  z.strictObject({ kind: z.literal("MOVE"), planItemId: id, timeRange: plannedTime }),
  z.strictObject({ kind: z.literal("REMOVE"), planItemId: id, basePlanVersion: version }),
]);
const planItemChangeInput = z.strictObject({ businessDate: date, requestId, change: planItemChange });
const dayPlanReplanInput = z.strictObject({
  businessDate: date, requestId, changes: z.array(planItemChange).min(1),
});
const dayPlanReplanReceipt = z.strictObject({
  planId: id, affectedPlanItemIds: z.array(id), versionNo: z.int().positive().nullable(),
});
const planItemChangeReceipt = z.strictObject({ planId: id, planItemId: id, versionNo: z.int().positive().nullable() });
const draftStatus = z.enum(["ACTIVE", "PUBLISHED", "REJECTED"]);
const scheduledItem = z.looseObject({
  planItemId: id, kind, activityTag, timeRange, title: text,
});
const draftItem = scheduledItem.extend({ plannedMinutes: version, aiReason: text.nullable(), allowedActions: actions });
const draft = z.looseObject({
  draftId: id, businessDate: date, draftVersion: version, expired: z.boolean(),
  items: z.array(draftItem), schedulingConflicts: z.array(z.looseObject({ type: text, planItemIds: z.array(id) })),
  scheduleConfigured: z.boolean(), allowedActions: actions, freeSlots: z.array(freeSlot),
  blockedActions: z.array(z.looseObject({ action: text, reason: text })),
});
const draftRevision = z.looseObject({
  revisionId: id, revisionNo: z.int().positive(), kind: z.enum(["AI_GENERATED", "AI_UPDATED", "WEB_EDIT"]),
  change: z.looseObject({ channel: text, changedAt: timestamp, clientLabel: text.nullable() }),
  items: z.array(scheduledItem), aiSummary: text.nullable(),
  unscheduledTasks: z.array(z.looseObject({ reason: text })),
});
const draftHistory = z.looseObject({
  items: z.array(z.looseObject({
    draft: z.looseObject({ draftId: id, status: draftStatus }),
    revisions: z.array(draftRevision),
  })),
  nextCursor: text.nullable(), total: version,
});
const executionStatus = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "INCOMPLETE"]);
const savedDisposition = disposition.extend({ notBeforeDate: date.nullable() });
const dispositionChange = z.looseObject({
  channel: z.enum(["WEB", "MCP", "SYSTEM"]), changedAt: timestamp, clientLabel: text.nullable(),
});
export const planItem = scheduledItem.extend({
  planVersion: version, plannedMinutes: version,
  execution: z.looseObject({
    status: executionStatus, version, actualSeconds: version.nullable(),
    disposition: savedDisposition.optional(), dispositionChange: dispositionChange.optional(),
  }),
});
export const unplannedActivity = z.looseObject({
  unplannedActivityId: id, version, name: text, activityTag,
  disposition: savedDisposition.optional(), dispositionChange: dispositionChange.optional(),
});
export const businessDay = z.looseObject({
  businessDate: date, zoneId: text, ...timestampRange,
  scheduleConfigured: z.boolean(), planLayerFrozen: z.boolean(), relation: text,
  allowedActions: actions, blockedActions: z.array(z.looseObject({ action: text, reason: text })),
});
const dayPlan = z.looseObject({
  day: businessDay,
  items: z.array(planItem), unplannedActivities: z.array(unplannedActivity),
  scheduleTrack: z.array(z.looseObject({ timeRange })), freeSlots: z.array(freeSlot),
  statusCounts: z.looseObject({ notStarted: version, inProgress: version, completed: version }),
});
const effectiveScheduleSource = z.enum(["BASE_TEMPLATE", "WEEKDAY_OVERRIDE", "EXCEPTION", "UNCONFIGURED", "UNSCHEDULED", "MIXED"]);
const scheduleDay = z.looseObject({
  businessDate: date, ...timestampRange, configured: z.boolean(),
  source: effectiveScheduleSource,
  templateVersionId: id.nullable(), exceptionId: id.nullable(),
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

function scheduleData(value: z.output<typeof effectiveSchedule> | z.output<typeof legacySchedule>) {
  const missingFields = Object.keys(scheduleSettings).filter(field => !Object.hasOwn(value, field));
  if (missingFields.length) {
    throw new PlanloomError("response", {
      type: "urn:planloom:problem:schedule-settings-unavailable",
      status: 502,
      code: "INVALID_SERVICE_RESPONSE",
      title: "作息规划设置缺失",
      detail: `服务响应缺少 ${missingFields.join("、")}。请将服务和 MCP 更新到支持契约 1.2.0 的版本。`,
      missingFields,
    });
  }
  return value;
}

const legacySchedule = effectiveSchedule.partial({
  focusMinutes: true, restMinutes: true, researchAdviceEnabled: true,
});
const tags = z.looseObject({
  items: z.array(activityTag.extend({ version, includeInPlan: z.boolean(), disabledAt: timestamp.nullable(), allowedActions: actions })),
  total: version,
});
const forDate = z.strictObject({ businessDate: date });

const activeDraft = draft.nullable();
const createDayPlanInput = forDate.extend({
  requestId,
  items: z.array(z.strictObject(scheduledItemInput)),
});
const createDayPlanReceipt = z.strictObject({ planId: id, versionNo: z.literal(1) });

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
    description: "After the user confirms the exact schedule, save it as version 1 of the next business date's formal plan. Supply a fresh requestId for a new request and reuse it with identical input to retry.",
    inputSchema: createDayPlanInput,
    request: ({ businessDate, requestId, ...body }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan`, body,
      headers: { "Idempotency-Key": requestId }, responses: { 201: createDayPlanReceipt },
    }),
  });
  registerPlanloomTool(server, "get_create_day_plan_result", {
    description: "Look up a formal first-version save without writing. Send the original businessDate, requestId and items. Null data means it has not committed.",
    inputSchema: createDayPlanInput,
  }, true, ({ businessDate, requestId, ...body }, signal) => writePlanloom({
    method: "POST", path: `/api/days/${businessDate}/plan/result`, body, signal,
    headers: { "Idempotency-Key": requestId }, responses: { 200: createDayPlanReceipt.nullable() },
  }));
  registerReadTool(server, "get_draft", {
    description: "Read the active draft, scheduling conflicts and free slots of one business date. Returns null if there is no active draft. Review and publish in Planloom Web at /day/<businessDate>/draft.",
    inputSchema: forDate,
    request: ({ businessDate }) => ({ path: `/api/days/${businessDate}/draft`, responses: { 200: activeDraft } }),
  });
  registerReadTool(server, "list_draft_revisions", {
    description: "List drafts of a date, newest first, with all revisions and their sources. Page by draft.",
    inputSchema: forDate.extend({
      status: draftStatus.optional(), before: text.optional(), limit: z.int().min(1).max(10).optional(),
    }),
    request: ({ businessDate, ...query }) => ({
      path: queryPath(`/api/days/${businessDate}/draft-revisions`, query), responses: { 200: draftHistory },
    }),
  });
  registerWriteTool(server, "replace_draft", {
    description: "Save the next business date's whole candidate draft. Set both draftId and baseDraftVersion to null for the first draft; keep planItemId for existing items. Avoid fixed occupations and do not auto-schedule in unscheduled spans.",
    inputSchema: forDate.extend({
      draftId: id.nullable(), baseDraftVersion: version.nullable(), items: z.array(draftItemInput),
      unscheduledTasks: z.array(z.strictObject({ taskId: id, reason: text.min(1).max(2000) })),
      aiSummary: text.max(4000).nullable(),
    }),
    request: ({ businessDate, ...body }) => ({
      method: "PUT", path: `/api/days/${businessDate}/draft`, body, responses: { 200: draft, 201: draft },
    }),
  });
  registerWriteTool(server, "apply_plan_item_change", {
    description: "Add, move or remove one specified item from the next business date's formal plan. Use the latest planItemId for moves and removals, and the current planVersion as basePlanVersion for a removal. Use the same requestId with identical input to replay the original receipt.",
    inputSchema: planItemChangeInput,
    request: ({ businessDate, requestId, change }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan-item-changes`, body: change,
      headers: { "Idempotency-Key": requestId }, responses: { 200: planItemChangeReceipt },
    }),
  });
  registerPlanloomTool(server, "read_plan_item_change_result", {
    description: "Look up a single-item change without writing. Send the original businessDate, change and requestId. Null data means it has not committed.",
    inputSchema: planItemChangeInput,
  }, true, ({ businessDate, requestId, change }, signal) => writePlanloom({
    method: "POST", path: `/api/days/${businessDate}/plan-item-changes/result`, body: change, signal,
    headers: { "Idempotency-Key": requestId }, responses: { 200: planItemChangeReceipt.nullable() },
  }));
  registerWriteTool(server, "apply_day_plan_replan", {
    description: "After the user confirms the exact additions, moves and removals, apply them together to the next business date's formal plan. Preserve unlisted items. One invalid change rejects the whole batch. Use a fresh requestId for a new batch and reuse it with identical input to retry.",
    inputSchema: dayPlanReplanInput,
    request: ({ businessDate, requestId, changes }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan-replans`, body: { changes },
      headers: { "Idempotency-Key": requestId }, responses: { 200: dayPlanReplanReceipt },
    }),
  });
  registerPlanloomTool(server, "read_day_plan_replan_result", {
    description: "Look up the original replan receipt without writing. Send the original businessDate, changes and requestId. Null data means it has not committed.",
    inputSchema: dayPlanReplanInput,
  }, true, ({ businessDate, requestId, changes }, signal) => writePlanloom({
    method: "POST", path: `/api/days/${businessDate}/plan-replans/result`, body: { changes }, signal,
    headers: { "Idempotency-Key": requestId }, responses: { 200: dayPlanReplanReceipt.nullable() },
  }));
  registerPlanloomTool(server, "get_effective_schedule", {
    description: "Read effective time slots, budget and current focus/rest settings for an inclusive range of at most 31 business dates. Adjust one date's routine on its Planloom Web day plan at /day/<businessDate>.",
    inputSchema: z.strictObject({ from: date, to: date }),
  }, true, async (query, signal) => {
    const { data } = await requestPlanloom({
      path: queryPath("/api/schedule/effective", query), responses: { 200: legacySchedule }, signal,
    });
    return scheduleData(data);
  });
  registerReadTool(server, "list_activity_tags", {
    description: "List task and life activity tags. Disabled tags are excluded by default.",
    inputSchema: z.strictObject({ category: activityCategory.optional(), includeDisabled: z.boolean().optional() }),
    request: query => ({ path: queryPath("/api/activity-tags", query), responses: { 200: tags } }),
  });
  registerWriteTool(server, "update_plan_item_disposition", {
    description: "Save or clear the user's disposition for a formal plan item. Reuse requestId and the same input to check a missing receipt.",
    inputSchema: z.strictObject({ planItemId: id, disposition: disposition.nullable(), requestId: requestId.optional(),
      baseVersion: version.optional().describe("Legacy request field. Omit for new writes.") }),
    request: ({ planItemId, requestId, ...body }) => ({
      method: "PATCH", path: `/api/plan-items/${planItemId}/disposition`,
      headers: requestId ? { "Idempotency-Key": requestId } : undefined,
      body, responses: { 200: planItem },
    }),
  });
  registerWriteTool(server, "update_unplanned_activity_disposition", {
    description: "Save or clear the user's disposition for an unplanned activity linked to a task. Reuse requestId and the same input to check a missing receipt.",
    inputSchema: z.strictObject({ unplannedActivityId: id, disposition: disposition.nullable(), requestId: requestId.optional(),
      baseVersion: version.optional().describe("Legacy request field. Omit for new writes.") }),
    request: ({ unplannedActivityId, requestId, ...body }) => ({
      method: "PATCH", path: `/api/unplanned-activities/${unplannedActivityId}/disposition`,
      headers: requestId ? { "Idempotency-Key": requestId } : undefined,
      body, responses: { 200: unplannedActivity },
    }),
  });
}
