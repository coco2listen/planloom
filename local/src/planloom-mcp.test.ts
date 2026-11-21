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
        {
          "inputSchema": {
            "$schema": "https://json-schema.org/draft/2020-12/schema",
            "additionalProperties": false,
            "properties": {
              "aiNote": {
                "maxLength": 2000,
                "minLength": 1,
                "type": "string",
              },
              "body": {
                "maxLength": 4000,
                "minLength": 1,
                "type": "string",
              },
              "dateFrom": {
                "anyOf": [
                  {
                    "format": "date",
                    "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$",
                    "type": "string",
                  },
                  {
                    "type": "null",
                  },
                ],
              },
              "dateTo": {
                "anyOf": [
                  {
                    "format": "date",
                    "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$",
                    "type": "string",
                  },
                  {
                    "type": "null",
                  },
                ],
              },
              "goalIds": {
                "items": {
                  "pattern": "^[0-9]{1,19}$",
                  "type": "string",
                },
                "type": "array",
                "uniqueItems": true,
              },
              "supersedesPendingChangeId": {
                "pattern": "^[0-9]{1,19}$",
                "type": "string",
              },
            },
            "required": [
              "body",
              "goalIds",
              "dateFrom",
              "dateTo",
            ],
            "type": "object",
          },
          "name": "create_rule",
        },
      ]
    `);
  } finally {
    await client.close();
  }
});
