# S2 工单 01 目标路线创建与聚合读取

核对 [最终目标与任务规则](../../issues/05-goal-task-model.md#answer)、[目标与任务契约决定](../../issues/49-contract-goal-task.md#answer)、[数据库结构](../../../../docs/design/database/schema.md)、[API 草案](../../issues/15-api-draft.md#answer)、[OpenAPI](../../../../docs/contracts/openapi.yaml) 与 [页面布局](../../../../docs/design/frontend/page-layout.md)。用 OpenPencil CLI 读取 `planloom.fig` 的目标列表、详情默认双尺寸、空状态和阶段详情浮层，并看过 Components 的 Badge、Field/Input、Progress/Segment、Filter/Button 与 Popover/Panel。

| Operation | 画板业务字段与入口 | 本票实现 |
|---|---|---|
| `createGoal` | 目标列表没有创建按钮。目标来自 Goal Planning。详情的阶段路线、退出条件和里程碑展示创建结果。 | MCP 专属。阶段和里程碑使用独立类型的 clientRef，允许前向引用。递归 CTE 和写入位于同一事务。嵌套任务交工单 03。 |
| `listGoals` | 名称、状态、优先级、截止与归档组合筛选，结果计数与排序，列表整行进详情。 | 支持查询、稳定排序、里程碑与任务计数、投入与业务日提示。URL 保存筛选与排序。返回和刷新恢复选中项及滚动位置。 |
| `getGoalDetail` | 目标头部与属性卡、阶段详情浮层的前驱后继、退出条件和里程碑、进度卡。 | 在单次业务时刻与只读快照批量读取。列表与详情使用同一当前任务归属口径。待确认变更与状态操作由后续工单交付。 |

空目标画板的示例投入为「0 小时」。API 决定与 OpenAPI 要求用 null 表示未记录，页面遵循该业务口径，显示「未记录耗时」。筛选状态回显由 URL 与控件负责，`GoalListVO` 仍按冻结契约返回 `items` 和 `total`。
