# S2 02 普通编辑目标、阶段与里程碑

本票依据 [S2 需求](../../../planloom-s2-goals-tasks-rules/spec.md)、[目标任务业务规则](../../issues/05-goal-task-model.md#answer) Q10、Q12、[目标任务契约决定](../../issues/49-contract-goal-task.md#answer) Q2、Q6、Q17、Q18、Q23、[数据库结构](../../../../docs/design/database/schema.md) 第 4.6 节、[ADR 0011](../../../../docs/adr/0011-operation-record-and-field-revision.md)、[页面布局](../../../../docs/design/frontend/page-layout.md) 和 [OpenAPI](../../../../docs/contracts/openapi.yaml)。

使用 OpenPencil CLI 检查了 [目标详情源文件](../../../../docs/design/frontend/planloom.fig) 中的以下画板和组件：

| 画板或组件 | 交互与契约覆盖 |
| --- | --- |
| `goal-detail` `0:6523` 目标属性展开与影响提示 | `updateGoal` 开放给 Web 与 MCP。保存截止日期、优先级或完成标准后从 `GoalUpdateResultVO.impact` 展示可能受影响的开放里程碑和待办任务数量。 |
| `goal-detail` `0:6115`、`0:6251` 阶段详情编辑及未保存变体；`Components` `0:2039` | Web 使用 `updatePhaseInfo` 修改名称和说明。MCP 使用 `createPhase`、`updatePhase` 追加阶段或编辑普通字段。阶段关系与状态仍由路线操作修改。 |
| `goal-detail` `0:8454` 局部状态；`Components` `0:621`、`0:511`、`0:1491` | Web 使用 `updateMilestoneInfo` 修改名称和说明，MCP 使用 `createMilestone`、`updateMilestone` 写入普通字段。冲突展示双方的值，用户可保留任一值，未保存的其他字段继续保留。浮层恢复焦点，并显示提交中状态。 |

- 字段版本依据 ADR 0011。普通更新只比较提交的逻辑字段，按最后一次字段修订回传渠道与发生时间。阶段追加累加 `goal.version` 并写入 `route` 修订。阶段及里程碑的普通修改各自累加所属版本。条件替换在父对象版本域保留条件标识，在条件自己的版本域记录正文与停用。
- 阶段状态与前驱不属于 `UpdatePhaseDTO`。附加字段返回 400 `VALIDATION_FAILED`。修改已开始阶段的退出条件，或修改归入已开始阶段的里程碑成果条件，返回带 `routeChangeFields` 的 422 `ROUTE_CHANGE_REQUIRED`。延期或清空预计日期与其他字段合交返回 422 `POSTPONE_NOT_COMBINABLE`。独立延期的 202 提议与确认由 S2 05 交付。
- `FieldValue` 未声明成果条件清单的专用载荷。冲突中的清单使用 `TEXT` 显示结构化输入文本，以保留双方的正文与引用信息。数据库父对象修订只保存条件标识。
- 正式目标详情聚合回读最近两条常规目标、阶段、里程碑操作及其受支持的字段修订。成果条件和完整历史的跨片聚合由 S3 交付。Playwright 使用实际打包服务覆盖写入、渠道、应用内冲突恢复与影响提示。MockMvc 使用生产 Mapper 和正式 SQLite 强制新增阶段与编辑阶段发生写锁交错。
