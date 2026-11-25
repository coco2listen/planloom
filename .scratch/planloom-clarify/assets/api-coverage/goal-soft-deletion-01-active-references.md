# 目标删除 D01 活跃引用覆盖

依据为[目标软删除规格与验收](../../../goal-soft-deletion/spec.md)、[工单 D01](../../../goal-soft-deletion/issues/01-preview-blocking-references.md)、[ADR 0002](../../../../docs/adr/0002-task-goal-attribution.md)、[数据库结构 §4.3、4.4 和 4.8](../../../../docs/design/database/schema.md)、[草稿生命周期 Q4～Q7](../../issues/03-daily-plan-lifecycle.md#answer)、[Web 专属预览 Q22](../../issues/15-api-draft.md#answer)和[现有 Goals 删除交互](../../../goal-redesign/issues/09-permanent-deletion.md)。任务详情中的关系维护沿用 Goal Planning，草稿页已支持删除计划项或拒绝草稿。

| Web 交互 | Operation | 契约覆盖 |
| --- | --- | --- |
| 定位外部强制依赖 | `previewGoalDeletion` | `DeletionBlockerVO` 增加 `EXTERNAL_TASK_DEPENDENCIES`，逐条返回专属任务与需要它的外部任务。以根任务当前全部归属判定专属范围，包含继承归属的子任务。保留在其他目标的共享任务及其子任务不属于阻断目标。现有 `task_dependency` 都是强制依赖。 |
| 定位待执行草稿 | `previewGoalDeletion` | `ACTIVE_DRAFT_REFERENCES` 返回专属任务、草稿标识、业务日期，以及对应计划项标识（已排入时）。读取未过期的 `ACTIVE` 草稿最新计划项与当前展示的 AI 未安排任务。过期草稿、已发布或已拒绝草稿及旧修订中的已移除项均不形成阻断。 |
| 处理后刷新预览、确认，或另一窗口新增引用 | `previewGoalDeletion`、`deleteGoal` | 绑定现有 `baseVersion`、`previewBasis` 与幂等键。写事务复算引用；旧依据返回 `409 PREVIEW_OUTDATED`，当前被阻断的依据返回 `409 DELETION_BLOCKED` 和同一结构的 `Problem.deletionBlockers`。两入口仍为 Web 专属。 |
| 核对可执行预览与当前历史保护 | `previewGoalDeletion`、`deleteGoal` | D01 保留任务，继续解除目标归属并沿用历史阻断。专属任务退出当前工作与历史保护调整随 D02 删除事务发布。无需添加操作或数据表。 |

设计评审先于手写实现，D01 对 API 的变更是现有阻断详情的加法扩展。
