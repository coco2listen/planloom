import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { z } from "zod/v4";
import { requestPlanloom } from "./http.js";
import { writePlanloom } from "./write.js";

test("第一次响应丢失后，同一写入使用同键和相同请求体确认结果", async () => {
  const home = await mkdtemp(join(tmpdir(), "planloom-write-"));
  const attempts: { key: unknown; body: string }[] = [];
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(chunk);
    }
    attempts.push({ key: request.headers["idempotency-key"], body: Buffer.concat(chunks).toString() });
    if (attempts.length === 1) {
      request.socket.destroy();
    } else {
      response.writeHead(201, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ code: "SUCCESS", message: "操作成功", data: { title: "临时规则" } }));
    }
  });
  try {
    const listening = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await listening;
    const { port } = server.address() as AddressInfo;
    await writeFile(join(home, "config.json"), JSON.stringify({ port }));
    await writeFile(join(home, "mcp-token"), "fixture-token", { mode: 0o600 });
    vi.stubEnv("PLANLOOM_HOME", home);
    const result = await writePlanloom({
      path: "/api/rules",
      method: "POST",
      body: { title: "临时规则" },
      responses: { 201: z.object({ title: z.string() }) },
    });
    const first = attempts[0];
    expect({
      actual: result,
      attempts: attempts.map(({ key, body }) => ({
        sameKey: key === first?.key,
        keyFormat: typeof key === "string" && /^[0-9a-f-]{36}$/.test(key) ? "UUID" : "missing or invalid",
        body,
      })),
    }).toMatchInlineSnapshot(`
      {
        "actual": {
          "data": {
            "title": "临时规则",
          },
          "outcome": "APPLIED",
        },
        "attempts": [
          {
            "body": "{\"title\":\"临时规则\"}",
            "keyFormat": "UUID",
            "sameKey": true,
          },
          {
            "body": "{\"title\":\"临时规则\"}",
            "keyFormat": "UUID",
            "sameKey": true,
          },
        ],
      }
    `);
  } finally {
    vi.unstubAllEnvs();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("规则写入和待确认变化提供统一字段并保留原始字段", async () => {
  const home = await mkdtemp(join(tmpdir(), "planloom-write-outcome-"));
  const applied = { outcome: "APPLIED", rule: { ruleId: "12" } };
  const proposal = { outcome: "PENDING_CHANGE", pendingChange: { pendingChangeId: "13", webPath: "/goals/10" } };
  const server = createServer((request, response) => {
    const isPending = request.url === "/api/goals/10/pause";
    response.writeHead(isPending ? 202 : 201, { "Content-Type": "application/json" });
    response.end(JSON.stringify({
      code: isPending ? "PENDING_CHANGE_CREATED" : "SUCCESS", message: "",
      data: isPending ? proposal : applied,
    }));
  });
  try {
    const listening = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await listening;
    const { port } = server.address() as AddressInfo;
    await writeFile(join(home, "config.json"), JSON.stringify({ port }));
    await writeFile(join(home, "mcp-token"), "fixture-token", { mode: 0o600 });
    vi.stubEnv("PLANLOOM_HOME", home);

    const created = await writePlanloom({
      path: "/api/rules", method: "POST", responses: { 201: z.looseObject({}) },
    }, { outcome: "wrapped", appliedField: "rule" });
    const pending = await writePlanloom({
      path: "/api/goals/10/pause", method: "POST", responses: { 202: z.looseObject({}) },
    }, { outcome: "wrapped" });
    expect({ created, pending }).toMatchInlineSnapshot(`
      {
        "created": {
          "data": {
            "ruleId": "12",
          },
          "outcome": "APPLIED",
          "rule": {
            "ruleId": "12",
          },
        },
        "pending": {
          "outcome": "PENDING_CHANGE",
          "pendingChange": {
            "pendingChangeId": "13",
            "webPath": "/goals/10",
          },
          "webPath": "/goals/10",
        },
      }
    `);
  } finally {
    vi.unstubAllEnvs();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("MCP 读取在发送前与等待响应期间都传播调用方取消原因", async () => {
  const home = await mkdtemp(join(tmpdir(), "planloom-read-cancel-"));
  const controllers = [new AbortController(), new AbortController(), new AbortController()];
  const reason = new Error("调用方已经取消读取");
  const server = createServer((request, response) => {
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
    await writeFile(join(home, "config.json"), JSON.stringify({ port }));
    await writeFile(join(home, "mcp-token"), "fixture-token", { mode: 0o600 });
    vi.stubEnv("PLANLOOM_HOME", home);

    controllers[0]!.abort(reason);
    const read = (path: string, controller: AbortController) => requestPlanloom({
      path, signal: controller.signal, responses: { 200: z.looseObject({}) },
    }).catch(error => error === reason ? reason.message : String(error));
    expect(await Promise.all([
      read("/api/early", controllers[0]!),
      read("/api/headers", controllers[1]!),
      read("/api/body", controllers[2]!),
    ])).toMatchInlineSnapshot(`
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
    await rm(home, { recursive: true, force: true });
  }
});
