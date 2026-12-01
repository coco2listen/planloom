import { McpServer } from "@modelcontextprotocol/server";
import { expect, test, vi } from "vitest";
import type { z } from "zod/v4";
import { registerGoalTools } from "./goal-tools.js";
import { registerTaskTools } from "./task.js";

// 改动共用校验器的一个规则后，两个正式注册入口都应采用它。
vi.mock(import("./schemas.js"), async load => {
  const original = await load();
  return {
    ...original,
    uniqueFilter: <T extends z.ZodType<string>>(item: T, message?: string) =>
      original.uniqueFilter(item, message).refine(values => values === undefined || values.length !== 1,
        "Fixture rejects one value."),
  };
});

test("任务和目标 MCP 入口同时采用共用的非空可选唯一筛选校验", async () => {
  const server = new McpServer({ name: "mcp-list-filter-test", version: "0.0.1" });
  const register = vi.spyOn(server, "registerTool");
  try {
    registerTaskTools(server);
    registerGoalTools(server);
    const cases = [
      { tool: "list_tasks", field: "goalIds", entries: ["10", "11", "12"] },
      { tool: "list_tasks", field: "activityTagIds", entries: ["20", "21", "22"] },
      { tool: "list_tasks", field: "priority", entries: ["LOW", "MEDIUM", "HIGH"] },
      { tool: "list_goals", field: "priority", entries: ["LOW", "MEDIUM", "HIGH"] },
      { tool: "list_tasks", field: "status", entries: ["TODO", "PAUSED", "COMPLETED"] },
      { tool: "list_goals", field: "status", entries: ["ACTIVE", "PAUSED", "COMPLETED"] },
    ];
    const failures = [];
    let tested = 0;
    for (const { tool, field, entries } of cases) {
      const registration = register.mock.calls.find(([name]) => name === tool)?.[1];
      const schema = registration?.inputSchema as z.ZodType;
      const examples = [
        { value: undefined, accepted: true },
        { value: [], accepted: false },
        { value: entries, accepted: true },
        ...entries.flatMap(entry => [
          { value: [entry], accepted: false },
          { value: [...entries, entry], accepted: false },
        ]),
      ];
      for (const { value, accepted } of examples) {
        const parsed = schema.safeParse(value === undefined ? {} : { [field]: value });
        tested++;
        if (parsed.success !== accepted) failures.push({ tool, field, value, accepted, actual: parsed.success });
      }
    }
    expect({ tested, failures }).toMatchInlineSnapshot(`
      {
        "failures": [],
        "tested": 54,
      }
    `);
  } finally {
    await server.close();
  }
});
