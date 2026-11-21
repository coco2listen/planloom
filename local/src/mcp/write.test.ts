import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { z } from "zod/v4";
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
