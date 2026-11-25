# 任务依赖锁读取契约覆盖（L01）

依据 [依赖锁定规格](../../../dependency-locks/spec.md)、[任务模型规则](../../issues/05-goal-task-model.md)、[任务列表设计](../../issues/34-task-list-design.md)、[数据库设计](../../issues/14-database-design.md)、[API 草案](../../issues/15-api-draft.md) 和 ADR 0012、0014。保留任务原生命周期、祖先和归属条件。与本次规格冲突的旧任务列表排程展示规则已被规格明确取代。

| 操作 | 契约与实现边界 |
| --- | --- |
| `GET /api/tasks` / `list_tasks` | TODO 行出现 `DEPENDENCY_UNMET`，普通 `schedulable` 筛选在分页与投影前应用同一条件。通过已有可选 `includeUnmetPredecessors` 请求投影全部未完成的直接前置，保留原标识和名称并加 `status`，使取消和暂停可区分。 |
| `GET /api/tasks/{taskId}` / `get_task_detail` | 复用 `predecessors` 中的 `satisfied` 与 `status`。待办任务的 `schedulability.reasons` 使用同一原因。任务已结束或暂停时保留原生命周期排程判定。 |
| 目标详情关联任务 | 沿用任务列表的批量投影，按标题就地提供可聚焦的阻塞提示。阶段先后或里程碑归属不产生强制前置。 |

目标汇总、排程写入、执行写入分别由 L02–L04 记录。复习排程继续使用复习轮次的独立判定。
