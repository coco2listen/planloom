# 开始执行的依赖锁契约覆盖（L04）

依据[依赖锁定规格](../../../dependency-locks/spec.md)、[执行规则 Q5、Q6、Q8、Q9、Q21](../../issues/04-execution-and-review.md#answer)、[执行契约 Q23、Q27、Q34、Q35](../../issues/48-contract-dayplan-execution.md#answer)、[渠道及错误约定](../../issues/15-api-draft.md#answer)、[数据库设计](../../../../docs/design/database/schema.md)、[日计划页面要求](../../issues/26-day-plan-design.md#answer)、[当前执行交互](../../../../web/src/features/execution)及 ADR 0012、0014。

| 操作 | 契约 |
| --- | --- |
| `startPlanItemTimer` | 普通任务计划项开始、恢复或切换计时前，在同一写入事务内按实际完成状态复核所有直接前置。拒绝用 HTTP 409 `EXECUTION_DEPENDENCY_UNMET`，`Problem.executionDependencies` 列出当前未完成的直接前置。校验在停止原计时、插入时段或更新状态之前。复习与生活计划项沿用原规则。 |
| `updatePlanItemExecutionStatus` | 显式改为 `IN_PROGRESS` 时按同一事实复核。重复提交当前的进行中状态不算开始。其他状态变更沿用原规则。 |
| `startUnplannedActivityTimer`、`updateUnplannedActivity` | 普通任务关联的计划外活动开始、切换计时，或把仍在运行的计时重新归入一个普通任务时复核前置。拒绝不会中断现有计时。复习活动沿用独立规则。 |
| `createUnplannedActivity`、时段补录与恢复 | 新建活动可以先保存再计时。新建时可提交的完整时段和其他时段补录、恢复都只记录已结束的执行事实，沿用历史更正规则。 |
| `getDayPlan`、`getDayReview` | Web 当前聚合为受限的计时操作投影 `START_TIMER` 阻塞原因，及可展示的 `executionDependencies`。计划项其他状态仍可更正。原计划和历史版本、既有时段不随依赖状态变化改写。 |

历史记录仍关联已删除任务时，`START_TIMER` 与 `MARK_IN_PROGRESS` 提示 `TASK_DELETED`；相应写入返回 422 `REFERENCE_INVALID`。其他状态更正、已结束时段及冻结版本仍按既有权限处理。

错误和读模型复用 `PredecessorVO`。依赖锁仅影响上述执行入口，MCP 工具权限维持既有规定。
