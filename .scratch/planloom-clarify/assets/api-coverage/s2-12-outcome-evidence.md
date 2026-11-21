# S2 工单 12 成果证明与里程碑达成

依据 [目标任务规则 05 Q4、Q5、Q13、Q17、Q19](../../issues/05-goal-task-model.md#answer)、[契约决定 49 Q12、Q13、Q16、Q18、Q21](../../issues/49-contract-goal-task.md#answer)、[数据库设计 §4.6、§6](../../../../docs/design/database/schema.md)、[目标详情交互](../../../../docs/design/frontend/prompts/goal-detail.md) 及 [冻结契约](../../../../docs/contracts/openapi.yaml)。使用 OpenPencil 0.16.0 检查正式 `planloom.fig` 的 `goal-detail` 和 `Components`。

| 操作 | 画板与组件 | 行为 |
| --- | --- | --- |
| `recordOutcomeEvidence` | 主画板 `0:4572` / `0:4706`；局部表单 `0:8638`（弹窗 `0:8640`）；Components 的条件行 `0:621`、字段 `0:140` | 显示文本说明、可选链接与本地路径，任务选择器使用已完成任务。后端重新校验任务当前状态。重新记录在同一事务撤回旧证明并写入新证明。 |
| `withdrawOutcomeEvidence` | `0:7760` 的确认弹窗 `0:7895`；Components 的通用确认 `0:1491` | 显示当前证明、撤回影响及留痕。条件重新缺少证明，已达成状态保留。 |
| `achieveMilestone`、`undoMilestoneAchievement` | 主画板里程碑缺少证明的禁用态，局部已达成 `0:8614`；Components 的状态徽标 `0:20`、条件行 `0:621` | 逐条核对有效性，显式确认达成或纠正。纠正后当前证明保留。任务撤销完成后的失效原因与历史达成分别展示。 |
| `switchPhase`、`confirmPendingChange` | 目标详情的阶段路线，阶段详情浮层 `0:5979`，待确认变更局部状态 `0:8455` | 在确认事务内核对本次拟完成阶段的退出条件。由里程碑引用表达的条件依赖已达成状态，其他条件使用当前有效证明。缺少时返回 409 `EVIDENCE_INCOMPLETE`，保留 `PENDING`；读取按当前事实提供 `EVIDENCE_MISSING`，提议时的影响事实供回看。 |
| `previewTaskCompletionUndo`、`undoTaskCompletion` | 目标详情失效状态 `0:8614` 和任务详情撤销完成入口 | 预览显示会受影响的成果条件，依据绑定当前证明 ID。撤销后按任务当前状态派生 `TASK_NOT_COMPLETED`，复习序列作废，阶段与里程碑历史验收保留。 |

`OutcomeConditionVO.evidence` 返回当前未撤回证明。重新记录、撤回和对应证明引用保存在正式 SQLite 与 `outcome_condition.evidence` 修订；验收时实际采用的条件和证明 ID 保存在同一次验收操作的修订。历史证明可经该事实追溯，S3 的完整历史交付另行联验。

Playwright 对两个规定视口、DPR 1 使用 7,000 像素上限。记录使用 `0:8640` 导出，失效项使用 `0:8617` 的失效条件行并合成到主画板的白色卡片底，撤回使用两个视口的正式变体的完整弹窗区域。记录表单、失效行、撤回弹窗分别差 4,569/4,578、2,766/2,766、4,508/4,524 像素（1440/1366），横向溢出均为 0。
