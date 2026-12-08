import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { statsDimension as dimension, statsPeriod as period } from "../protocol/stats.js";
import { date, id, queryPath } from "./schemas.js";
import { registerReadTool } from "./tools.js";

const round = z.int32().positive();
const filter = z.union([z.enum(["ALL", "UNASSIGNED"]), id]);

export function registerReadContextTools(server: McpServer) {
  registerReadTool(server, "get_day_review", {
    description: "Read today's or a past business date's review, including day notes, current execution facts, actual segments, and any running timer. Confirm review-round pass in Planloom Web on the review's plan item or eligible unplanned activity in the day plan (/day/<businessDate>). Recording execution does not confirm a pass.",
    inputSchema: z.strictObject({ businessDate: date }),
    request: ({ businessDate }) => ({ path: `/api/days/${businessDate}/review` }),
  });
  registerReadTool(server, "list_due_review_rounds", {
    description: "List active sequences' current rounds due by date, with scope, criteria, schedulability, and recorded investment when available. Use reviewSchedulable independently of the original task’s goal, phase, and task dependency locks.",
    inputSchema: z.strictObject({ date }),
    request: args => ({ path: queryPath("/api/review-rounds/due", args) }),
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
    }),
  });
  registerReadTool(server, "get_stats", {
    description: "Read investment statistics by business date, including incomplete periods, recorded versus absent data, current goal attribution and user-confirmed task completions. For the current month, omit anchor so Planloom selects its own business date.",
    inputSchema: z.strictObject({
      period: period.optional().describe("Defaults to MONTH."),
      anchor: date.optional().describe("Defaults to the current business date. Must not be later."),
      dimension: dimension.optional().describe("Defaults to GOAL."),
      filter: filter.optional().describe("ALL (default), UNASSIGNED (GOAL only) or an ID matching the dimension."),
    }),
    request: args => ({ path: queryPath("/api/stats", args) }),
  });
}
