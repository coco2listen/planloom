import type { McpServer } from "@modelcontextprotocol/server";
import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import { invalidResponse, type PlanloomRequest, requestPlanloom } from "./http.js";
import { webReviewPath } from "./schemas.js";
import { registerPlanloomTool } from "./tools.js";

export const requestId = z.uuid().describe("Reuse the same ID with identical input to check or retry the original write.");

const pendingReview = z.object({ webPath: webReviewPath });

const wrappedPending = z.object({ pendingChange: pendingReview });
type OutcomeOptions = { outcome?: "wrapped"; appliedField?: "rule" | "milestone" };

type WriteRequest = PlanloomRequest<Record<number, z.ZodType>> & {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
};

export async function writePlanloom(request: WriteRequest, { outcome, appliedField }: OutcomeOptions = {}) {
  const { status, data, headers } = await requestPlanloom({
    ...request,
    headers: { "Idempotency-Key": randomUUID(), ...request.headers },
  }, true);
  const operationId = headers.get("Operation-Id");
  const receipt = operationId ? { operationId } : {};
  if (outcome === "wrapped") {
    if (status === 202) {
      const proposal = wrappedPending.safeParse(data);
      if (!proposal.success) throw invalidResponse(status);
      return { ...data as Record<string, unknown>, webPath: proposal.data.pendingChange.webPath, ...receipt };
    }
    if (appliedField) {
      const applied = data as Record<string, unknown>;
      return { ...applied, data: applied[appliedField], ...receipt };
    }
    return operationId ? { ...data as Record<string, unknown>, ...receipt } : data;
  }
  if (status === 202) {
    const proposal = pendingReview.safeParse(data);
    if (!proposal.success) {
      throw invalidResponse(status);
    }
    return { outcome: "PENDING_CHANGE", pendingChange: data, webPath: proposal.data.webPath, ...receipt };
  }
  return { outcome: "APPLIED", data, ...receipt };
}

export function registerWriteTool<Input extends z.ZodObject>(
  server: McpServer,
  name: string,
  options: OutcomeOptions & {
    description: string;
    inputSchema: Input;
    request: (args: z.output<Input>) => WriteRequest;
  },
) {
  return registerPlanloomTool(server, name, options, false, (args, signal) =>
    writePlanloom({ ...options.request(args), signal }, options));
}
