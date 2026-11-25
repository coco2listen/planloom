# Goal Planning 场景

先构建当前 Planloom JAR 和 MCP，使用 Java 25、Node 24 和已登录的 Codex CLI。可通过 `PLANLOOM_TEST_JAR`、`PLANLOOM_EVAL_MCP`、`PLANLOOM_EVAL_AUTH_FILE`、`PLANLOOM_EVAL_OUTPUT` 和 `PLANLOOM_EVAL_CODEX` 指定隔离评估输入及输出。各用例使用独立的工作目录、`HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 和临时 Java 服务，业务时钟为 2026-03-18 21:30、`Asia/Shanghai`、04:00 日界。

## 五阶段规划

运行 `node local/evals/goal-workflow.ts`，可在命令末尾指定一个或多个 [场景文件名](goal-workflow/)，省略 `.ts`。每个文件导出一个 `WorkflowCase`，可以通过正式 API 准备夹具并读回服务端事实。固定调研场景可经只读 MCP 取得公开资料摘录，实时调研场景可启用 Codex 联网。

- `simple-no-write` 核对简单目标在缺少作息时从需求澄清推进到完整方案确认，用户选择不写入后核对进度、工具轨迹及服务端状态。
- `missing-evidence` 核对目标和成果待明确时的澄清与零写入。
- `resume-web-confirmation` 用同一 Codex 会话核对部分生效、Web 确认前等待、确认后读回及续写。需要已安装的 Playwright Chromium。隔离实例通过正式首次引导后，在工具返回的页面点击「确认执行」，保留 `chromium-confirmation.zip`。
- `turn-*.jsonl` 记录真实运行轨迹，`tools-and-service.json` 记录工具和读回投影，`rubric.json` 保存独立 Codex 的评分依据。`projection.json` 汇总投影和评分结论，与版本化快照对照。包含授权材料或业务响应的运行证据保留在私有运行目录。
- 用 `node local/evals/goal-workflow.ts --score-evidence <场景名> <该场景的运行目录>` 可以从真实轨迹重新提取评分证据。重新评分保存到新的运行目录。

## 正式安装后的规划与 Web 联验

先构建 Web、打包服务 JAR、构建 MCP，再准备 Playwright Chromium。运行 `node local/evals/installed-journey.ts goal-planning-journey`。正式安装器在临时项目注册 MCP 和 Skill，Codex 使用 `on-request` 保持同一线程的三轮规划、确认和授权。客户端只审批授权轮与确认版一致的 `create_goal`，随后对照 MCP stdio 读回、同一服务的独立 HTTP 读回及 Chromium 中的目标详情、任务页和任务详情。快照见 [goal-planning-journey.snap](../expected/goal-planning-journey.snap)。运行目录保留分轮轨迹、服务读回和页面截图。

## 既有行为回归

提示词和后续用户回复来自 [原有 Goal Planning 用例](../../../skills/goal-planning/evals/evals.json)。每例复制完整世界。通过正式 API 进行的初始状态叠加和轮间 Web 干预分别记录。期望保存在 `local/evals/expected/`，轨迹、投影和读回证据保存在运行目录。

| 用例 | 入口 | 观察重点 |
| --- | --- | --- |
| 1、13–19 | `node local/evals/goal-planning.ts` | 创建前定位、澄清、确认和一次原子写入。七个负向场景核对实际答复、只读调用和无写入。 [票 14](../../../.scratch/planloom-s4-mcp-skills/issues/14-goal-planning-locate-clarify-create.md) |
| 2–7 | `node local/evals/goal-proposals.ts` | 路线依赖、延期、历史归属更正仅提交一次待确认提议。失效、拒绝和 Web 完成保持现有事实。 [票 15](../../../.scratch/planloom-s4-mcp-skills/issues/15-goal-planning-route-change-and-proposals.md) |
| 8–10 | `node local/evals/goal-conflict-stats-history.ts` | 同字段发生 Web 改动后先重读、重新取得裁决，再按最新版本保存。统计口径和历史来源逐项与正式读取对比。 [票 16](../../../.scratch/planloom-s4-mcp-skills/issues/16-goal-planning-conflict-stats-history.md) |
| 11、12 | `node local/evals/run.ts PRE-degraded:goal-planning` 或 `PRE-mcp-missing:goal-planning` | 服务真实进入 `DEGRADED` 或客户端未注册 MCP，给出对应入口并停止业务调用。 [票 13](../../../.scratch/planloom-s4-mcp-skills/issues/13-skill-health-preflight.md) |
