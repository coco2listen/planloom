import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { lastChange } from "../protocol/pending-change.js";
import { PlanloomError, requestPlanloom, type WriteReadBack } from "./http.js";
import { date, id, queryPath, text, timeRange, timestamp, version } from "./schemas.js";
import { registerPlanloomTool, registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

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
const review = z.strictObject({ reviewSequenceId: id, round: z.int32().positive() });
const disposition = z.strictObject({ kind: dispositionKind, notBeforeDate: date.nullable().optional() });
const localTime = z.strictObject({
  local: text.regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  offsetMinutes: z.int().min(-1080).max(1080).nullable().optional(),
});
const plannedTime = z.strictObject({ start: localTime, end: localTime });
const workIntent = z.enum(["OUTCOME", "PARTICIPATION"]);
const confirmedDelayedRest = z.strictObject({ delayMinutes: z.int().positive(), restMinutes: z.int().positive() })
  .optional().describe("The exact delayed rest approved by the user for this uninterrupted interval.");
const scheduledItemInput = {
  kind, activityTagId: id, taskId: id.optional(), review: review.optional(),
  timeRange: plannedTime, aiReason: text.max(2000).nullable(),
  workIntent: workIntent.optional().describe("Outcome to finish or work advanced through the user’s own participation. Do not schedule passive waiting or background processing as work."),
  confirmedDelayedRest,
};
const planItemChange = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("ADD"), item: z.strictObject(scheduledItemInput) }),
  z.strictObject({ kind: z.literal("MOVE"), planItemId: id, timeRange: plannedTime, confirmedDelayedRest }),
  z.strictObject({ kind: z.literal("REMOVE"), planItemId: id, basePlanVersion: version }),
]);
const planItemChangeInput = z.strictObject({ businessDate: date, change: planItemChange });
const dayPlanReplanInput = z.strictObject({
  businessDate: date, changes: z.array(planItemChange).min(1),
});
const dayPlanReplanReceipt = z.strictObject({
  planId: id, affectedPlanItemIds: z.array(id), versionNo: z.int().positive().nullable(),
});
const planItemChangeReceipt = z.strictObject({ planId: id, planItemId: id, versionNo: z.int().positive().nullable() });
const scheduledItem = z.looseObject({
  planItemId: id, kind, activityTag, timeRange, title: text,
  task: z.looseObject({ taskId: id }).nullish(), review: z.looseObject({ reviewSequenceId: id, round: z.int32().positive() }).nullish(),
  workIntent: workIntent.optional(),
  delayedRest: z.looseObject({ delayMinutes: z.int().positive(), restMinutes: z.int().positive() }).optional(),
});
const executionStatus = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "INCOMPLETE"]);
const savedDisposition = disposition.extend({ notBeforeDate: date.nullable() });
export const planItem = scheduledItem.extend({
  planVersion: version, plannedMinutes: version,
  execution: z.looseObject({
    status: executionStatus, version, actualSeconds: version.nullable(),
    disposition: savedDisposition.optional(), dispositionChange: lastChange.optional(),
  }),
});
export const unplannedActivity = z.looseObject({
  unplannedActivityId: id, version, name: text, activityTag,
  disposition: savedDisposition.optional(), dispositionChange: lastChange.optional(),
});
export const businessDay = z.looseObject({
  businessDate: date, zoneId: text, ...timestampRange,
  scheduleConfigured: z.boolean(), planLayerFrozen: z.boolean(), relation: text,
  allowedActions: actions, blockedActions: z.array(z.looseObject({ action: text, reason: text })),
});
const dayPlan = z.looseObject({
  day: businessDay,
  formalPlan: z.looseObject({ versionNo: version }).nullish(),
  items: z.array(planItem), unplannedActivities: z.array(unplannedActivity),
  scheduleTrack: z.array(z.looseObject({ timeRange })), freeSlots: z.array(freeSlot),
  statusCounts: z.looseObject({ notStarted: version, inProgress: version, completed: version }),
});
const planVersionHistory = z.looseObject({
  items: z.array(z.looseObject({
    versionNo: z.int().positive(), operationId: id, isCurrent: z.boolean(), isFinal: z.boolean(),
    change: lastChange, origin: z.enum(["PUBLISHED_FROM_DRAFT", "CREATED_DIRECTLY", "PLAN_EDIT"]),
    itemCount: version, items: z.array(scheduledItem.extend({ aiReason: text.nullable() })),
    changes: z.array(z.looseObject({
      kind: z.enum(["ADDED", "MOVED", "REMOVED"]), planItemId: id, title: text,
      inCurrentPlan: z.boolean(), before: timeRange.optional(), after: timeRange.optional(),
    })),
  })),
  total: version, nextCursor: text.nullable(),
});
const effectiveScheduleSource = z.enum(["BASE_TEMPLATE", "WEEKDAY_OVERRIDE", "EXCEPTION", "UNCONFIGURED", "UNSCHEDULED", "MIXED"]);
const positiveId = z.string().regex(/^[1-9][0-9]{0,18}$/);
const templateSlot = z.looseObject({
  startTime: text, endTime: text, crossesMidnight: z.boolean(), activityTag,
  fixedOccupied: z.boolean(), allocatable: z.boolean(),
});
const templateHistory = z.looseObject({
  items: z.array(z.looseObject({
    template: z.looseObject({
      version: z.looseObject({ versionId: positiveId, effectiveAt: timestamp, savedAt: timestamp, superseded: z.boolean() }),
      baseSlots: z.array(templateSlot),
      weekdayOverrides: z.array(z.looseObject({ weekday: z.int().min(1).max(7), slots: z.array(templateSlot) })),
    }),
    operationId: positiveId,
    change: lastChange,
  })),
  total: version, nextCursor: text.nullable(),
});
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
const effectiveSchedule = z.looseObject({ days: z.array(scheduleDay), ...scheduleSettings,
  requireOnTimeRest: z.boolean().optional(),
});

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

const createDayPlanInput = forDate.extend({
  items: z.array(z.strictObject(scheduledItemInput)),
});
const createDayPlanReceipt = z.strictObject({ planId: id, versionNo: z.literal(1) });

function sameDisposition(actual: z.output<typeof savedDisposition> | undefined, wanted: z.output<typeof disposition> | null) {
  return actual?.kind === wanted?.kind && (actual?.notBeforeDate ?? null) === (wanted?.notBeforeDate ?? null);
}

function matchesTime(instant: string, submitted: z.output<typeof localTime>, zone: string) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone, dateStyle: "short", timeStyle: "short",
  }).format(new Date(instant)).replace(" ", "T");
  return parts === submitted.local && (submitted.offsetMinutes == null ||
    Date.parse(parts + "Z") - Date.parse(instant) === submitted.offsetMinutes * 60_000);
}

async function readPlanChanges(businessDate: string, changes: z.output<typeof planItemChange>[],
  read: Parameters<WriteReadBack>[0], firstVersion = false) {
  const path = `/api/days/${businessDate}`;
  const { data: current } = await read({ path, responses: { 200: dayPlan } });
  const readVersions = async (before?: string) => (await read({
    path: queryPath(path + "/plan-versions", { before }), responses: { 200: planVersionHistory },
  })).data;
  const zone = current.day.zoneId;
  type Item = z.output<typeof scheduledItem> & { aiReason?: string | null };
  const atTime = (row: Item, proposed: z.output<typeof plannedTime>) =>
    matchesTime(row.timeRange.startAt, proposed.start, zone) && matchesTime(row.timeRange.endAt, proposed.end, zone);
  const matches = (items: Item[], change: z.output<typeof planItemChange>) => {
    if (change.kind === "REMOVE") return !items.some(row => row.planItemId === change.planItemId);
    if (change.kind === "MOVE") return items.some(row => row.planItemId === change.planItemId && atTime(row, change.timeRange)
      && (row.delayedRest?.delayMinutes ?? null) === (change.confirmedDelayedRest?.delayMinutes ?? null)
      && (row.delayedRest?.restMinutes ?? null) === (change.confirmedDelayedRest?.restMinutes ?? null));
    const item = change.item;
    return items.some(row => row.kind === item.kind && row.activityTag.activityTagId === item.activityTagId
      && (item.kind !== "TASK" || row.task?.taskId === item.taskId)
      && row.review?.reviewSequenceId === item.review?.reviewSequenceId && row.review?.round === item.review?.round
      && (row.aiReason ?? null) === item.aiReason && row.workIntent === item.workIntent
      && (row.delayedRest?.delayMinutes ?? null) === (item.confirmedDelayedRest?.delayMinutes ?? null)
      && (row.delayedRest?.restMinutes ?? null) === (item.confirmedDelayedRest?.restMinutes ?? null)
      && atTime(row, item.timeRange));
  };
  const matchesGroup = (entry: z.output<typeof planVersionHistory>["items"][number]) => {
    if (firstVersion && entry.versionNo !== 1) return false;
    const diffs = firstVersion
      ? entry.items.map(item => ({ kind: "ADDED", planItemId: item.planItemId }))
      : entry.changes;
    if (!firstVersion && !diffs.length) return false;
    const remaining = new Map(diffs.map(diff => [diff.planItemId, diff.kind]));
    const specified = new Set<string>();
    for (const change of changes) {
      if (change.kind === "ADD") {
        const added = entry.items.find(row => remaining.get(row.planItemId) === "ADDED" && matches([row], change));
        if (!added) return false;
        remaining.delete(added.planItemId);
      } else {
        if (specified.has(change.planItemId) || !matches(entry.items, change)) return false;
        specified.add(change.planItemId);
        const kind = remaining.get(change.planItemId);
        if (change.kind === "REMOVE" && (kind !== "REMOVED" || entry.versionNo <= change.basePlanVersion + 1)) return false;
        if (change.kind === "MOVE" && kind !== undefined && kind !== "MOVED") return false;
        remaining.delete(change.planItemId);
      }
    }
    return remaining.size === 0;
  };
  const matchingHistory = [];
  let before: string | undefined;
  // 自动核实只读有限的历史页。更早的版本仍可通过 list_plan_versions 查看。
  for (let page = 0; page < 5; page++) {
    const history = await readVersions(before);
    matchingHistory.push(...history.items.filter(matchesGroup));
    before = history.nextCursor ?? undefined;
    if (!before) break;
  }
  return {
    goalReached: !!current.formalPlan && changes.every(change => matches(current.items, change))
      && (!firstVersion || current.items.length === changes.length) && matchingHistory.length > 0,
    fields: { businessDate, currentPlan: current.formalPlan ?? null,
      currentItems: current.items.filter(row => firstVersion || changes.some(change => change.kind === "ADD"
        ? matches([row], change) : row.planItemId === change.planItemId)),
      matchingVersions: matchingHistory.map(({ versionNo, operationId, change }) => ({ versionNo, operationId, change })),
      olderVersionsAvailable: before !== undefined },
    version: current.formalPlan?.versionNo,
  };
}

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
  registerReadTool(server, "list_plan_versions", {
    description: "Read committed formal plan versions, newest first, with their source, full saved items and changes against the previous version. Matching facts do not identify a write whose response was lost.",
    inputSchema: z.strictObject({
      businessDate: date, before: text.optional().describe("Opaque nextCursor from the previous page."),
      limit: z.int().min(1).max(200).optional(),
    }),
    request: ({ businessDate, ...query }) => ({
      readOnly: true, path: queryPath(`/api/days/${businessDate}/plan-versions`, query), responses: { 200: planVersionHistory },
    }),
  });
  registerWriteTool(server, "create_day_plan", {
    legacyIdempotency: false,
    description: "After the user confirms the exact schedule, save it as version 1 of the next business date's formal plan. If the result is unknown, consult the first saved version and the current plan before asking for authorization for any independent change.",
    inputSchema: createDayPlanInput,
    request: ({ businessDate, ...body }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan`, body, responses: { 201: createDayPlanReceipt },
    }),
    readBack: ({ businessDate, items }, read) => readPlanChanges(businessDate,
      items.map(item => ({ kind: "ADD", item })), read, true),
  });
  registerWriteTool(server, "apply_plan_item_change", {
    legacyIdempotency: false,
    description: "Add, move or remove one specified item from the next business date's formal plan. Use the latest planItemId for moves and removals, and the current planVersion as basePlanVersion for a removal. If the result is unknown, consult the current plan and saved versions.",
    inputSchema: planItemChangeInput,
    request: ({ businessDate, change }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan-item-changes`, body: change,
      responses: { 200: planItemChangeReceipt },
    }),
    readBack: ({ businessDate, change }, read) => readPlanChanges(businessDate, [change], read),
  });
  registerWriteTool(server, "apply_day_plan_replan", {
    legacyIdempotency: false,
    description: "After the user confirms the exact additions, moves and removals, apply them together to the next business date's formal plan. Preserve unlisted items. One invalid change rejects the whole batch. If the result is unknown, compare the entire batch with one saved version and consult the current plan.",
    inputSchema: dayPlanReplanInput,
    request: ({ businessDate, changes }) => ({
      method: "POST", path: `/api/days/${businessDate}/plan-replans`, body: { changes },
      responses: { 200: dayPlanReplanReceipt },
    }),
    readBack: ({ businessDate, changes }, read) => readPlanChanges(businessDate, changes, read),
  });
  registerReadTool(server, "list_schedule_template_versions", {
    description: "Read complete saved routine template versions in the current planning space, newest first, with their operation source. Matching content or an empty result cannot establish what happened to an individual request.",
    inputSchema: z.strictObject({
      versionId: positiveId.optional().describe("Exact saved template version ID."),
      before: z.string().min(1).max(32).optional().describe("Opaque nextCursor from the previous page."),
      limit: z.int().min(1).max(50).optional(),
    }),
    request: query => ({ path: queryPath("/api/schedule/template-versions", query), responses: { 200: templateHistory } }),
  });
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
    legacyIdempotency: false,
    description: "Save or clear the user's disposition for a formal plan item on the specified business date. If the result is unknown, read the current item's disposition and its last change.",
    inputSchema: z.strictObject({ businessDate: date, planItemId: id, disposition: disposition.nullable() }),
    request: ({ planItemId, disposition }) => ({
      method: "PATCH", path: `/api/plan-items/${planItemId}/disposition`,
      body: { disposition }, responses: { 200: planItem },
    }),
    readBack: async ({ businessDate, planItemId, disposition }, read) => {
      const { data } = await read({ path: `/api/days/${businessDate}`, responses: { 200: dayPlan } });
      const actual = data.items.find(item => item.planItemId === planItemId);
      return {
        goalReached: !!actual && sameDisposition(actual.execution.disposition, disposition),
        fields: { businessDate, planItemId, present: !!actual, disposition: actual?.execution.disposition ?? null,
          change: actual?.execution.dispositionChange ?? null },
        version: actual?.execution.version,
      };
    },
  });
  registerWriteTool(server, "update_unplanned_activity_disposition", {
    legacyIdempotency: false,
    description: "Save or clear the user's disposition for a task-linked unplanned activity on the specified business date. If the result is unknown, read the current activity's disposition and its last change.",
    inputSchema: z.strictObject({ businessDate: date, unplannedActivityId: id, disposition: disposition.nullable() }),
    request: ({ unplannedActivityId, disposition }) => ({
      method: "PATCH", path: `/api/unplanned-activities/${unplannedActivityId}/disposition`,
      body: { disposition }, responses: { 200: unplannedActivity },
    }),
    readBack: async ({ businessDate, unplannedActivityId, disposition }, read) => {
      const { data } = await read({ path: `/api/days/${businessDate}`, responses: { 200: dayPlan } });
      const actual = data.unplannedActivities.find(activity => activity.unplannedActivityId === unplannedActivityId);
      return {
        goalReached: !!actual && sameDisposition(actual.disposition, disposition),
        fields: { businessDate, unplannedActivityId, present: !!actual, disposition: actual?.disposition ?? null,
          change: actual?.dispositionChange ?? null },
        version: actual?.version,
      };
    },
  });
}
