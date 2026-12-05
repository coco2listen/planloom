import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { statsDimension as dimension, statsPeriod as period, statsResponse } from "../protocol/stats.js";
import { dayNote } from "../protocol/notes.js";
import { reviewInvestment } from "../protocol/task.js";
import { businessDay, formalPlan, planItem, savedDisposition, unplannedActivity } from "./plan.js";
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
  actualSeconds: count.nullable(), disposition: savedDisposition.nullish(), segments: z.array(segment),
};
export const review = z.looseObject({
  day: businessDay,
  formalPlan: formalPlan.nullish(),
  dayNotes: z.array(dayNote).optional(),
  actualSegments: z.array(segment),
  summary: z.looseObject({
    plannedMinutes: count.nullable(), plannedActualSeconds: count, unplannedActualSeconds: count,
    totalActualSeconds: count, reviewActualSeconds: count.nullable(), itemsWithRecords: count, unplannedActivityCount: count,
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

export function registerReadContextTools(server: McpServer) {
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
    description: "Read investment statistics by business date, including incomplete periods, recorded versus absent data, current goal and phase attribution and user-confirmed task completions. For the current month, omit anchor so Planloom selects its own business date.",
    inputSchema: z.strictObject({
      period: period.optional().describe("Defaults to MONTH."),
      anchor: date.optional().describe("Defaults to the current business date. Must not be later."),
      dimension: dimension.optional().describe("Defaults to GOAL."),
      filter: filter.optional().describe("ALL (default), UNASSIGNED (GOAL or PHASE), or an ID matching the dimension."),
    }),
    request: args => ({ path: queryPath("/api/stats", args), responses: { 200: statsResponse } }),
  });
}
