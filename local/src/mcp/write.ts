import type { McpServer } from "@modelcontextprotocol/server";
import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import { invalidResponse, type PlanloomRequest, requestPlanloom } from "./http.js";
import { registerPlanloomTool } from "./tools.js";

export const webReviewPath = z.string().regex(/^\/(goals|tasks|rules)(\/[0-9]{1,19})?$/);
const pendingReview = z.object({ webPath: webReviewPath });

type WriteRequest = PlanloomRequest<Record<number, z.ZodType>> & {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
};

export async function writePlanloom(request: WriteRequest, outcome?: "wrapped") {
  const { status, data } = await requestPlanloom({
    ...request,
    headers: { ...request.headers, "Idempotency-Key": randomUUID() },
  }, true);
  if (outcome === "wrapped") {
    return data;
  }
  if (status === 202) {
    const proposal = pendingReview.safeParse(data);
    if (!proposal.success) {
      throw invalidResponse(status);
    }
    return { outcome: "PENDING_CHANGE", pendingChange: data, webPath: proposal.data.webPath };
  }
  return { outcome: "APPLIED", data };
}

export function registerWriteTool<Input extends z.ZodObject>(
  server: McpServer,
  name: string,
  options: {
    description: string;
    inputSchema: Input;
    outcome?: "wrapped";
    request: (args: z.output<Input>) => WriteRequest;
  },
) {
  return registerPlanloomTool(server, name, options, false, (args, signal) =>
    writePlanloom({ ...options.request(args), signal }, options.outcome));
}
