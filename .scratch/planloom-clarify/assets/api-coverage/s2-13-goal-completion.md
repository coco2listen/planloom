# S2 任务 13：确认目标完成

依据为 [S2 工单](../../../planloom-s2-goals-tasks-rules/issues/13-goal-completion-and-preview-basis.md)、[目标与任务模型 Q4、Q19](../../issues/05-goal-task-model.md#answer)、[目标与任务契约 Q12 与预览依据修正](../../issues/49-contract-goal-task.md#answer)、[数据库设计目标状态约束与 §4.6](../../../../docs/design/database/schema.md)、[冻结 OpenAPI](../../../../docs/contracts/openapi.yaml)、[目标详情页面需求](../../issues/16-core-page-visuals.md)与[页面布局](../../../../docs/design/frontend/page-layout.md)。使用 OpenPencil CLI 核对了 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 中的画板、确认弹窗及 Components。

| 画板和组件 | 契约入口 | 可观察结果 |
| --- | --- | --- |
| `goal-detail` 0:4572、0:4706、0:5221，进行中与已暂停 | `getGoalDetail` | Web 的进行中和已暂停目标有完成入口。 |
| `goal-detail` 0:4974、0:6387，确认目标完成与待办任务展开，`Components` `Dialog/Confirm` 0:1491、`Dialog/Parts` 0:511、`Disclosure` 0:446 | `previewGoalCompletion`、`completeGoal` | 预览包含未达成里程碑、进行中阶段与全部待办任务。弹窗显示完成标准与事项数量，初始显示前三个待办任务。过期后可重新预览。 |
| `goal-detail` 0:5355，已完成与撤销入口，`Components` `Badge` 0:20、`Alert` 0:477 | `completeGoal`、`undoGoalCompletion`、`getGoalDetail` | 显示完成日期和完成标准锁定提示，撤销后恢复进行中，审计保留两次变更。 |
| `goal-detail` 0:4572、0:4706，进度区 | `getGoalDetail`、`listGoals` | 继续沿用现有进度查询。当前归属下按目标与任务标识去重，排除取消，保留已归档的已完成任务。 |

Web 完成预览在只读事务中计算。确认事务重新绑定目标标识与版本，以及进行中阶段、未达成里程碑、待办任务标识、相关归属路径和排程影响。预计耗时等间接字段不参与计算。按 Q19，目标完成由用户依据自身完成标准判断，未达成里程碑可保留缺少有效证明的条件，并继续接受成果证明或达成确认。该规则与以有效证明为前提的里程碑达成有不同的执行条件。目标完成或撤销只更新目标和审计。保存完成状态后，待确认变更继续遵守各自的审核规则。

归档状态的数据库 CHECK 适用于已完成和已取消目标。撤销已归档目标完成前，用户须先取消归档。打包 JAR 核对了 409 `INVALID_STATUS_TRANSITION`、取消归档后的撤销和审计保留。

打包 HTTP 测试记录了 D1–D4、只读预览、状态和归属读回、进度和渠道。浏览器在 1440×900、1366×768 验证了完成弹窗、展开、确认、撤销、失效后的重试与零横向溢出。整页正式比较使用顶部 56px 以下区域，容差保持 7,000 像素。实际差异与边界见 [工单 13](../../../planloom-s2-goals-tasks-rules/issues/13-goal-completion-and-preview-basis.md#comments)。
