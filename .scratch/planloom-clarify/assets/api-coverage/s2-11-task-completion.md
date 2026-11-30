# S2 工单 11 的设计与 API 对账

依据为 [任务状态与依赖规则](../../issues/05-goal-task-model.md#answer)、[任务契约](../../issues/49-contract-goal-task.md#answer)、[执行契约](../../issues/48-contract-dayplan-execution.md#answer)、[复习规则](../../issues/06-schedule-rules-review.md#answer)、[数据库 schema](../../../../docs/design/database/schema.md)、[操作与字段修订 ADR](../../../../docs/adr/0011-operation-record-and-field-revision.md)、[日计划交互](../../issues/26-day-plan-design.md#answer)、[任务详情交互](../../issues/33-task-detail-design.md#answer)和[冻结 OpenAPI](../../../../docs/contracts/openapi.yaml)。使用 OpenPencil CLI v0.16.0 读取 [正式画板](../../../../docs/design/frontend/planloom.fig) 的内容、尺寸和 Components。

| 画板或组件 | 对应操作与数据 |
|---|---|
| task-detail `0:73785` 确认任务完成 | `previewTaskCompletion` 返回完成标准、尚未完成的各级子任务、锁定字段及首轮到期日。`completeTask` 保存业务日期，返回任务和已开启序列的标识。 |
| task-detail `0:72187` 已完成及复习序列 | `getTaskDetail` 中 `TaskReviewVO.sequences` 显示序列状态、基准日期、快照间隔、轮次和到期日。 |
| task-detail `0:72411` 撤销完成 | `previewTaskCompletionUndo` 示明作废序列、保留的达标轮数及受影响的后续任务。`undoTaskCompletion` 恢复待办，保留历史并作废序列。成果证明字段由工单 12 联接。 |
| task-detail `0:72869` 已取消及已归档 | `archiveTask`、`unarchiveTask` 维护独立归档标记。`allowedActions` 决定操作入口。 |
| day-plan `0:20158` 任务计划项完成确认 | `updatePlanItemExecutionStatus` 单独修改执行状态。`completePlanItemWithTask` 复用任务完成预览，核对执行版本、任务版本和预览依据，同事务读回两项完成结果。 |
| day-plan `0:20466` 计时中改为已完成 | 请求绑定 `stopRunningSegmentId` 时，成功的完成动作停止该时段；保留原计时或关闭弹层不写入。 |
| day-review `0:56494` 计划外活动确认任务完成 | 活动侧栏的 `COMPLETE_TASK` 使用 `previewTaskCompletion` 和 `completeTask`。活动没有独立执行状态。S2 的入口位于已交付的日计划活动侧栏。 |
| Components `0:459` Choice、`0:511` Dialog/Parts、`0:1491` Dialog/Confirm、`0:1923` Exec/Status | 单选完成范围默认只完成计划项，预览展示实际影响，提交中禁用确认和关闭，取消后还原到触发控件。 |

F-100 补充了 `previewTaskCompletion` 的打包 JAR HTTP 快照。非负整数和整数值 `0.0` 可用于预览，带非零小数部分的版本返回 `400 MALFORMED_REQUEST`，负整数仍返回 `400 VALIDATION_FAILED`。任务编辑、状态操作、完成确认与归属请求共用版本号的精确转换规则。小数输入的专门快照放在完成预览入口。

工单 11 的 Playwright 用例使用正式 `0:20158` 的弹层内容区域。在 1440×900 与 1366×768 核对同一组件，宽度及控件保持一致。参考 PNG 以 `docs/design/frontend/tools/openpencil.sh` 加载 PingFang SC 后导出，并裁取画板坐标 `x=484, y=172, w=472, h=556`。
