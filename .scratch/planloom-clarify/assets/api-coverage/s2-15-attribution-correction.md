# S2 历史归属更正覆盖

依据包括 [任务 15](../../../planloom-s2-goals-tasks-rules/issues/15-correct-attribution-history.md)、[任务模型 Q16](../../issues/05-goal-task-model.md#answer)、[任务审核 Q9](../../issues/49-contract-goal-task.md#answer)、[渠道与错误约定](../../issues/15-api-draft.md#answer)、[预览修订](../../issues/55-contract-change-from-gap-fill.md#answer)、[ADR 0002](../../../../docs/adr/0002-task-goal-attribution.md)、[数据库 §4.3](../../../../docs/design/database/schema.md)、[任务详情定稿](../../issues/33-task-detail-design.md#answer)及 [OpenAPI](../../../../docs/contracts/openapi.yaml)。

| 实际画板或动作 | 正式入口 | 覆盖 |
|---|---|---|
| `task-detail` 更正历史归属 `0:74411` | `previewTaskAttributionCorrection`、`correctTaskAttributionHistory` | 任务详情填写首尾业务日期、原目标和当前归属目标或「不归属任何目标」。预览按月展示目标投入增减、去重、全局总投入与补录影响，确认时重新校验。 |
| `task-detail` 待确认变更 历史归属更正 `0:74912` | MCP `correct_task_attribution_history`、`getTaskDetail`、`getPendingChange` | 同一任务按既有提议约束提交，审核卡显示提议时的范围与统计影响，名称读回时按标识解析。 |
| `task-detail` 待确认变更 确认后已失效 `0:75170` | `confirmPendingChange`、`revalidatePendingChange`、`rejectPendingChange` | 复用 Web 审核控件。预览依据已变化时，Web 直接确认返回 409，已提交提议以 200 返回 `INVALIDATED`。 |
| 执行时段物化 | `TaskExecutionAttributionService.materialize` | 使用业务日期和确认时间、雪花标识顺序应用更正。已存在归属保持集合唯一，旧时段和以后补录共享集合算法。 |

已通过 OpenPencil CLI 核对原生 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 的相关画板与 Components 的 Dialog、Alert、Badge、Field/Input、Change/Value。Web 使用现有目标列表供用户选择原目标，使用任务详情的当前归属供用户选择新目标。选择范围后自动读取预览。

`ExecutionSegmentVO` 没有逐时段目标标识字段。Playwright 使用正式 HTTP 对打包 JAR 写入，再以同一隔离数据库上的最小只读 SQL 核对物化结果。端到端覆盖双渠道、同一确认时刻的顺序、重复目标、清除单目标、补录与冻结计划保留。见 [HTTP 快照](../../../../web/tests/expected/task-attribution-correction.json)。按归属统计及历史读取在 S3 联验。


## 验收证据

- 真实打包 JAR 上的 HTTP 测试额外在删除物化行时注入故障。HTTP 返回 `500 INTERNAL_ERROR`，旧归属保留，更正与 Web 操作记录计数保持，提议仍为 `PENDING`。移除故障后重试同一提议成功。见 [HTTP 快照](../../../../web/tests/expected/task-attribution-correction.json)。
- Playwright 选定原目标和新目标后显示 4 个时段、4 天、共 2 小时 50 分，原目标减少相应投入，新目标已计入的统计保持。确认后读回成功提示。提议失效时卡片保留原审核范围。两种视口的页面横向溢出均为 0。见 [浏览器快照](../../../../web/tests/expected/task-attribution-correction-browser.json)。
- 合入任务 11 后，严格整页比较以仓库正式图为参考，维持 7,000 像素门槛。1440 视口下，待确认卡片、失效卡片、更正弹窗分别相差 55,197、54,261、69,530 像素。1366 视口的更正弹窗相差 58,378 像素。任务 14 JAR 在相同环境下的普通任务详情基线分别相差 56,855、46,124 像素。整页比较包含已有任务详情页面及其周围组件，以上是实测差异，正式画板验收仍未通过。见 [严格门槛](../../../../web/tests/expected/task-attribution-correction-formal.json)。
