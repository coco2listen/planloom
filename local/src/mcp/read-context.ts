import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { disposition, fieldValue } from "../protocol/field-value.js";
import { statsDimension as dimension, statsPeriod as period, statsResponse } from "../protocol/stats.js";
import { dayNote } from "../protocol/notes.js";
import { reviewInvestment } from "../protocol/task.js";
import { pendingChangeStatus } from "./pending-change-response.js";
import { businessDay, planItem, unplannedActivity } from "./plan.js";
import { date, id, queryPath, reference, text, timestamp, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";

export { statsResponse as stats };

const count = version;
const positive = z.int().positive();
const round = z.int32().positive();
const flag = z.boolean();
const ownerType = z.enum(["PLAN_ITEM", "UNPLANNED_ACTIVITY"]);
const segment = z.looseObject({
  segmentId: id, version, ownerType, ownerId: id, ownerName: text, businessDate: date,
  startedAt: timestamp, endedAt: timestamp.nullable(), state: z.enum(["RUNNING", "ENDED"]),
  voided: flag, voidSource: z.enum(["SELF", "ACTIVITY"]).nullable(),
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
  historicalConfirmedAt: timestamp.optional(),
  dayNotes: z.array(dayNote).optional(),
  actualSegments: z.array(segment),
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
    intervalDays: count, topic: text.optional(),
    reviewSchedulable: z.looseObject({
      result: z.enum(["SCHEDULABLE", "REVIEW_SCHEDULABLE", "NOT_PARTICIPATING", "NOT_SCHEDULABLE"]),
      reasons: z.array(text),
    }),
    lockedScope: text.nullable(), completionCriteria: text.nullable(), investments: z.array(reviewInvestment).optional(),
  })),
  total: count,
});

const filter = z.union([z.enum(["ALL", "UNASSIGNED"]), id]);

const channel = z.enum(["WEB", "MCP", "SYSTEM"]);
const settingTypes = ["SCHEDULE_SETTING", "REPETITION_SETTING"] as const;
const historyEntityType = z.enum([
  "GOAL", "TASK", "RULE", "ACTIVITY_TAG", "SCHEDULE_EXCEPTION", "REVIEW_SEQUENCE",
  "DECISION", "ITEM_COLLECTION", "COLLECTION_ITEM", ...settingTypes,
]);
export const history = z.looseObject({
  total: count, nextCursor: text.nullable(),
  items: z.array(z.looseObject({
    operationId: id, occurredAt: timestamp, channel, clientLabel: text.nullable(),
    operationType: text, subject: reference,
    changes: z.array(z.looseObject({
      subject: reference, field: text, round: z.int32().min(6).optional(),
      oldValue: fieldValue, newValue: fieldValue, contentDeleted: flag,
    })),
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

const executionDeletionTarget = z.enum([
  "EXECUTION_SEGMENT", "UNPLANNED_ACTIVITY", "QUICK_FEEDBACK", "PLAN_ITEM_NOTE", "UNPLANNED_ACTIVITY_NOTE",
]);
const executionDeletion = z.looseObject({
  targetType: executionDeletionTarget, targetId: id, operationAffectedBusinessDate: date, operationId: id,
  change: z.looseObject({ changedAt: timestamp, channel, clientLabel: text.nullable() }),
});

export function registerReadContextTools(server: McpServer) {
  registerReadTool(server, "get_execution_deletion", {
    description: "Read a recorded permanent execution deletion for the exact target on a date affected by the operation. The date may belong to another object in the cascade. Use the carrier ID for a note. Null leaves the request outcome unknown.",
    inputSchema: z.strictObject({
      operationAffectedBusinessDate: date.describe("Business date affected by the operation, possibly for another object in the cascade."),
      targetType: executionDeletionTarget, targetId: id,
    }),
    request: ({ operationAffectedBusinessDate, ...query }) => ({
      path: queryPath(`/api/days/${operationAffectedBusinessDate}/execution-deletions`, query),
      responses: { 200: executionDeletion.nullable() },
    }),
  });
  registerReadTool(server, "get_day_review", {
    description: "Read today's or a past business date's review, including day notes, current execution facts, actual segments, and any running timer. Confirm review-round pass in Planloom Web on the review's plan item or eligible unplanned activity in the day plan (/day/<businessDate>). Recording execution does not confirm a pass.",
    inputSchema: z.strictObject({ businessDate: date }),
    request: ({ businessDate }) => ({ path: `/api/days/${businessDate}/review`, responses: { 200: review } }),
  });
  registerReadTool(server, "list_due_review_rounds", {
    description: "List active sequences' current rounds due by date, with scope, criteria, schedulability, and recorded investment when available.",
    inputSchema: z.strictObject({ date }),
    request: args => ({ path: queryPath("/api/review-rounds/due", args), responses: { 200: dueRounds } }),
  });
  registerReadTool(server, "preview_review_round_placement", {
    description: "Calculate next-business-day placement choices for a due review round using estimated remaining minutes and available focus minutes. The result includes the shortfall, full placement when it fits, or defer and any feasible split. This read does not create a plan.",
    inputSchema: z.strictObject({
      reviewSequenceId: id,
      round,
      estimatedRemainingMinutes: round,
      availableMinutes: z.int32().nonnegative(),
    }),
    request: ({ reviewSequenceId, round, ...args }) => ({
      path: queryPath(`/api/review-sequences/${reviewSequenceId}/rounds/${round}/placement-preview`, args),
      responses: { 200: z.looseObject({
        businessDate: date, reviewSequenceId: id, round: positive, estimatedRemainingMinutes: positive,
        availableMinutes: count, shortfallMinutes: count,
        choices: z.array(z.looseObject({ kind: z.enum(["FULL", "DEFER", "SPLIT"]), plannedMinutes: count })),
      }) },
    }),
  });
  registerReadTool(server, "get_stats", {
    description: "Read investment statistics by business date, including incomplete periods, recorded versus absent data, overlapping goal shares and user-confirmed task completions. For the current month, omit anchor so Planloom selects its own business date.",
    inputSchema: z.strictObject({
      period: period.optional().describe("Defaults to MONTH."),
      anchor: date.optional().describe("Defaults to the current business date. Must not be later."),
      dimension: dimension.optional().describe("Defaults to GOAL."),
      filter: filter.optional().describe("ALL (default), UNASSIGNED (GOAL only) or an ID matching the dimension."),
    }),
    request: args => ({ path: queryPath("/api/stats", args), responses: { 200: statsResponse } }),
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
