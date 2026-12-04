import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { pendingChangeResponse, pendingChangeStatus, pendingChangeTargetType } from "./pending-change-response.js";
import { id, queryPath, text, uniqueStrings, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";

export const pendingChangeList = z.looseObject({ items: z.array(pendingChangeResponse), total: version, nextCursor: text.nullable() });

export function registerPendingChangeTools(server: McpServer) {
  registerReadTool(server, "list_pending_changes", {
    description: "List pending changes newest first. Defaults to PENDING. A goal ID includes changes to the goal and its milestones.",
    inputSchema: z.strictObject({
      status: uniqueStrings(z.array(pendingChangeStatus).min(1)).optional(),
      targetType: pendingChangeTargetType.optional().describe("Supply together with targetId."),
      targetId: id.optional().describe("Supply together with targetType. Object ID as a decimal string."),
      goalId: id.optional(),
      before: text.optional().describe("Opaque nextCursor from the previous page."),
      limit: z.int().min(1).max(50).optional().meta({ default: 20 }),
    }),
    request: args => ({
      path: queryPath("/api/pending-changes", args),
      responses: { 200: pendingChangeList },
    }),
  });

  registerReadTool(server, "get_pending_change", {
    description: "Read a proposal by ID, including its actual status and Web review path. Dependent operations may proceed once status is APPLIED.",
    inputSchema: z.strictObject({ pendingChangeId: id }),
    request: ({ pendingChangeId }) => ({
      path: `/api/pending-changes/${pendingChangeId}`, responses: { 200: pendingChangeResponse },
    }),
  });
}
