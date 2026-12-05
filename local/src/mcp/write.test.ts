import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { expect, test, vi } from "vitest";
import { z } from "zod/v4";
import { requestPlanloom } from "./http.js";

test("MCP 规则写入返回 API 提供的业务数据", async () => {
  const rule = {
    ruleId: "12", body: "留出休息时间", status: "ACTIVE", displayStatus: "ACTIVE",
    disabledReason: null, disabledAt: null, allowedActions: [], blockedActions: [],
    scope: { goals: [], dateFrom: null, dateTo: null, kind: "GLOBAL" },
  };
  const created = { outcome: "APPLIED", rule };
  const updated = { ...rule, body: "午后留出休息时间" };
  const server = createServer((request, response) => {
    if (request.method === "POST" && request.url === "/api/rules") {
      response.writeHead(201, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ code: "SUCCESS", message: "", data: created }));
      return;
    }
    if (request.method === "PATCH" && request.url === "/api/rules/12") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ code: "SUCCESS", message: "", data: updated }));
      return;
    }
    response.writeHead(404).end();
  });
  const client = new Client({ name: "planloom-expect-test", version: "1.0.0" });
  try {
    const listening = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await listening;
    const { port } = server.address() as AddressInfo;
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../../dist/planloom-mcp.js", import.meta.url))],
      env: { SERVER_PORT: String(port) },
    }));

    const create = await client.callTool({ name: "create_rule",
      arguments: { body: rule.body, goalIds: [], dateFrom: null, dateTo: null },
    });
    const update = await client.callTool({ name: "update_rule_text",
      arguments: { ruleId: rule.ruleId, body: updated.body },
    });
    expect(create.structuredContent).toEqual(created);
    expect(update.structuredContent).toEqual(updated);
  } finally {
    await client.close();
    server.close();
  }
});

test("MCP 读取在发送前与等待响应期间都传播调用方取消原因", async () => {
  const controllers = [new AbortController(), new AbortController(), new AbortController()];
  const reason = new Error("调用方已经取消读取");
  const generated = new Map<string, { phase: string; controller: AbortController; reason: unknown }>();
  const requested: string[] = [];
  const server = createServer((request, response) => {
    requested.push(request.url!);
    const candidate = generated.get(request.url!);
    if (candidate) {
      if (candidate.phase === "body") {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.write("{");
      } else {
        candidate.controller.abort(candidate.reason);
      }
      return;
    }
    if (request.url === "/api/headers") {
      controllers[1]!.abort(reason);
    } else {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.write("{");
      setTimeout(() => controllers[2]!.abort(reason), 50);
    }
  });
  try {
    const listening = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await listening;
    const { port } = server.address() as AddressInfo;
    vi.stubEnv("SERVER_PORT", String(port));

    controllers[0]!.abort(reason);
    const read = (path: string, controller: AbortController) => requestPlanloom({
      path, signal: controller.signal, responses: { 200: z.looseObject({}) },
    }).catch(error => error === reason ? reason.message : String(error));
    const original = await Promise.all([
      read("/api/early", controllers[0]!),
      read("/api/headers", controllers[1]!),
      read("/api/body", controllers[2]!),
    ]);
    const counterexamples = [];
    let cases = 0;
    const realFetch = globalThis.fetch;
    const transport = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
      const response = await realFetch(input, options);
      const candidate = generated.get(new URL(String(input)).pathname);
      if (candidate?.phase === "body") {
        const json = response.json.bind(response);
        vi.spyOn(response, "json").mockImplementation(() => {
          candidate.controller.abort(candidate.reason);
          return json();
        });
      }
      return response;
    });
    try {
      for (const phase of ["before", "headers", "body"]) {
        for (const cancellation of [new Error("用户离开"), new DOMException("用户取消", "AbortError"), { fixture: "取消" }]) {
          const path = "/api/cancel-" + cases;
          const controller = new AbortController();
          generated.set(path, { phase, controller, reason: cancellation });
          if (phase === "before") controller.abort(cancellation);
          const actual: unknown = await requestPlanloom({ path, signal: controller.signal,
            responses: { 200: z.looseObject({}) } }).catch(error => error);
          const reached = requested.includes(path);
          cases++;
          if (actual !== cancellation || reached !== (phase !== "before")) {
            counterexamples.push({ phase, cancellation, reached, actual });
          }
        }
      }
    } finally {
      transport.mockRestore();
    }
    expect({ cases, counterexamples }).toMatchInlineSnapshot(`
      {
        "cases": 9,
        "counterexamples": [],
      }
    `);
    expect(original).toMatchInlineSnapshot(`
      [
        "调用方已经取消读取",
        "调用方已经取消读取",
        "调用方已经取消读取",
      ]
    `);
  } finally {
    vi.unstubAllEnvs();
    server.closeAllConnections();
    server.close();
  }
});

test("默认 MCP 后端使用回环地址的 18080 端口", async () => {
  vi.stubEnv("SERVER_PORT", undefined);
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({ code: "SUCCESS", message: "", data: { status: "UP" } }),
  );
  try {
    await requestPlanloom({ path: "/api/health", responses: { 200: z.object({ status: z.literal("UP") }) } });
    expect(String(fetch.mock.calls[0]?.[0])).toBe("http://127.0.0.1:18080/api/health");
  } finally {
    fetch.mockRestore();
    vi.unstubAllEnvs();
  }
});
