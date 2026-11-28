# 目标列表依赖锁契约覆盖（L02）

对照[依赖锁定规格](../../../dependency-locks/spec.md)、[目标与任务模型](../../issues/05-goal-task-model.md)、[数据库设计](../../issues/14-database-design.md)、[API 草案](../../issues/15-api-draft.md)、[目标列表入口](../../../../web/src/features/goal/pages/GoalListPage.tsx)和 ADR 0012、0014。

`GET /api/goals` 与 `list_goals` 新增可选 `includeDependencyBlockers` 投影。读取当前根任务和继承归属的子任务，每个目标内按任务 ID 去重。按相同的直接前置事实判断待办任务，只有至少一项待办且全部依赖锁定时返回逐任务阻断。零待办、混合状态或仅其他不可排程条件返回空数组。字段在未请求时省略，既有筛选、排序和详情操作继续适用。

Web 标题旁的锁用聚合字段显示，缺失该字段视作读取失败。目标详情的单任务锁继续使用 L01 的任务列表投影。当前写入使用任务状态失效和列表自动重取，刷新失败时保留既有重试反馈。

S19 的目标列表使用现有目标的 `created_at`，通过 `createdAt` 返回创建时刻。Web 和 `list_goals` 均可传 `sort=CREATED_AT`，服务端按创建时间降序，等时仍按目标 ID 稳定排序。Web 的排序方向保持独立，现有 `UPDATED_AT` 继续可用于 API 调用。此变更沿用已有数据库字段和筛选契约。
