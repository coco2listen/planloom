# 07: 任务工具

Status: resolved
Blocked by: 03, 04

## What to build

Codex 可以通过 MCP 列出任务并读取详情（含近期执行聚合），新建、修改、暂停、恢复、取消、恢复已取消任务，调整目标归属，并提议历史归属更正。完成任务不在 MCP 范围内。

工具：`list_tasks`、`get_task_detail`、`create_task`、`update_task`、`pause_task`、`resume_task`、`cancel_task`、`restore_task`、`update_task_attributions`、`correct_task_attribution_history`。

## 验收条件

- [x] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据，写入区分 `APPLIED` 与 `PENDING_CHANGE`。
- [x] 历史归属更正返回待确认变更，写明业务日期与新旧目标。同一任务已有 `PENDING` 更正时按契约拒绝，保留问题码。
- [x] 工具 schema 只含 MCP 合法字段，`tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 14。验收清单 J24。
- [S4 spec](../spec.md) 测试表「工具发现与定向调用」。

## Comments

### 自主决定与验收

- 沿用手写 Zod 4 和共用 HTTP 适配。任务详情保留服务返回的近期执行聚合，以及原有游标和其他业务字段。普通写入包装为 `APPLIED`，历史归属更正保留服务返回的 HTTP 202 `PENDING_CHANGE` 和审核路径。当前归属替换继续走独立入口。
- 定向验收复用 `full-world` 模板的副本，通过正式 Web API 为共享任务记录一次 720 秒的计划外活动，再由隔离 Codex CLI 0.169.0 通过 stdio 调用全部 10 个工具。切换任务状态时使用前一次写入的版本。正式 API 读回保存的任务属性、当前归属和历史提议。历史更正涵盖 2026-03-17，原目标为考研数学，新目标为英语六级。第二次独立提议返回 HTTP 409 `PENDING_CHANGE_EXISTS` 和原待确认变更 ID。
- [定向 Expect Test](../../../local/evals/tasks.ts) 与[已审阅快照](../../../local/evals/expected/MCP-directed-task-tools.snap)记录真实调用及读回。运行 `npm run build -w @planloom/local` 后，使用 Java 25 和真实服务 JAR 执行 `node local/evals/tasks.ts`。旧 MCP 注册的对照运行没有发出任何任务调用。
- 审阅实际 `tools/list` 的 10 个新增输入 schema，确认未暴露 `previewBasis`、幂等键、任务完成或其他 Web 专属工具。运行 `npm run test -w @planloom/local` 共通过 9 项测试。全局 `tools/list` 快照由 S4 集成分支统一更新。

- 自主决定在最终集成版的隔离空白空间经 API 重建两个目标、共享任务和一段 720 秒投入。完整世界已增加 3 月 17 日的取证时段，避免与本票的独立归属场景重叠。10 个工具和重复更正拒绝均通过原快照。实际证据 `/private/tmp/planloom-s4-final.dxnXuk/evals/MCP-directed-task-tools-0ssQfK/`。
