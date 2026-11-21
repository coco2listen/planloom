# 07: 任务工具

Status: ready-for-agent
Blocked by: 03, 04

## What to build

Codex 可以通过 MCP 列出任务并读取详情（含近期执行聚合），新建、修改、暂停、恢复、取消、恢复已取消任务，调整目标归属，并提议历史归属更正。完成任务不在 MCP 范围内。

工具：`list_tasks`、`get_task_detail`、`create_task`、`update_task`、`pause_task`、`resume_task`、`cancel_task`、`restore_task`、`update_task_attributions`、`correct_task_attribution_history`。

## 验收条件

- [ ] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据，写入区分 `APPLIED` 与 `PENDING_CHANGE`。
- [ ] 历史归属更正返回待确认变更，写明业务日期与新旧目标。同一任务已有 `PENDING` 更正时按契约拒绝，保留问题码。
- [ ] 工具 schema 只含 MCP 合法字段，`tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 14。验收清单 J24。
- [S4 spec](../spec.md) 测试表「工具发现与定向调用」。
