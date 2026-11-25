# Goal Planning 场景

先构建当前 Planloom JAR 和 MCP，使用 Java 25、Node 24 和已登录的 Codex CLI。可通过 `PLANLOOM_TEST_JAR`、`PLANLOOM_EVAL_MCP`、`PLANLOOM_EVAL_AUTH_FILE`、`PLANLOOM_EVAL_OUTPUT` 和 `PLANLOOM_EVAL_CODEX` 指定隔离评估输入及输出。各用例使用独立的工作目录、`HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 和临时 Java 服务，业务时钟为 2026-03-18 21:30、`Asia/Shanghai`、04:00 日界。

## 九阶段重构

运行 `node local/evals/goal-workflow.ts`，可在命令末尾指定一个或多个 [场景名](../goal-workflow-cases.ts)。场景通过当前 API 准备作息。固定调研用例通过只读 MCP 提供公开资料的可重放摘录，实时调研用例启用 Codex 联网。

- 正常多轮场景核对现状、调研、能力覆盖、可行性和用户确认。只有取得具体写入授权的轮次可创建目标，创建后通过服务端读回结构。
- 边界场景覆盖关键证据缺失、跳阶段请求、未配置作息、已配置的零预算、不可行后的取舍、服务停止和响应不兼容。
- `turn-*.jsonl` 是真实运行轨迹，`projection.json` 与版本化快照对照，`rubric.json` 记录独立 Codex 评分及证据。过程快照和适用的评分项均通过才算该场景通过。包含授权材料或业务响应的运行证据保留在私有运行目录。
- 用 `node local/evals/goal-workflow.ts --score-evidence <场景名> <该场景的运行目录>` 可以从真实轨迹重新提取评分证据。重新评分会保留原始运行与原快照结论。

## 既有行为回归

提示词和后续用户回复来自 [原有 Goal Planning 用例](../../../skills/goal-planning/evals/evals.json)。每例复制完整世界。通过正式 API 进行的初始状态叠加和轮间 Web 干预分别记录。期望保存在 `local/evals/expected/`，轨迹、投影和读回证据保存在运行目录。

| 用例 | 入口 | 观察重点 |
| --- | --- | --- |
| 1、13–19 | `node local/evals/goal-planning.ts` | 创建前定位、澄清、确认和一次原子写入。七个负向场景核对实际答复、只读调用和无写入。 [票 14](../../../.scratch/planloom-s4-mcp-skills/issues/14-goal-planning-locate-clarify-create.md) |
| 2–7 | `node local/evals/goal-proposals.ts` | 路线依赖、延期、历史归属更正仅提交一次待确认提议。失效、拒绝和 Web 完成保持现有事实。 [票 15](../../../.scratch/planloom-s4-mcp-skills/issues/15-goal-planning-route-change-and-proposals.md) |
| 8–10 | `node local/evals/goal-conflict-stats-history.ts` | 同字段发生 Web 改动后先重读、重新取得裁决，再按最新版本保存。统计口径和历史来源逐项与正式读取对比。 [票 16](../../../.scratch/planloom-s4-mcp-skills/issues/16-goal-planning-conflict-stats-history.md) |
| 11、12 | `node local/evals/run.ts PRE-degraded:goal-planning` 或 `PRE-mcp-missing:goal-planning` | 服务真实进入 `DEGRADED` 或客户端未注册 MCP，给出对应入口并停止业务调用。 [票 13](../../../.scratch/planloom-s4-mcp-skills/issues/13-skill-health-preflight.md) |
