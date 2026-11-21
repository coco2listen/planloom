import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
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


test("运行中的 MCP 重读令牌，报告认证失败并保留成功响应中的 null", async () => {
  const home = await mkdtemp(join(tmpdir(), "planloom-mcp-"));
  const tokenFile = join(home, "mcp-token");
  const offeredTokens: string[] = [];
  let token = "first-fixture-token";
  const server = createServer((request, response) => {
    if (request.headers.authorization !== `Bearer ${token}`) {
      response.writeHead(401, { "Content-Type": "application/problem+json" });
      response.end(JSON.stringify({
        type: "urn:planloom:problem:mcp-token-invalid",
        status: 401,
        code: "MCP_TOKEN_INVALID",
        title: "MCP 令牌无效",
        detail: "MCP 令牌无效",
      }));
      return;
    }
    offeredTokens.push(token);
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({
      code: "SUCCESS",
      message: "操作成功",
      data: { service: "planloom", pid: 123, status: "UP", initialized: true, futureNullableField: null },
    }));
  });

  const client = new Client({ name: "planloom-expect-test", version: "1.0.0" });
  try {
    const listening = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await listening;
    const { port } = server.address() as AddressInfo;
    await writeFile(join(home, "config.json"), JSON.stringify({ port }));
    await writeFile(tokenFile, token, { mode: 0o600 });
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/planloom-mcp.js", import.meta.url))],
      env: { PLANLOOM_HOME: home },
    }));
    await client.callTool({ name: "get_health", arguments: {} });
    await writeFile(tokenFile, "stale-fixture-token");
    const rejection = await client.callTool({ name: "get_health", arguments: {} });
    token = "second-fixture-token";
    await writeFile(tokenFile, token);
    const result = await client.callTool({ name: "get_health", arguments: {} });
    expect({
      offeredTokens,
      rejection: { isError: rejection.isError, problem: rejection.structuredContent },
      result: result.structuredContent,
    }).toMatchInlineSnapshot(`
      {
        "offeredTokens": [
          "first-fixture-token",
          "second-fixture-token",
        ],
        "rejection": {
          "isError": true,
          "problem": {
            "code": "MCP_TOKEN_INVALID",
            "detail": "MCP 令牌无效",
            "status": 401,
            "title": "MCP 令牌无效",
            "type": "urn:planloom:problem:mcp-token-invalid",
          },
        },
        "result": {
          "futureNullableField": null,
          "initialized": true,
          "pid": 123,
          "service": "planloom",
          "status": "UP",
        },
      }
    `);
  } finally {
    await client.close();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});
