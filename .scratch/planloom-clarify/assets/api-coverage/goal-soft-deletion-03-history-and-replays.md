# D03 目标删除的历史读取与重放接口覆盖

依据 [ADR 0002 修订](../../../../docs/adr/0002-task-goal-attribution.md)、[目标软删除规格](../../../goal-soft-deletion/spec.md)、[数据库结构](../../../../docs/design/database/schema.md)及 [D02 当前工作接口覆盖](goal-soft-deletion-02-current-work.md)。

| 需求 | 接口与覆盖 |
| --- | --- |
| 有历史目标从 Web 删除 | `previewGoalDeletion`、`deleteGoal` 保留执行、冻结计划、历史投入及已确认的历史归属更正。目标完成确认、成果证明、阶段切换、里程碑达成和待确认变更沿用原有保护。预览继续定位外部强制依赖和待执行草稿。 |
| 历史日计划与执行记录 | `getDayPlan`、Web `listPlanVersions` 和 `listDraftRevisions` 保留任务原名称、正式计划版本、时段和耗时。当前规划接口继续排除已删除对象。 |
| 按原目标查看历史投入 | `getStats` 继续从时段的发生时归属及已确认更正读取目标投入。目标引用使用现有 `deleted` 字段和保留的名称。Web 统计范围包含当期分类投入中出现的已删除目标。全局总时长按时段计算。 |
| 重放升级前请求 | `createGoal`、`createTask` 沿用幂等键与原始请求匹配，原对象已删除时返回 `410 RESOURCE_DELETED`。共享任务沿用原任务标识和当前有效归属。`deleteGoal` 同键核实返回 `200`。 |

本次沿用 Web 删除与 MCP 读取的渠道边界、现有响应结构和幂等表。无需新增接口或迁移。

- 审查核对正式复习项与计划外复习。已删来源仍可按历史名称回读和补录既有时段。正式复习移时段、开始或恢复计时、转为进行中，以及计划外复习开始计时或新建关联，在变更前复核原任务仍属于当前工作，并沿用 `422 REFERENCE_INVALID` 和操作原因 `TASK_DELETED`。仍存在的复习来源继续使用独立于普通任务前置的资格。
