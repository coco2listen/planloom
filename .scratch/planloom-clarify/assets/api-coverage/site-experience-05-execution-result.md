# 执行编辑的请求结果核实

依据[工单 05](../../../site-experience-motion/issues/05-protect-in-progress-execution.md)、[执行记录与复盘](../../issues/04-execution-and-review.md#answer)、[日计划页面](../../issues/26-day-plan-design.md#answer)、[API 业务约定](../../issues/15-api-draft.md#answer)、[数据库设计](../../../../docs/design/database/schema.md)和 ADR 0011–0014。

| 覆盖 | 原写入 | 结果核实 |
| --- | --- | --- |
| EX02 | 执行状态、快捷反馈添加/替换、修改、作废、恢复 | `readUpdatePlanItemExecutionStatusResult`、`readCreateQuickFeedbackResult`、`readUpdateQuickFeedbackResult`、`readVoidQuickFeedbackResult`、`readRestoreQuickFeedbackResult` |
| EX03 | 计划项与活动的备注、处置意愿、估计进度、执行位置及问题 | `readUpdatePlanItemExecutionResult`、`readUpdateUnplannedActivityResult` |
| EX03 | 计划项/活动补录、时段修改 | `readCreatePlanItemExecutionSegmentResult`、`readCreateUnplannedActivityExecutionSegmentResult`、`readUpdateExecutionSegmentResult` |
| EX04 | 记录活动、修改名称/标签/关联/复习轮次 | `readCreateUnplannedActivityResult`、`readUpdateUnplannedActivityResult` |

每个新操作复用原写入的 DTO、路径对象、规划空间和 `Idempotency-Key`。Web 专属的 `POST …/result` 按原操作、原作用域、原请求指纹和原渠道查询已提交的事务，使用 `Result<ExecutionWriteResultVO>`。没有已提交的记录时返回 `committed: false`。键已用于其他请求时返回 `422 IDEMPOTENCY_KEY_REUSED`；原记录的对象已永久删除时沿用 `410 RESOURCE_DELETED`。读取不会产生业务写入。当前事实继续从日计划、复盘或任务详情投影读取，保持后来合法提交的值。

运行中计时的结束修正沿用工单 01 的 `readStopTimerResult`。任务完成和复习达标沿用各自操作与确认。没有新增 MCP 写入或数据库迁移。
