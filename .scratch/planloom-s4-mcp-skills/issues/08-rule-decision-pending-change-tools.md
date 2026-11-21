# 08: 规则、决策与待确认变更工具

Status: ready-for-agent
Blocked by: 03, 04

## What to build

Codex 可以通过 MCP 读取和维护规则与决策，并读取待确认变更的实际状态。新建长期规则只生成 `RULE_CREATE` 提议，确认前不出现在规划读取中。

工具：`list_rules`、`create_rule`、`update_rule_text`、`change_rule_scope`、`disable_rule`、`enable_rule`、`list_decisions`、`create_decision`、`update_decision`、`list_pending_changes`、`get_pending_change`。

## 验收条件

- [ ] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据，写入区分 `APPLIED` 与 `PENDING_CHANGE`。
- [ ] 不带日期区间的 `create_rule` 返回 202，确认前 `list_rules` 指定日期时不返回它。`get_pending_change` 读回 `PENDING`、`REJECTED`、`INVALIDATED`、`APPLIED` 的实际状态。
- [ ] 提议类 schema 只暴露适用的 `aiNote`、`supersedesPendingChangeId`，不含 `previewBasis`。`tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 15、16。验收清单 A6、D9（真实 Codex 前置）、J24。
- [S4 spec](../spec.md) 测试表「工具发现与定向调用」。
