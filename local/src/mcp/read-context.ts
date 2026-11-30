import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { pendingChangeStatus } from "./pending-change-response.js";
import { businessDay, planItem, unplannedActivity } from "./plan.js";
import { date, id, queryPath, text, timeRange, timestamp, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";

const count = version;
const positive = z.int().positive();
const round = positive.max(5);
const flag = z.boolean();
const reference = z.looseObject({ type: text, id, name: text.nullable(), deleted: flag });
const ownerType = z.enum(["PLAN_ITEM", "UNPLANNED_ACTIVITY"]);
const segment = z.looseObject({
  segmentId: id, version, ownerType, ownerId: id, ownerName: text, businessDate: date,
  startedAt: timestamp, endedAt: timestamp.nullable(), state: z.enum(["RUNNING", "ENDED"]),
  voided: flag, voidSource: z.enum(["SELF", "ACTIVITY"]).nullable(),
});
const disposition = z.looseObject({
  kind: z.enum(["CONTINUE", "DEFER", "PAUSE", "CANCEL"]), notBeforeDate: date.nullable(),
});
const executionFacts = {
  actualSeconds: count.nullable(), disposition: disposition.nullish(), segments: z.array(segment),
};
export const review = z.looseObject({
  day: businessDay,
  formalPlan: z.looseObject({
    businessDate: date, versionNo: positive, versionCount: positive, planVersion: version,
    publishedAt: timestamp, itemCount: count, lifeItemCount: count,
  }).nullish(),
  confirmation: z.looseObject({
    firstConfirmedAt: timestamp, updatedAfterConfirmation: flag, lastUpdatedAt: timestamp.nullable(),
  }).nullish(),
  pendingChecks: z.array(z.looseObject({
    kind: z.enum(["RUNNING_TIMER", "IN_PROGRESS_ITEM"]), ownerType, ownerId: id,
    ownerName: text, segment: segment.nullish(),
  })),
  summary: z.looseObject({
    plannedMinutes: count.nullable(), plannedActualSeconds: count, unplannedActualSeconds: count,
    totalActualSeconds: count, itemsWithRecords: count, unplannedActivityCount: count,
    unfinishedSegmentCount: count, unfinishedSince: timestamp.nullable(),
  }),
  items: z.array(z.looseObject({
    item: planItem.extend({ execution: planItem.shape.execution.extend(executionFacts) }),
    actualMinusPlannedSeconds: z.int().nullable(),
  })),
  unplannedActivities: z.array(unplannedActivity.extend({ ...executionFacts, businessDate: date, voided: flag })),
  runningTimer: segment.nullish(),
});
export const dueRounds = z.looseObject({
  items: z.array(z.looseObject({
    reviewSequenceId: id, task: reference, round, dueDate: date, overdueDays: positive.nullable(),
    intervalDays: positive,
    reviewSchedulable: z.looseObject({
      result: z.enum(["SCHEDULABLE", "REVIEW_SCHEDULABLE", "NOT_PARTICIPATING", "NOT_SCHEDULABLE"]),
      reasons: z.array(text),
    }),
    lockedScope: text.nullable(), completionCriteria: text.nullable(),
  })),
  total: count,
});

const period = z.enum(["DAY", "WEEK", "MONTH"]);
const dimension = z.enum(["GOAL", "ACTIVITY_TAG"]);
const filter = z.union([z.enum(["ALL", "UNASSIGNED"]), id]);
const dateRange = { startDate: date, endDate: date };
const actual = { plannedActualSeconds: count, unplannedActualSeconds: count };
const actualTotal = { totalActualSeconds: count, ...actual };
const basisPoints = count.max(10000).nullable();
const peak = z.looseObject({ startDate: date, startAt: timestamp, actualSeconds: count }).nullable();

export const stats = z.looseObject({
  period, dimension, currentBusinessDate: date,
  range: z.looseObject({ ...dateRange, asOfDate: date, complete: flag }),
  filter: z.looseObject({
    kind: z.enum(["ALL", "UNASSIGNED", "OBJECT"]), ref: reference.nullable(),
  }),
  measures: z.looseObject({
    ...actualTotal, plannedMinutes: count.nullable(), plannedDeltaSeconds: z.int().nullable(),
    plannedActualShareBasisPoints: basisPoints, recordedSegmentCount: count,
    recordedDateCount: count, recordedDailyAverageSeconds: count.nullable(),
  }),
  buckets: z.array(timeRange.extend({
    businessDate: date, beyondAsOf: flag, actualSeconds: count.nullable(),
    plannedActualSeconds: count.nullable(), unplannedActualSeconds: count.nullable(),
    plannedMinutes: count.nullable(),
  })),
  recordedBucketCount: count,
  peakBucket: peak,
  trend: z.looseObject({
    points: z.array(z.looseObject({
      ...dateRange, complete: flag, actualSeconds: count.nullable(), plannedMinutes: count.nullable(),
    })),
    completeAverageSeconds: count.nullable(), completeRecordedCount: count, peak,
  }),
  breakdown: z.looseObject({
    ...actualTotal, overlapSeconds: count,
    items: z.array(z.looseObject({
      category: z.looseObject({
        kind: z.enum(["GOAL", "ACTIVITY_TAG", "UNASSIGNED"]), ref: reference.nullable(),
        colorKey: text.nullable(),
      }),
      actualSeconds: count, ...actual, shareBasisPoints: basisPoints, distributionBasisPoints: basisPoints,
    })),
  }),
  runningSegment: z.looseObject({ startedAt: timestamp, businessDate: date }).nullable(),
});

const channel = z.enum(["WEB", "MCP", "SYSTEM"]);
const settingTypes = ["SCHEDULE_SETTING", "REPETITION_SETTING"] as const;
const historyEntityType = z.enum([
  "GOAL", "TASK", "RULE", "ACTIVITY_TAG", "SCHEDULE_EXCEPTION", "REVIEW_SEQUENCE",
  "DECISION", ...settingTypes,
]);
const fieldValue = z.discriminatedUnion("type", [
  z.looseObject({ type: z.literal("TEXT"), text }),
  z.looseObject({ type: z.literal("INTEGER"), integer: z.int() }),
  z.looseObject({ type: z.literal("BOOLEAN"), boolean: flag }),
  z.looseObject({ type: z.literal("DATE"), date }),
  z.looseObject({ type: z.literal("INSTANT"), instant: timestamp }),
  z.looseObject({ type: z.literal("ENUM"), enumValue: text }),
  z.looseObject({ type: z.literal("TIME_RANGE"), timeRange }),
  z.looseObject({ type: z.literal("DISPOSITION"), disposition }),
  z.looseObject({ type: z.literal("REFERENCE"), reference }),
  z.looseObject({ type: z.literal("REFERENCE_LIST"), references: z.array(reference) }),
  z.looseObject({
    type: z.literal("DEPENDENCY_LIST"),
    dependencies: z.array(z.looseObject({ task: reference, unmetReason: text.nullable() })),
  }),
  z.looseObject({
    type: z.literal("ROUTE"), route: z.looseObject({
      phases: z.array(reference),
      precedences: z.array(z.looseObject({ predecessor: reference, successor: reference })),
    }),
  }),
  z.looseObject({
    type: z.literal("RULE_SCOPE"), ruleScope: z.looseObject({
      goals: z.array(reference), dateFrom: date.nullable(), dateTo: date.nullable(),
    }),
  }),
  z.looseObject({
    type: z.literal("EVIDENCE"), evidence: z.looseObject({
      evidence: reference, content: text, linkUrl: text.nullable(),
      localPath: text.nullable(), task: reference.nullable(),
    }),
  }),
  z.looseObject({
    type: z.literal("SCHEDULE_SLOTS"), slots: z.array(z.looseObject({
      startLocal: text, endLocal: text, anchoredStart: flag, anchoredEnd: flag, activityTag: reference,
    })),
  }),
  z.looseObject({
    type: z.literal("ATTRIBUTION_CORRECTION"), attributionCorrection: z.looseObject({
      dateFrom: date, dateTo: date, fromGoal: reference, toGoal: reference.nullable(),
    }),
  }),
  z.looseObject({
    type: z.literal("REVIEW_PASS"), reviewPass: z.looseObject({
      roundNo: round, completionBusinessDate: date, carrier: reference,
    }),
  }),
]).nullable();

export const history = z.looseObject({
  total: count, nextCursor: text.nullable(),
  items: z.array(z.looseObject({
    operationId: id, occurredAt: timestamp, channel, clientLabel: text.nullable(),
    operationType: text, subject: reference,
    changes: z.array(z.looseObject({ subject: reference, field: text, oldValue: fieldValue, newValue: fieldValue, contentDeleted: flag })),
    viaPendingChange: z.looseObject({
      pendingChangeId: id, changeType: text, proposedAt: timestamp,
      proposedChannel: channel, proposedClientLabel: text.nullable(),
    }).nullable(),
    proposal: z.looseObject({
      pendingChangeId: id, changeType: text, status: pendingChangeStatus,
      resolvedAt: timestamp.nullable(),
    }).nullable(),
    deletion: z.literal("PERMANENT").nullable(),
    contentVersion: z.enum(["CURRENT", "SUPERSEDED"]).nullable(),
  })),
});

export function registerReadContextTools(server: McpServer) {
  registerReadTool(server, "get_day_review", {
    description: "Read today's or a past business date's review, including recorded investment, confirmations and unfinished timers. Confirm review-round pass in Planloom Web on the review's plan item or eligible unplanned activity in the day plan (/day/<businessDate>). Recording execution does not confirm a pass.",
    inputSchema: z.strictObject({ businessDate: date }),
    request: ({ businessDate }) => ({ path: `/api/days/${businessDate}/review`, responses: { 200: review } }),
  });
  registerReadTool(server, "list_due_review_rounds", {
    description: "List active sequences' current rounds due by date, including locked scope, completion criteria and schedulability.",
    inputSchema: z.strictObject({ date }),
    request: args => ({ path: queryPath("/api/review-rounds/due", args), responses: { 200: dueRounds } }),
  });
  registerReadTool(server, "get_stats", {
    description: "Read investment statistics by business date, including incomplete periods, recorded versus absent data and overlapping goal shares. For the current month, omit anchor so Planloom selects its own business date.",
    inputSchema: z.strictObject({
      period: period.optional().describe("Defaults to MONTH."),
      anchor: date.optional().describe("Defaults to the current business date. Must not be later."),
      dimension: dimension.optional().describe("Defaults to GOAL."),
      filter: filter.optional().describe("ALL (default), UNASSIGNED (GOAL only) or an ID matching the dimension."),
    }),
    request: args => ({ path: queryPath("/api/stats", args), responses: { 200: stats } }),
  });
  registerReadTool(server, "list_entity_history", {
    description: "Page through an object's changes, including their original channels, proposals and applied pending changes. For the latest actual change, use the newest entry without proposal and report its occurredAt and channel.",
    inputSchema: z.strictObject({
      entityType: historyEntityType,
      entityId: z.union([id, z.literal("current")]).describe("Use current for SCHEDULE_SETTING or REPETITION_SETTING singletons."),
      before: text.optional().describe("Opaque nextCursor from the previous page."),
      limit: positive.max(200).optional().describe("Defaults to 50."),
    }).refine(({ entityType, entityId }) => {
      const singleton = settingTypes.some(type => type === entityType);
      return singleton === (entityId === "current");
    }, { path: ["entityId"], error: "Use current for setting singletons and a decimal ID for other entities." })
      .meta({
        if: { properties: { entityType: { enum: settingTypes } } },
        then: { properties: { entityId: { const: "current" } } },
        else: { properties: { entityId: { not: { const: "current" } } } },
      }),
    request: ({ entityType, entityId, ...query }) => ({
      path: queryPath(`/api/history/${entityType}/${entityId}`, query), responses: { 200: history },
    }),
  });
}
