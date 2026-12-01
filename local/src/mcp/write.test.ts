import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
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
  const fixtures = new Map<string, { status: number; data: object }>([
    ["/api/rules", { status: 201, data: applied }],
    ["/api/goals/10/pause", { status: 202, data: proposal }],
  ]);
  const server = createServer((request, response) => {
    const fixture = fixtures.get(request.url!);
    if (!fixture) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(fixture.status, { "Content-Type": "application/json" });
    response.end(JSON.stringify({
      code: fixture.status === 202 ? "PENDING_CHANGE_CREATED" : "SUCCESS", message: "", data: fixture.data,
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
    const counterexamples = [];
    let cases = 0;
    for (const id of ["1", "42", "800000000000001"]) {
      const record = { id, name: "规划项 " + id };
      const approval = { pendingChangeId: id, webPath: "/goals/" + id };
      const paths = [
        { name: "rule", url: "/api/rules", method: "POST", status: 201, payload: { outcome: "APPLIED", rule: record },
          options: { outcome: "wrapped", appliedField: "rule" }, expected: { outcome: "APPLIED", rule: record, data: record } },
        { name: "milestone", url: "/api/milestones/" + id, method: "PATCH", status: 200,
          payload: { outcome: "APPLIED", milestone: record }, options: { outcome: "wrapped", appliedField: "milestone" },
          expected: { outcome: "APPLIED", milestone: record, data: record } },
        { name: "direct", url: "/api/tasks/" + id + "/pause", method: "POST", status: 200, payload: record,
          options: {}, expected: { outcome: "APPLIED", data: record } },
        { name: "wrapped proposal", url: "/api/goals/" + id + "/pause", method: "POST", status: 202,
          payload: { outcome: "PENDING_CHANGE", pendingChange: approval }, options: { outcome: "wrapped" },
          expected: { outcome: "PENDING_CHANGE", pendingChange: approval, webPath: approval.webPath } },
        { name: "direct proposal", url: "/api/goals/" + id + "/route-changes", method: "POST", status: 202, payload: approval,
          options: {}, expected: { outcome: "PENDING_CHANGE", pendingChange: approval, webPath: approval.webPath } },
      ] as const;
      for (const variant of paths) {
        fixtures.set(variant.url, { status: variant.status, data: variant.payload });
        const actual = await writePlanloom({ path: variant.url, method: variant.method,
          responses: { [variant.status]: z.looseObject({}) } }, variant.options);
        cases++;
        if (!isDeepStrictEqual(actual, variant.expected)) {
          counterexamples.push({ name: variant.name, id, expected: variant.expected, actual });
        }
      }
    }
    expect({ cases, counterexamples }).toMatchInlineSnapshot(`
      {
        "cases": 15,
        "counterexamples": [],
      }
    `);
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
    await writeFile(join(home, "config.json"), JSON.stringify({ port }));
    await writeFile(join(home, "mcp-token"), "fixture-token", { mode: 0o600 });
    vi.stubEnv("PLANLOOM_HOME", home);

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
    await rm(home, { recursive: true, force: true });
  }
});
