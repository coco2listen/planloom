import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { invalidResponse, type PlanloomRequest, requestPlanloomWrite, unverifiedWrite, type WriteReadBack } from "./http.js";
import { webReviewPath } from "./schemas.js";
import { registerPlanloomTool } from "./tools.js";

const pendingReview = z.object({ webPath: webReviewPath });

const wrappedPending = z.object({ pendingChange: pendingReview });
type OutcomeOptions = { outcome?: "wrapped"; appliedField?: "rule" | "milestone" };

type WriteRequest = PlanloomRequest<Record<number, z.ZodType>> & {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
};

export async function writePlanloom(
  request: WriteRequest, { outcome, appliedField }: OutcomeOptions = {}, readBack?: WriteReadBack,
) {
  const { status, data, headers } = await requestPlanloomWrite(request, readBack);
  const invalidOutcome = () => unverifiedWrite(invalidResponse(status));
  const operationId = headers.get("Operation-Id");
  const operation = operationId ? { operationId } : {};
  if (outcome === "wrapped") {
    if (status === 202) {
      const proposal = wrappedPending.safeParse(data);
      if (!proposal.success) throw invalidOutcome();
      return { ...data as Record<string, unknown>, webPath: proposal.data.pendingChange.webPath, ...operation };
    }
    if (appliedField) {
      const applied = data as Record<string, unknown>;
      return { ...applied, data: applied[appliedField], ...operation };
    }
    return operationId ? { ...data as Record<string, unknown>, ...operation } : data;
  }
  if (status === 202) {
    const proposal = pendingReview.safeParse(data);
    if (!proposal.success) {
      throw invalidOutcome();
    }
    return { outcome: "PENDING_CHANGE", pendingChange: data, webPath: proposal.data.webPath, ...operation };
  }
  return { outcome: "APPLIED", data, ...operation };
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
