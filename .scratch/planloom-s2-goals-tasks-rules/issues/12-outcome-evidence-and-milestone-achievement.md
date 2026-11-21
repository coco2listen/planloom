# 12: 记录成果证明并确认里程碑达成

Status: resolved
Blocked by: 05, 11

## What to build

用户在 Web 逐条记录、重新记录或撤回成果证明，清楚地看到还有哪些成果条件未满足。每个成果条件最多一条未撤回的证明，重新记录时在同一事务中撤回旧证明。用户可以确认里程碑达成，误确认时可撤销，并保留当时的决定和当前的证明状态。撤销已完成任务后，引用该任务的成果证明失效，关联阶段或里程碑的历史状态保留。阶段切换在 05 的直接前驱规则之外，增加退出条件与有效成果证明的校验。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`recordOutcomeEvidence` 引用已完成任务记录证明，再次记录后读回旧证明已撤回、新证明唯一有效；`withdrawOutcomeEvidence` 后条件回到未满足。引用未完成的任务返回 422 `EVIDENCE_TASK_NOT_COMPLETED`。
- [x] 真实 HTTP + 打包 JAR：证明不全时 `achieveMilestone` 返回 409 `EVIDENCE_INCOMPLETE`，补齐后达成成功；`undoMilestoneAchievement` 读回里程碑状态与保留的证明。缺少有效证明时，05 提交的阶段切换在确认时返回 409 并保留 `PENDING`，`blockedActions` 显示 `EVIDENCE_MISSING`；补齐后可确认。
- [x] 真实 HTTP + 打包 JAR（E3）：对引用证明的任务调用 `undoTaskCompletion`，读回证明失效原因 `TASK_NOT_COMPLETED`、里程碑状态保留、复习序列已作废。
- [x] 真实 HTTP 渠道矩阵：成果证明与里程碑达成相关的 operation 只接受 Web 凭据。
- [x] MockMvc + 正式 Flyway + 真实 SQLite：重新记录证明时，在撤回旧证明与写入新证明之间注入故障，两者一并回滚。
- [x] Playwright + 打包 JAR：在目标详情记录与撤回证明，查看目标进度与成果证明提示；证明失效后显示需要重新检查的项。按画板比对。

## 验收追踪

- 用户故事 7、8、25（证明部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) E3（证明失效与里程碑状态保留）。
- [S2 spec](../spec.md) 实现决定 3、4 · [OpenAPI](../../../docs/contracts/openapi.yaml) `goal` · [目标与任务规则](../../planloom-clarify/issues/05-goal-task-model.md#answer)。
- 13 依据有效证明确认目标完成，18 检查证明引用的删除阻断。

## Comments

- 冻结契约的 `OutcomeConditionVO` 只显示当前未撤回证明。验收清单中旧证明的撤回状态由 SQLite 读回核验，图中成果条件与保留的当前证明用正式 HTTP 读回。被撤回的证明与验收当时采用的证明 ID 都留存。
- 阶段退出条件如果引用里程碑，使用里程碑当前达成状态，其他条件使用当前有效证明。缺失或失效证明是可恢复的 409，补齐后可确认同一条待确认变更。原始提议保留提议时的事实，读取时按当前事实提供按钮阻断提示。
- 打包 HTTP 验证 422 `EVIDENCE_TASK_NOT_COMPLETED`、四个 Web 专属操作、替换与撤回的计数、达成与纠正，以及 E3 的复习序列作废、阶段和里程碑历史状态保留。MockMvc 使用正式 Flyway 与 SQLite 触发器，在先撤回和后插入之间注入故障，同一个连接中执行且一并回滚。原幂等键重试成功。
- 打包 Playwright 验证真实记录、撤回、失效提示和进度。表单 Esc 关闭后焦点归还并保留草稿。两视口的严格像素验收和画板区域见 [工单 12 设计与 API 对账](../../planloom-clarify/assets/api-coverage/s2-12-outcome-evidence.md)。
