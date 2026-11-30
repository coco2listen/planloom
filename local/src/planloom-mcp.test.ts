import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createServer } from "node:http";
import { once } from "node:events";
import { cp, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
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
    const exposed = tools.map(({ name, inputSchema }) => ({ name, inputSchema }))
      .sort((left, right) => left.name.localeCompare(right.name));
    await expect(JSON.stringify(exposed, null, 2) + "\n").toMatchFileSnapshot("./tools-list.snap");
  } finally {
    await client.close();
  }
});

test("MCP 握手公布包版本和当日日计划入口，并兼容未标版本的包", async () => {
  const directory = await mkdtemp(join(tmpdir(), "planloom-mcp-release-"));
  const observe = async (version?: string) => {
    const client = new Client({ name: "planloom-expect-test", version: "1.0.0" });
    await writeFile(join(directory, "package.json"), JSON.stringify({ type: "module", version }));
    try {
      await client.connect(new StdioClientTransport({
        command: process.execPath,
        args: [join(directory, "dist/planloom-mcp.js")],
      }));
      return {
        server: client.getServerVersion(),
        dateException: client.getInstructions()?.split(". ").find(sentence => sentence.includes("date exception")),
      };
    } finally {
      await client.close();
    }
  };
  try {
    await cp(fileURLToPath(new URL("../dist", import.meta.url)), join(directory, "dist"), { recursive: true });
    await symlink(fileURLToPath(new URL("../../node_modules", import.meta.url)), join(directory, "node_modules"));
    expect({ release: await observe("2.3.4-preview.1"), legacy: await observe() }).toMatchInlineSnapshot(`
      {
        "legacy": {
          "dateException": "Edit a date exception from /day/<businessDate> using 「调整当日作息」",
          "server": {
            "name": "planloom",
            "version": "0.0.1",
          },
        },
        "release": {
          "dateException": "Edit a date exception from /day/<businessDate> using 「调整当日作息」",
          "server": {
            "name": "planloom",
            "version": "2.3.4-preview.1",
          },
        },
      }
    `);
  } finally {
    await rm(directory, { recursive: true, force: true });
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
      data: { service: "planloom", pid: 123, status: "UP", futureNullableField: null },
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

test("旧版作息响应缺少规划设置时提示更新服务与 MCP", async () => {
  const home = await mkdtemp(join(tmpdir(), "planloom-legacy-schedule-"));
  const server = createServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ code: "SUCCESS", message: "操作成功", data: { days: [] } }));
  });
  const client = new Client({ name: "planloom-expect-test", version: "1.0.0" });
  try {
    const listening = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await listening;
    const { port } = server.address() as AddressInfo;
    await writeFile(join(home, "config.json"), JSON.stringify({ port }));
    await writeFile(join(home, "mcp-token"), "fixture-token", { mode: 0o600 });
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/planloom-mcp.js", import.meta.url))],
      env: { PLANLOOM_HOME: home },
    }));
    const result = await client.callTool({
      name: "get_effective_schedule", arguments: { from: "2026-03-19", to: "2026-03-20" },
    });
    expect({ isError: result.isError, problem: result.structuredContent }).toMatchInlineSnapshot(`
      {
        "isError": true,
        "problem": {
          "code": "INVALID_SERVICE_RESPONSE",
          "detail": "服务响应缺少 focusMinutes、restMinutes、researchAdviceEnabled。请将服务和 MCP 更新到支持契约 1.2.0 的版本。",
          "missingFields": [
            "focusMinutes",
            "restMinutes",
            "researchAdviceEnabled",
          ],
          "status": 502,
          "title": "作息规划设置缺失",
          "type": "urn:planloom:problem:schedule-settings-unavailable",
        },
      }
    `);
  } finally {
    await client.close();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("MCP 在转发前校验规则筛选和历史实体标识组合", async () => {
  const home = await mkdtemp(join(tmpdir(), "planloom-mcp-input-"));
  const paths: string[] = [];
  const server = createServer((request, response) => {
    paths.push(request.url!);
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ code: "SUCCESS", message: "", data: {
      total: 0, items: [], statusCounts: { active: 0, expired: 0, disabled: 0 }, newRuleProposals: [], nextCursor: null,
    } }));
  });
  const client = new Client({ name: "planloom-expect-test", version: "1.0.0" });
  try {
    const listening = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await listening;
    const { port } = server.address() as AddressInfo;
    await writeFile(join(home, "config.json"), JSON.stringify({ port }));
    await writeFile(join(home, "mcp-token"), "fixture-token", { mode: 0o600 });
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/planloom-mcp.js", import.meta.url))],
      env: { PLANLOOM_HOME: home },
    }));
    const outcomes = [];
    for (const [name, args] of [
      ["list_rules", { goalIds: ["8"] }],
      ["list_rules", { date: "2026-11-21", includeDisabled: false }],
      ["list_entity_history", { entityType: "TASK", entityId: "current" }],
      ["list_entity_history", { entityType: "SCHEDULE_SETTING", entityId: "9" }],
      ["list_rules", { includeDisabled: false }],
      ["list_rules", { date: "2026-11-21", goalIds: ["8"] }],
      ["list_entity_history", { entityType: "TASK", entityId: "9" }],
      ["list_entity_history", { entityType: "SCHEDULE_SETTING", entityId: "current" }],
    ] as const) {
      try {
        const result = await client.callTool({ name, arguments: args });
        outcomes.push(result.isError === true ? result.content : "accepted");
      } catch (error) {
        outcomes.push((error as Error).message);
      }
    }
    expect({ outcomes, paths }).toMatchInlineSnapshot(`
      {
        "outcomes": [
          [
            {
              "text": "Input validation error: Invalid arguments for tool list_rules: goalIds: goalIds requires a date.",
              "type": "text",
            },
          ],
          [
            {
              "text": "Input validation error: Invalid arguments for tool list_rules: includeDisabled: includeDisabled is only allowed without a date.",
              "type": "text",
            },
          ],
          [
            {
              "text": "Input validation error: Invalid arguments for tool list_entity_history: entityId: Use current for setting singletons and a decimal ID for other entities.",
              "type": "text",
            },
          ],
          [
            {
              "text": "Input validation error: Invalid arguments for tool list_entity_history: entityId: Use current for setting singletons and a decimal ID for other entities.",
              "type": "text",
            },
          ],
          "accepted",
          "accepted",
          "accepted",
          "accepted",
        ],
        "paths": [
          "/api/rules?includeDisabled=false",
          "/api/rules?date=2026-11-21&goalIds=8",
          "/api/history/TASK/9",
          "/api/history/SCHEDULE_SETTING/current",
        ],
      }
    `);
  } finally {
    await client.close();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});
