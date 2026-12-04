import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { PlanloomError, type PlanloomRequest, requestPlanloom } from "./http.js";

type ToolOptions<Input extends z.ZodObject> = {
  description: string;
  inputSchema: Input;
};

function toResult(data: unknown, isError = false): CallToolResult {
  return {
    ...(isError ? { isError } : {}),
    content: [{ type: "text", text: JSON.stringify(data) }],
    ...(data !== null && typeof data === "object" && !Array.isArray(data)
      ? { structuredContent: data as Record<string, unknown> }
      : {}),
  };
}

export function registerPlanloomTool<Input extends z.ZodObject>(
  server: McpServer,
  name: string,
  options: ToolOptions<Input>,
  readOnlyHint: boolean,
  call: (args: z.output<Input>, signal: AbortSignal) => Promise<unknown>,
) {
  return server.registerTool<z.ZodObject, z.ZodObject>(name, {
    description: `${options.description} Object IDs are decimal strings.`,
    inputSchema: options.inputSchema,
    annotations: { readOnlyHint, openWorldHint: false },
  }, async (args, { mcpReq }) => {
    try {
      return toResult(await call(args as z.output<Input>, mcpReq.signal));
    } catch (error) {
      if (error instanceof PlanloomError) {
        return toResult(error.problem, true);
      }
      throw error;
    }
  });
}

export function registerReadTool<Input extends z.ZodObject>(
  server: McpServer,
  name: string,
  options: ToolOptions<Input> & { request: (args: z.output<Input>) => PlanloomRequest<Record<number, z.ZodType>> },
) {
  return registerPlanloomTool(server, name, options, true, async (args, signal) => {
    const { data } = await requestPlanloom({ ...options.request(args), readOnly: true, signal });
    return data;
  });
}
