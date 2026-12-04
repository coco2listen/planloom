import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { id, queryPath, text, timestamp, uniqueStrings, version } from "./schemas.js";
import { history } from "./read-context.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const status = z.enum(["CONFIRMED", "SKIPPED", "PENDING"]);
const targetType = z.enum(["GOAL", "PHASE", "MILESTONE", "TASK", "RULE"]);
const question = text.min(1).max(2000);
const optionalFields = {
  conclusion: text.max(4000).nullable().optional(),
  links: z.array(z.strictObject({ targetType, targetId: id })).optional(),
  dependsOnDecisionIds: z.array(id).optional(),
};
const decision = z.looseObject({
  decisionId: id,
  version,
  question: text,
  conclusion: text.nullable(),
  status,
  links: z.array(z.looseObject({ type: targetType, id, name: text })),
  dependsOn: z.array(z.looseObject({ decisionId: id, question: text, status })),
  updatedAt: timestamp,
});

const decisionList = z.looseObject({
  items: z.array(decision),
  total: version,
  statusCounts: z.looseObject({ pending: version, confirmed: version, skipped: version }),
});

export function registerDecisionTools(server: McpServer) {
  registerReadTool(server, "list_decisions", {
    description: "List decisions by status and optional linked target, grouped by status and newest first within a group.",
    inputSchema: z.strictObject({
      status: uniqueStrings(z.array(status).min(1)).optional(),
      targetType: targetType.optional().describe("Supply together with targetId."),
      targetId: id.optional().describe("Supply together with targetType. Object ID as a decimal string."),
    }),
    request: args => ({
      path: queryPath("/api/decisions", args),
      responses: { 200: decisionList },
    }),
  });

  registerWriteTool(server, "create_decision", {
    legacyIdempotency: false,
    description: "Save a planning decision with optional links and dependencies. CONFIRMED requires a conclusion.",
    inputSchema: z.strictObject({ question, status, ...optionalFields }),
    readBack: async ({ question }, read) => {
      const { data } = await read({ path: "/api/decisions", responses: { 200: decisionList } });
      return { goalReached: false, fields: { candidates: data.items.filter(item => item.question === question).slice(0, 10) } };
    },
    request: body => ({ path: "/api/decisions", method: "POST", body, responses: { 201: decision } }),
  });

  registerWriteTool(server, "update_decision", {
    legacyIdempotency: false,
    description: "Update a decision using its current version. Supplied links and dependencies replace existing lists. CONFIRMED requires a conclusion and records the planning decision only.",
    inputSchema: z.strictObject({
      decisionId: id,
      baseVersion: version,
      question: question.optional(),
      status: status.optional(),
      ...optionalFields,
    }).refine(args => Object.keys(args).length > 2, "Supply at least one field to update.")
      .meta({ minProperties: 3 }),
    readBack: async ({ decisionId, baseVersion, ...patch }, read) => {
      const changes = await read({ path: `/api/history/DECISION/${decisionId}?limit=10`, responses: { 200: history } })
        .catch(() => undefined);
      const decisions = await read({ path: "/api/decisions", responses: { 200: decisionList } })
        .catch(() => undefined);
      const current = decisions?.data.items.find(item => item.decisionId === decisionId);
      if (!current) {
        return changes ? { goalReached: false, fields: { history: changes.data } } : undefined;
      }
      const fields = {
        question: current.question, conclusion: current.conclusion, status: current.status,
        links: current.links.map(({ type, id }) => ({ targetType: type, targetId: id })),
        dependsOnDecisionIds: current.dependsOn.map(({ decisionId }) => decisionId),
      };
      const links = (value: NonNullable<typeof patch.links>) => value.map(link => link.targetType + ':' + link.targetId).sort();
      const ids = (value: string[]) => [...value].sort();
      const goalReached = (patch.question === undefined || patch.question === fields.question)
        && (patch.conclusion === undefined || patch.conclusion === fields.conclusion)
        && (patch.status === undefined || patch.status === fields.status)
        && (patch.links === undefined || JSON.stringify(links(patch.links)) === JSON.stringify(links(fields.links)))
        && (patch.dependsOnDecisionIds === undefined
          || JSON.stringify(ids(patch.dependsOnDecisionIds)) === JSON.stringify(ids(fields.dependsOnDecisionIds)));
      return { goalReached, fields: changes ? { ...fields, history: changes.data } : fields, version: current.version };
    },
    request: ({ decisionId, ...body }) => ({
      path: `/api/decisions/${decisionId}`, method: "PATCH", body, responses: { 200: decision },
    }),
  });
}
