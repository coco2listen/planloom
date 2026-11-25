# 目标详情关联任务的未满足依赖

2026-11-25 已评审 `GET /api/tasks` 的可选扩展 `includeUnmetPredecessors`。目标详情使用现有按目标取数的列表，同时读取每条结果的 `unmetPredecessors`。省略参数或传 `false` 时省略该字段，扩展读取始终提供数组。现有任务页、MCP `list_tasks` 工具输入及列表的归属、筛选、排序、总数与权限沿用原契约。[OpenAPI](../../../../docs/contracts/openapi.yaml) [ADR 0014](../../../../docs/adr/0014-openapi-as-design-document.md)

关联任务继续平铺，只有任务行的直接前置任务未满足时在归属下面写明名称。使用现有关联任务的加载、重试和带入口的空状态。[票 03](../../../goal-planning-and-goal-detail/issues/03-flat-goal-task-list.md) [票 06](../../../goal-planning-and-goal-detail/issues/06-show-task-blockers.md) [目标设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/goals.figcraft)

当前归属来自任务列表原有读取规则。依赖来自 `task_dependency` 直接边，可引用跨目标任务。仅当作为前置任务的 `task.status` 为 `COMPLETED` 时依赖满足。取消前置保留直接边，阶段和里程碑的归属与阶段先后都不生成任务依赖。列表读取和依赖批读使用同一个读事务。依赖批读沿用日计划的 `planPredecessors` 查询及任务模块的满足判断，前置引用按任务 ID 排序。[业务规则 Q18](../../issues/05-goal-task-model.md#answer) [数据库 `task_dependency`](../../../../docs/design/database/schema.md#task_dependency) [ADR 0002](../../../../docs/adr/0002-task-goal-attribution.md)

隔离服务与真实 Chromium 已对账普通读取、扩展读取与目标详情，覆盖完成后刷新、多前置、取消、跨目标、无隐式依赖以及扩展结果缺失后的重试。沿用响应 `Result<TaskListVO>`。日计划草稿与发布的实际前置校验回归均通过。[期望快照](../../../../web/tests/expected/goal-tasks-blockers.json)
