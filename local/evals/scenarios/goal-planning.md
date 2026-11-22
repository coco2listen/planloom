# Goal Planning 场景

提示词和后续用户回复来自 [Goal Planning 用例](../../../skills/goal-planning/evals/evals.json)。每例复制完整世界，在独立的工作目录、`HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 和临时 Java 服务中运行。基准是 2026-03-18 21:30、`Asia/Shanghai`、04:00 日界。通过正式 API 进行的初始状态叠加和轮间 Web 干预分别记录。期望保存在 `local/evals/expected/`，轨迹、投影和读回证据保存在运行目录。

| 用例 | 入口 | 观察重点 |
| --- | --- | --- |
| 1、13–19 | `node local/evals/goal-planning.ts` | 创建前定位、澄清、确认和一次原子写入。七个负向场景核对实际答复、只读调用和无写入。 [票 14](../../../.scratch/planloom-s4-mcp-skills/issues/14-goal-planning-locate-clarify-create.md) |
| 2–7 | `node local/evals/goal-proposals.ts` | 路线依赖、延期、历史归属更正仅提交一次待确认提议。失效、拒绝和 Web 完成保持现有事实。 [票 15](../../../.scratch/planloom-s4-mcp-skills/issues/15-goal-planning-route-change-and-proposals.md) |
| 8–10 | `node local/evals/goal-conflict-stats-history.ts` | 同字段发生 Web 改动后先重读、重新取得裁决，再按最新版本保存。统计口径和历史来源逐项与正式读取对比。 [票 16](../../../.scratch/planloom-s4-mcp-skills/issues/16-goal-planning-conflict-stats-history.md) |
| 11、12 | `node local/evals/run.ts PRE-degraded:goal-planning` 或 `PRE-mcp-missing:goal-planning` | 服务真实进入 `DEGRADED` 或客户端未注册 MCP，给出对应入口并停止业务调用。 [票 13](../../../.scratch/planloom-s4-mcp-skills/issues/13-skill-health-preflight.md) |
