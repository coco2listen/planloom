import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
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

test("MCP 保留健康响应的 null 字段并转发服务端 Problem", async () => {
  let rejected = false;
  const server = createServer((_request, response) => {
    if (rejected) {
      response.writeHead(503, { "Content-Type": "application/problem+json" });
      response.end(JSON.stringify({
        type: "urn:planloom:problem:database-unavailable",
        status: 503,
        code: "DATABASE_UNAVAILABLE",
        title: "数据库不可用",
      }));
      return;
    }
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
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/planloom-mcp.js", import.meta.url))],
      env: { SERVER_PORT: String(port) },
    }));
    const result = await client.callTool({ name: "get_health", arguments: {} });
    rejected = true;
    const rejection = await client.callTool({ name: "get_health", arguments: {} });
    expect(result.structuredContent).toEqual({
      futureNullableField: null, pid: 123, service: "planloom", status: "UP",
    });
    expect(rejection.isError).toBe(true);
    expect(rejection.structuredContent).toEqual({
      code: "DATABASE_UNAVAILABLE",
      status: 503,
      title: "数据库不可用",
      type: "urn:planloom:problem:database-unavailable",
    });
  } finally {
    await client.close();
    server.close();
  }
});

test("stdio 固定发送请求标记，写入断线时返回错误且不读回或重发", async () => {
  const requests: string[] = [];
  const decisions = [];
  const droppedReads = new Set<string>();
  const server = createServer((request, response) => {
    requests.push(request.method + " " + request.url);
    if (request.headers["x-planloom-request"] !== "1" || request.headers.authorization !== undefined
        || request.headers["idempotency-key"] !== undefined) {
      response.writeHead(400).end();
      return;
    }
    if (request.method === "GET" && request.url && !droppedReads.has(request.url)) {
      droppedReads.add(request.url);
      request.socket.destroy();
      return;
    }
    const send = (status: number, data: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ code: "SUCCESS", message: "", data }));
    };
    if (request.url?.startsWith("/api/schedule/effective?")) {
      send(200, { days: [], focusMinutes: 50, restMinutes: 10, researchAdviceEnabled: false });
      return;
    }
    if (request.method === "GET") {
      send(200, { items: decisions, total: decisions.length,
        statusCounts: { pending: decisions.length, confirmed: 0, skipped: 0 } });
      return;
    }
    const decision = {
      decisionId: String(decisions.length + 1), question: "读取业务决策",
      status: "PENDING", conclusion: null, links: [], dependsOn: [], updatedAt: "2026-11-19T04:00:00Z",
    };
    decisions.push(decision);
    if (decisions.length === 1) request.socket.destroy();
    else send(201, decision);
  });
  const client = new Client({ name: "planloom-expect-test", version: "1.0.0" });
  try {
    const listening = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await listening;
    const { port } = server.address() as AddressInfo;
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/planloom-mcp.js", import.meta.url))],
      env: { SERVER_PORT: String(port) },
    }));
    const oldArgs = await client.callTool({
      name: "update_rule_text",
      arguments: { ruleId: "1", body: "旧参数", requestId: "91a0c24f-f44a-4a7a-a5a0-07fd7d4d93a3" },
    });
    const initial = await client.callTool({ name: "list_decisions", arguments: {} });
    const schedule = await client.callTool({
      name: "get_effective_schedule", arguments: { from: "2026-11-19", to: "2026-11-19" },
    });
    const body = { question: "读取业务决策", status: "PENDING" };
    const unknown = await client.callTool({ name: "create_decision", arguments: body });
    const fresh = await client.callTool({ name: "create_decision", arguments: body });
    expect({
      requests, legacyRejected: oldArgs.isError, initialCount: initial.structuredContent?.total,
      schedule: schedule.structuredContent,
      unknownCode: unknown.structuredContent?.code, failedWrite: unknown.isError,
      next: fresh.structuredContent, totalWrites: decisions.length,
    }).toMatchInlineSnapshot(`
      {
        "failedWrite": true,
        "initialCount": 0,
        "legacyRejected": true,
        "next": {
          "conclusion": null,
          "decisionId": "2",
          "dependsOn": [],
          "links": [],
          "question": "读取业务决策",
          "status": "PENDING",
          "updatedAt": "2026-11-19T04:00:00Z",
        },
        "requests": [
          "GET /api/decisions",
          "GET /api/decisions",
          "GET /api/schedule/effective?from=2026-11-19&to=2026-11-19",
          "GET /api/schedule/effective?from=2026-11-19&to=2026-11-19",
          "POST /api/decisions",
          "POST /api/decisions",
        ],
        "schedule": {
          "days": [],
          "focusMinutes": 50,
          "researchAdviceEnabled": false,
          "restMinutes": 10,
        },
        "totalWrites": 2,
        "unknownCode": "SERVICE_UNAVAILABLE",
      }
    `);
  } finally {
    await client.close();
    server.close();
  }
});
