# D02 目标及专属任务软删除接口覆盖

依据 [ADR 0002 修订](../../../../docs/adr/0002-task-goal-attribution.md)、[目标软删除规格](../../../goal-soft-deletion/spec.md)、[数据库结构](../../../../docs/design/database/schema.md)、[原删除交互](../../../goal-redesign/issues/09-permanent-deletion.md)与 D01 活跃引用契约。

| 需求 | 接口与覆盖 |
| --- | --- |
| 预览将移出当前工作的目标、路线与专属任务树 | `previewGoalDeletion` 的 `phases`、`milestones`、`conditionCount` 和 `exclusiveTasksToDelete`。以根任务当前全部目标归属为准，包含专属根任务及后代。替换旧字段 `tasksBecomingIndependent`。 |
| 共享任务继续工作 | `tasksKeepingOtherGoals` 与必填的 `sharedTaskAttributions` 覆盖共享根任务及后代、剩余目标名称与标识。 |
| 正确确认与核实 | `deleteGoal` 复用 Web 专属请求、`baseVersion`、`previewBasis`、`Idempotency-Key` 与 200/`Result<Void>`。写事务重查归属和 D01 阻断。旧依据返回 `PREVIEW_OUTDATED`，受阻返回 `DELETION_BLOCKED`。 |
| 规则失去最后一个目标 | 保留 `rulesToDisable` 与 `GOAL_SCOPE_EMPTIED`。 |
| 当前读取和操作 | Web、MCP 的当前目标、任务、筛选与排程入口排除已删数据。详情返回现有的 `NOT_FOUND`，写入和幂等重放沿用资源已删规则。 |
| 历史保护 | 保留目标、任务及路线原数据和有效归属历史。D02 沿用已有业务历史阻断，历史查看入口及放宽范围由 D03 验收。 |

- 审查补充 `GoalDeletionPreviewVO.rulesWithReducedScope`，显示解除当前目标、保留其他目标以及原日期和状态的规则。现有预览依据包含受影响规则及其前后范围，继续在提交时重算。
