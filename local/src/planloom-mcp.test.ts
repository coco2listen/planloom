import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

test("公开的 MCP 工具名及输入 schema", async () => {
  const client = new Client({ name: "planloom-expect-test", version: "1.0.0" });
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/planloom-mcp.js", import.meta.url))],
    }));
    const { tools } = await client.listTools();
    expect(tools.map(({ name, inputSchema }) => ({ name, inputSchema }))).toMatchInlineSnapshot(`
      [
        {
          "inputSchema": {
            "$schema": "https://json-schema.org/draft/2020-12/schema",
            "additionalProperties": false,
            "properties": {},
            "type": "object",
          },
          "name": "get_health",
        },
      ]
    `);
  } finally {
    await client.close();
  }
});
