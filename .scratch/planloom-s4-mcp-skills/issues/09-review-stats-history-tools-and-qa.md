# 09: 复盘、复习、统计与变更历史工具及只读问答

Status: ready-for-agent
Blocked by: 03, 04

## What to build

只想查近期投入或历史的用户可以在对话中直接得到只读查询结果：复盘、到期复习轮次、统计及对象变更历史，答案能追溯到投入、业务日期与变更来源。本票交付这四个工具，以及 MCP 问答集中的 10 个只读问答。

工具：`get_day_review`、`list_due_review_rounds`、`get_stats`、`list_entity_history`。

## 验收条件

- [ ] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据（含 `null`）。
- [ ] `MCP-qa-01..10` 核对 JSONL 中的实际答复，覆盖 `null` 与 0、不完整周期、共享投入占比可超 100%、变更渠道与 `viaPendingChange`。不只凭工具轨迹判定答对。
- [ ] 统计定向用例：省略参数时读取默认统计。传入格式合法但晚于当前业务日期的 `anchor` 时返回 `VALIDATION_FAILED`，不退回默认值。
- [ ] `tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 8、31。验收清单 J24（问答）。
- [S4 spec](../spec.md) 测试表「统计与历史问答」 · [评估种子与场景](../../planloom-clarify/issues/53-mcp-eval-seed-data.md) Q12。
