import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { type PlanloomRequest, requestPlanloom } from "./http.js";
import { registerPlanloomTool } from "./tools.js";

type WriteRequest = PlanloomRequest<Record<number, z.ZodType>> & {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
};

export function registerWriteTool<Input extends z.ZodObject>(
  server: McpServer,
  name: string,
  options: {
    description: string;
    inputSchema: Input;
    request: (args: z.output<Input>) => WriteRequest;
  },
) {
  return registerPlanloomTool(server, name, options, false, async (args, signal) => {
    const { data } = await requestPlanloom({ ...options.request(args), signal });
    return data;
  });
}
