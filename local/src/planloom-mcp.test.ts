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

test("审批读回要求成对的正值操作 ID，并兼容旧版同时省略", async () => {
  const home = await mkdtemp(join(tmpdir(), "planloom-mcp-approval-"));
  const proposal = {
    pendingChangeId: "1", changeType: "RULE_CREATE", status: "PENDING",
    target: { type: "RULE", id: null, name: "记录规则", deleted: false },
    goalId: null,
    proposedBy: { channel: "MCP", clientLabel: null, changedAt: "2026-11-19T04:00:00Z" },
    aiNote: null, possiblyStale: false, invalidReason: null, rejectReason: null,
    resolvedAt: null, resolvedBy: null, supersededById: null, supersedesId: null,
    webPath: "/rules", allowedActions: ["CONFIRM"], blockedActions: [],
  };
  let operationIds: Record<string, string | null> = {};
  const server = createServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ code: "SUCCESS", message: "操作成功", data: { ...proposal, ...operationIds } }));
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
    const read = async (ids: typeof operationIds) => {
      operationIds = ids;
      const result = await client.callTool({ name: "get_pending_change", arguments: { pendingChangeId: "1" } });
      const content = result.structuredContent;
      return result.isError ? { problem: content?.code }
        : { proposedOperationId: content?.proposedOperationId, resolvedOperationId: content?.resolvedOperationId };
    };
    expect({
      legacy: await read({}),
      current: await read({ proposedOperationId: "1234", resolvedOperationId: null }),
      missingResolution: await read({ proposedOperationId: "1234" }),
      missingProposal: await read({ resolvedOperationId: "1234" }),
      zeroProposal: await read({ proposedOperationId: "0", resolvedOperationId: null }),
      zeroResolution: await read({ proposedOperationId: "1234", resolvedOperationId: "0" }),
    }).toMatchInlineSnapshot(`
      {
        "current": {
          "proposedOperationId": "1234",
          "resolvedOperationId": null,
        },
        "legacy": {
          "proposedOperationId": undefined,
          "resolvedOperationId": undefined,
        },
        "missingProposal": {
          "problem": "INVALID_SERVICE_RESPONSE",
        },
        "missingResolution": {
          "problem": "INVALID_SERVICE_RESPONSE",
        },
        "zeroProposal": {
          "problem": "INVALID_SERVICE_RESPONSE",
        },
        "zeroResolution": {
          "problem": "INVALID_SERVICE_RESPONSE",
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
    const rejected: Record<string, string[]> = {};
    const counterexamples = [];
    async function observe(name: string, args: Record<string, unknown>, label: string, expectedAllowed: boolean) {
      const initial = paths.length;
      const result = await client.callTool({ name, arguments: args });
      const forwarded = paths.length - initial;
      if (forwarded !== Number(expectedAllowed) || (result.isError === true) === expectedAllowed) {
        counterexamples.push({ name, args, expectedAllowed, forwarded, result: result.content });
      }
      if (result.isError === true) {
        const message = JSON.stringify(result.content);
        (rejected[message] ??= []).push(label);
      }
    }

    for (const date of [undefined, "2026-11-21"]) {
      for (const includeDisabled of [undefined, false, true]) {
        for (const goalIds of [undefined, ["8"]]) {
          const args = { date, includeDisabled, goalIds };
          // 按调用模式的字段白名单判定，与被测的组合校验实现独立。
          const allowedFields = date === undefined ? ["includeDisabled"] : ["date", "goalIds"];
          const requestedFields = Object.keys(args).filter(field => args[field as keyof typeof args] !== undefined);
          const allowed = requestedFields.every(field => allowedFields.includes(field));
          await observe("list_rules", args, JSON.stringify(args), allowed);
        }
      }
    }
    for (const entityType of [
      "GOAL", "TASK", "RULE", "ACTIVITY_TAG", "SCHEDULE_EXCEPTION", "REVIEW_SEQUENCE", "DECISION",
      "SCHEDULE_SETTING", "REPETITION_SETTING",
    ]) {
      for (const entityId of ["9", "current"]) {
        const permittedId = entityType === "SCHEDULE_SETTING" || entityType === "REPETITION_SETTING" ? "current" : "9";
        await observe("list_entity_history", { entityType, entityId }, entityType + "/" + entityId, entityId === permittedId);
      }
    }

    expect({ counterexamples, rejected, paths }).toMatchInlineSnapshot(`
      {
        "counterexamples": [],
        "paths": [
          "/api/rules",
          "/api/rules?includeDisabled=false",
          "/api/rules?includeDisabled=true",
          "/api/rules?date=2026-11-21",
          "/api/rules?date=2026-11-21&goalIds=8",
          "/api/history/GOAL/9",
          "/api/history/TASK/9",
          "/api/history/RULE/9",
          "/api/history/ACTIVITY_TAG/9",
          "/api/history/SCHEDULE_EXCEPTION/9",
          "/api/history/REVIEW_SEQUENCE/9",
          "/api/history/DECISION/9",
          "/api/history/SCHEDULE_SETTING/current",
          "/api/history/REPETITION_SETTING/current",
        ],
        "rejected": {
          "[{"type":"text","text":"Input validation error: Invalid arguments for tool list_entity_history: entityId: Use current for setting singletons and a decimal ID for other entities."}]": [
            "GOAL/current",
            "TASK/current",
            "RULE/current",
            "ACTIVITY_TAG/current",
            "SCHEDULE_EXCEPTION/current",
            "REVIEW_SEQUENCE/current",
            "DECISION/current",
            "SCHEDULE_SETTING/9",
            "REPETITION_SETTING/9",
          ],
          "[{"type":"text","text":"Input validation error: Invalid arguments for tool list_rules: goalIds: goalIds requires a date."}]": [
            "{"goalIds":["8"]}",
            "{"includeDisabled":false,"goalIds":["8"]}",
            "{"includeDisabled":true,"goalIds":["8"]}",
          ],
          "[{"type":"text","text":"Input validation error: Invalid arguments for tool list_rules: includeDisabled: includeDisabled is only allowed without a date."}]": [
            "{"date":"2026-11-21","includeDisabled":false}",
            "{"date":"2026-11-21","includeDisabled":false,"goalIds":["8"]}",
            "{"date":"2026-11-21","includeDisabled":true}",
            "{"date":"2026-11-21","includeDisabled":true,"goalIds":["8"]}",
          ],
        },
      }
    `);
  } finally {
    await client.close();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("stdio 只重试读取，写入断线后读事实并接受下一笔独立写入", async () => {
  const home = await mkdtemp(join(tmpdir(), "planloom-mcp-transport-"));
  const requests: string[] = [];
  const decisions = [];
  const droppedReads = new Set<string>();
  const server = createServer((request, response) => {
    requests.push(request.method + " " + request.url +
      (request.headers["idempotency-key"] ? " 带旧头" : ""));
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
      decisionId: String(decisions.length + 1), version: 0, question: "读取业务决策",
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
    await writeFile(join(home, "config.json"), JSON.stringify({ port, workspace: join(home, "space") }));
    await writeFile(join(home, "mcp-token"), "fixture-token", { mode: 0o600 });
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/planloom-mcp.js", import.meta.url))],
      env: { PLANLOOM_HOME: home },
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
      unknownCode: unknown.structuredContent?.code, observedCandidate: JSON.stringify(unknown.structuredContent?.readBack).includes('"decisionId":"1"'),
      next: fresh.structuredContent?.outcome, totalWrites: decisions.length,
    }).toMatchInlineSnapshot(`
      {
        "initialCount": 0,
        "legacyRejected": true,
        "next": "APPLIED",
        "observedCandidate": true,
        "requests": [
          "GET /api/decisions",
          "GET /api/decisions",
          "GET /api/schedule/effective?from=2026-11-19&to=2026-11-19",
          "GET /api/schedule/effective?from=2026-11-19&to=2026-11-19",
          "POST /api/decisions",
          "GET /api/decisions",
          "POST /api/decisions",
        ],
        "schedule": {
          "days": [],
          "focusMinutes": 50,
          "researchAdviceEnabled": false,
          "restMinutes": 10,
        },
        "totalWrites": 2,
        "unknownCode": "RESULT_UNVERIFIED",
      }
    `);
  } finally {
    await client.close();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});
