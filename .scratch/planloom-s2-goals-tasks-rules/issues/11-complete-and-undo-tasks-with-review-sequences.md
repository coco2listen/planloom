# 11: 确认与撤销任务完成，开启与作废复习序列

Status: resolved
Blocked by: 09, 10

## What to build

用户在 Web 预览后确认任务完成。确认父任务完成前会看到未完成的子任务，子任务保留各自的状态。完成计划项时，用户可以只标记计划项已完成，也可以同时确认关联任务完成。组合完成会校验执行版本、任务版本和完成预览依据，必要时停止绑定的运行中计时，再调用同一任务完成逻辑。计划外活动的关联任务完成复用这一任务动作。需要复习的任务完成时，在同一事务中按当时五轮默认间隔的快照开启复习序列；撤销完成时序列作废，任务回到待办。已完成的任务可以归档与取消归档。

本票修改 S1 已有的执行组合动作。跨模块写入经业务所属 Service 完成，真实 Spring Bean 依赖图保持无环。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`previewTaskCompletion` 列出未完成的子任务，`completeTask` 后读回任务已完成、子任务状态不变，以及新开启的复习序列与间隔快照。修改 10 的默认间隔后，新序列使用新值，已有序列维持开启时的快照。`previewTaskCompletionUndo` 与 `undoTaskCompletion` 后读回任务待办、序列 `VOIDED`。`archiveTask` 与 `unarchiveTask` 对已完成或已取消任务生效。
- [x] 真实 HTTP + 打包 JAR（C3）：计时运行中调用 `completePlanItemWithTask` 成功时，计时停止、执行状态完成、任务完成一致提交。缺少 `taskPreviewBasis` 返回 400 `VALIDATION_FAILED`，依据过期返回 409 `PREVIEW_OUTDATED`；执行版本冲突返回 409 `VERSION_CONFLICT`，任务版本冲突返回 409 `TASK_CHANGED`；当前状态不允许完成返回 409 `TASK_NOT_COMPLETABLE`。失败时执行状态与运行中计时都保留。单独标记执行完成的动作不改变任务状态。计划外活动的完成任务动作得到同样的结果。
- [x] 真实 HTTP 渠道矩阵：任务完成、撤销、归档与组合完成只接受 Web 凭据，MCP 凭据返回 403 `CHANNEL_FORBIDDEN`。
- [x] MockMvc + 正式 Flyway + 真实 SQLite（F7、E4）：在开启序列、作废序列与组合完成中分别注入故障，任务状态、序列、执行状态与计时整体回滚。取证 `TaskCompletionParticipant` 在 task 事务内开启和作废序列，且无重复 `BEGIN`。
- [x] Playwright + 打包 JAR：在日计划完成 `TASK` 项时选择只完成计划项或同时确认任务完成。组合完成弹窗列出尚未完成的子任务，并提示子任务保留各自状态。弹窗按画板比对，并覆盖提交中防重与关闭后焦点归还。

## 验收追踪

- 用户故事 22、23、24、25（序列部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) C3、E3（序列作废）、E4（任务完成开启序列、撤销完成与组合完成的回滚）、F7（参与 task 事务开启与作废序列）。
- [S2 spec](../spec.md) 实现决定 4、8、11 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task`、`execution` · [目标任务契约决定](../../planloom-clarify/issues/49-contract-goal-task.md#answer) · [作息规则契约决定](../../planloom-clarify/issues/50-contract-schedule-rule.md#answer)。
- 12 补充撤销完成后成果证明失效。复习达标、序列暂停恢复与 `REVIEW` 计划项交 S3。

## Comments

### 2026-11-20 实施口径

- 任务模型 05 Q3.2 允许待办或已暂停任务确认完成。05 Q3.5、`archiveTask` 契约和画板 `0:72869` 允许已完成或已取消任务归档。归档任务可取消归档。
- 执行版本不匹配返回 409 `VERSION_CONFLICT`，任务版本不匹配返回 409 `TASK_CHANGED`。缺少必填 `taskPreviewBasis` 或格式无效返回 400 `VALIDATION_FAILED`，依据格式有效但业务事实已变化返回 409 `PREVIEW_OUTDATED`。任务当前状态不允许完成返回 409 `TASK_NOT_COMPLETABLE`。
- 任务完成预览绑定确认业务日期与将实际保存的五轮间隔。相关后代进入或离开未完成范围、修改名称或变更状态会使依据过期。后代仅修改预计耗时仍可确认。
- 重放返回任务最新表示，并保持已提交完成事件的版本、日期、时刻和序列标识。重新确认完成会建立独立序列。撤销任务完成会作废本次完成所对应的序列。
- 工单 12 从 `TaskCompletionServiceImpl.prepareUndo` 接入成果证明引用，实际有效性使用同一事务提交后的任务状态派生。S3 负责复习序列暂停、恢复、达标、复习排程与复盘页面。S2 计划外活动使用已交付的日计划活动侧栏。
- 画板、组件和接口覆盖见 [S2 工单 11 设计与 API 对账](../../planloom-clarify/assets/api-coverage/s2-11-task-completion.md)。

### 验证

- 打包 JAR 的正式 HTTP 快照覆盖预览影响、暂停任务完成、子任务原态、默认值变更前后的五轮快照、执行单独完成、组合动作和活动任务完成。草稿可排程与正式发布两项用例的前置任务已改用正式完成 HTTP 操作。MCP 请求均返回 403 `CHANNEL_FORBIDDEN`。
- MockMvc 基于正式 Flyway SQLite，分别在开启、组合完成开启、作废序列写入时注入错误。同一个 `IMMEDIATE` JDBC 连接完成任务、序列、执行及计时写入。观测未见重复 `BEGIN`。注入失败后，状态、版本、计时与序列一致回滚，去掉故障后可用原幂等键重试。
- 打包 JAR 的 Playwright 场景验证两种完成范围、子任务提示、提交中禁止重发、Esc 归还焦点，以及活动入口、撤销和归档。正式 `day-plan 0:20158` 弹层内容在 1440×900 与 1366×768、DPR 1 各差 4,343 / 262,432 像素，均低于既有日计划 7,000 上限。各视口横向溢出均为 0。右移 4px 的差异各为 19,445。另一份 314px 高的草稿发布确认区域沿用自己的 3,200 上限，本票 556px 高的日计划任务弹层高于该对照值。
