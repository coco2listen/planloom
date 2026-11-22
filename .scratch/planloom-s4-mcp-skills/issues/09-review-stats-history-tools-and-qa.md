# 09: 复盘、复习、统计与变更历史工具及只读问答

Status: resolved
Blocked by: 03, 04

## What to build

只想查近期投入或历史的用户可以在对话中直接得到只读查询结果：复盘、到期复习轮次、统计及对象变更历史，答案能追溯到投入、业务日期与变更来源。本票交付这四个工具，以及 MCP 问答集中的 10 个只读问答。

工具：`get_day_review`、`list_due_review_rounds`、`get_stats`、`list_entity_history`。

## 验收条件

- [x] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据（含 `null`）。
- [x] `MCP-qa-01..10` 核对 JSONL 中的实际答复，覆盖 `null` 与 0、不完整周期、共享投入占比可超 100%、变更渠道与 `viaPendingChange`。不只凭工具轨迹判定答对。
- [x] 统计定向用例：省略参数时读取默认统计。传入格式合法但晚于当前业务日期的 `anchor` 时返回 `VALIDATION_FAILED`，不退回默认值。
- [x] `tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 8、31。验收清单 J24（问答）。
- [S4 spec](../spec.md) 测试表「统计与历史问答」 · [评估种子与场景](../../planloom-clarify/issues/53-mcp-eval-seed-data.md) Q12。


## Comments

### 自主决定与验收（2026-11-21）

- 四个读取工具复用现有 MCP HTTP 适配器。输入拒绝额外字段，响应按契约 1.2.0 手写 Zod schema，保留业务 `null` 和已知结构中的新增字段。统计参数省略时由服务解析业务默认值；没有改动 HTTP 契约。
- 在 Java 25 测试服务、完整世界 `862ff19e152bca7ebe6f3573362307bb06efc03b02685cfd5288c1e3d74c07ec` 及隔离的 `codex-cli 0.169.0` 上验证。每个场景独立复制数据库，并使用独立的 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME`。四个工具实际成功。2026-03-19 锚点收到 HTTP 400 `VALIDATION_FAILED`，Codex JSONL 记录该调用为 `failed`。
- 十个问答的 JSONL 最终答复逐一精确匹配。无计划日的 `plannedMinutes` 为 `null`，有计划未执行日的 `totalActualSeconds` 为 `0`。共享目标合计占比为 17,951 基点。变更历史分别追溯 Web 执行、MCP 提议及生效状态。
- 最终证据保存在工单工作树 `local/evals/.runs/`。定向及 QA01–05、QA07–09 使用 `read-context-2oegFj`。QA06 允许使用合法的辅助任务只读工具后，用 `read-context-64f0WN` 独立复验。QA10 明确统计锚点后，用 `read-context-A5n4kV` 独立复验。每个场景目录含 `turn-1.jsonl` 和 `projection.json`。
- 集成分支的 [tools/list 快照](../../../local/src/tools-list.snap) 共 51 项。这四项的工具名和输入 schema 均已与 stdio 实际暴露结果逐项比对。

- 集成复验核对两日复盘与正式日计划。若另读同日计划核对是否存在正式稿，范围保持在两个提问日期。仍须分别读回两日复盘并给出原定答案，第 01 题与其他九题的快照均保持。证据 `/private/tmp/planloom-s4-final.dxnXuk/evals/read-context-xqNY0k/`（第 01 题）及 `read-context-jhzhRG/`。
