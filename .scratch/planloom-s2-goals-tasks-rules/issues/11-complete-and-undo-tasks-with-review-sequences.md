# 11: 确认与撤销任务完成，开启与作废复习序列

Status: ready-for-agent
Blocked by: 09, 10

## What to build

用户在 Web 预览后确认任务完成。确认父任务完成前会看到未完成的子任务，子任务保留各自的状态。完成计划项时，用户可以只标记计划项已完成，也可以同时确认关联任务完成。组合完成会校验执行版本、任务版本和完成预览依据，必要时停止绑定的运行中计时，再调用同一任务完成逻辑。计划外活动的关联任务完成复用这一任务动作。需要复习的任务完成时，在同一事务中按当时五轮默认间隔的快照开启复习序列；撤销完成时序列作废，任务回到待办。已完成的任务可以归档与取消归档。

本票修改 S1 已有的执行组合动作。跨模块写入经业务所属 Service 完成，真实 Spring Bean 依赖图保持无环。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`previewTaskCompletion` 列出未完成的子任务，`completeTask` 后读回任务已完成、子任务状态不变，以及新开启的复习序列与间隔快照。修改 10 的默认间隔后，新序列使用新值，已有序列维持开启时的快照。`previewTaskCompletionUndo` 与 `undoTaskCompletion` 后读回任务待办、序列 `VOIDED`。`archiveTask` 与 `unarchiveTask` 只对已完成任务生效。
- [ ] 真实 HTTP + 打包 JAR（C3）：计时运行中调用 `completePlanItemWithTask` 成功时，计时停止、执行状态完成、任务完成一致提交。缺少有效 `taskPreviewBasis` 返回 409 `PREVIEW_OUTDATED`；执行或任务版本冲突返回 409 `VERSION_CONFLICT`；当前状态不允许完成返回 409 `TASK_NOT_COMPLETABLE`。失败时执行状态与运行中计时都保留。单独标记执行完成的动作不改变任务状态。计划外活动的完成任务动作得到同样的结果。
- [ ] 真实 HTTP 渠道矩阵：任务完成、撤销、归档与组合完成只接受 Web 凭据，MCP 凭据返回 403 `CHANNEL_FORBIDDEN`。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite（F7、E4）：在开启序列、作废序列与组合完成中分别注入故障，任务状态、序列、执行状态与计时整体回滚。取证 `TaskCompletionParticipant` 在 task 事务内开启和作废序列，且无重复 `BEGIN`。
- [ ] Playwright + 打包 JAR：在日计划完成 `TASK` 项时选择只完成计划项或同时确认任务完成。组合完成弹窗列出尚未完成的子任务，并提示子任务保留各自状态。弹窗按画板比对，并覆盖提交中防重与关闭后焦点归还。

## 验收追踪

- 用户故事 22、23、24、25（序列部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) C3、E3（序列作废）、E4（任务完成开启序列、撤销完成与组合完成的回滚）、F7（参与 task 事务开启与作废序列）。
- [S2 spec](../spec.md) 实现决定 4、8、11 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task`、`execution` · [目标任务契约决定](../../planloom-clarify/issues/49-contract-goal-task.md#answer) · [作息规则契约决定](../../planloom-clarify/issues/50-contract-schedule-rule.md#answer)。
- 12 补充撤销完成后成果证明失效。复习达标、序列暂停恢复与 `REVIEW` 计划项交 S3。
