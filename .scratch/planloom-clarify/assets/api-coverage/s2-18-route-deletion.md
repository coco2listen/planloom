# S2 任务 18 · 阶段与里程碑永久删除

业务依据为 [S2 工单](../../../planloom-s2-goals-tasks-rules/issues/18-delete-phases-and-milestones.md)、[目标与任务模型 Q14](../../issues/05-goal-task-model.md#answer)、[目标与任务契约 Q3、Q25、Q27](../../issues/49-contract-goal-task.md#answer)、[永久删除矩阵 §4.8](../../../../docs/design/database/schema.md#48-永久删除)及 [ADR 0011](../../../../docs/adr/0011-operation-record-and-field-revision.md)。API 形状见 [OpenAPI](../../../../docs/contracts/openapi.yaml)。页面依据为 [目标详情页面要求](../../issues/16-core-page-visuals.md)、[设计缺口 G10](../../issues/54-design-gap-fill.md#answer)、[页面布局](../../../../docs/design/frontend/page-layout.md)及通过 OpenPencil CLI 读取的 [planloom.fig](../../../../docs/design/frontend/planloom.fig)。

| 画板与 Components 节点 | 对应入口 | 可观察结果 |
| --- | --- | --- |
| 阶段详情浮层 `0:5979`、阶段永久删除被拒绝 `0:7896`（弹窗 `0:8031`） | `getGoalDetail`、`previewPhaseDeletion`、`deletePhase` | 阶段浮层提供删除入口。阻断弹窗列明类型、数量及可用的对象、日期。删除仍在写事务中重算阻断。 |
| 里程碑更多菜单 `0:8597`、里程碑永久删除预览 `0:8032`（弹窗 `0:8167`） | `getGoalDetail`、`previewMilestoneDeletion`、`deleteMilestone` | 更多操作提供永久删除，确认显示将删除对象及成果条件、限量片段与匹配说明。成功更新目标详情并提示被删对象。 |
| 里程碑永久删除提示 `0:8741`、`Dialog/Confirm` `0:1491`、`Dialog/Parts` `0:511`、`Alert` `0:477` | 两种预览与确认 | 取消为确认弹窗的初始焦点。过期重新预览后需要再次确认，取消和阻断弹窗关闭后回到入口。 |

普通阶段先后关系按矩阵清理并返回 `removedPrecedences`。仍归入待删阶段的里程碑持有受限外键，预览使用 `DEPENDENCY_REFERENCES` 并列出里程碑。成果证明和退出条件引用的阻断覆盖撤回及退役历史。终态提议只在其主目标是待删里程碑时清理。以仍存在的目标为主目标的提议保持原有影响事实，结构化引用读取时根据删除记录解析成匿名占位。已保存的提议输入和决策等自由文本进入残留检查。部分表用 JSON 函数处理版本化文本字段，单条查询访问最多两个业务表。预览原文与片段只在请求内处理。

本票在隔离打包 JAR 和真实 Flyway SQLite 中核对，未引入历史迁移。创建目标的路线修订及路线、阶段切换提议的新结构化引用按标识保存。早期 S2 开发库的旧格式包含展示名时，读取重新解析，历史保留既有不可变记录。覆盖结果与剩余 S3 联验范围见 [工单 18](../../../planloom-s2-goals-tasks-rules/issues/18-delete-phases-and-milestones.md#comments)。
