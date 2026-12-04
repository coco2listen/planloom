import type { McpServer } from "@modelcontextprotocol/server";
import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import { invalidResponse, type PlanloomRequest, requestPlanloom, requestPlanloomWrite, unverifiedWrite, type WriteReadBack } from "./http.js";
import { webReviewPath } from "./schemas.js";
import { registerPlanloomTool } from "./tools.js";

export const requestId = z.uuid().describe("Legacy request ID. Use it for the matching read-only receipt where supported. For an independently authorized new write, use a fresh ID.");

const pendingReview = z.object({ webPath: webReviewPath });

const wrappedPending = z.object({ pendingChange: pendingReview });
type OutcomeOptions = { outcome?: "wrapped"; appliedField?: "rule" | "milestone"; legacyIdempotency?: false };

type WriteRequest = PlanloomRequest<Record<number, z.ZodType>> & {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
};

export async function writePlanloom(
  request: WriteRequest, { outcome, appliedField, legacyIdempotency }: OutcomeOptions = {}, readBack?: WriteReadBack,
) {
  const prepared = legacyIdempotency === false ? request : {
    ...request,
    headers: { "Idempotency-Key": randomUUID(), ...request.headers },
  };
  const { status, data, headers } = await (request.readOnly
    ? requestPlanloom(prepared)
    : requestPlanloomWrite(prepared, readBack));
  const invalidOutcome = () => request.readOnly ? invalidResponse(status) : unverifiedWrite(invalidResponse(status));
  const operationId = headers.get("Operation-Id");
  const receipt = operationId ? { operationId } : {};
  if (outcome === "wrapped") {
    if (status === 202) {
      const proposal = wrappedPending.safeParse(data);
      if (!proposal.success) throw invalidOutcome();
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
      throw invalidOutcome();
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
    readBack?: (args: z.output<Input>, read: Parameters<WriteReadBack>[0]) => ReturnType<WriteReadBack>;
  },
) {
  const { readBack } = options;
  return registerPlanloomTool(server, name, options, false, (args, signal) =>
    writePlanloom({ ...options.request(args), signal }, options, readBack && (read => readBack(args, read))));
}
