# S2 工单 08 正式计划的 TASK 计划项

实施依据为 [S2 工单 08](../../../planloom-s2-goals-tasks-rules/issues/08-publish-task-plan-items-and-navigate.md)、[日计划生命周期 Q8–Q10](../../issues/03-daily-plan-lifecycle.md#answer)、[任务模型 Q6、Q15](../../issues/05-goal-task-model.md#answer)、[日计划交互](../../issues/26-day-plan-design.md#answer)、[版本历史交互](../../issues/32-day-versions-design.md#answer)、[任务详情交互](../../issues/33-task-detail-design.md#answer)、[数据库 schema §4.4](../../../../docs/design/database/schema.md#44-日计划计划项身份草稿修订与计划版本)、[修订历史 ADR 0011](../../../../docs/adr/0011-operation-record-and-field-revision.md)和 [OpenAPI](../../../../docs/contracts/openapi.yaml)。以 OpenPencil CLI 的 `tree` 和 `eval` 直接检查了 [正式设计](../../../../docs/design/frontend/planloom.fig) 内的节点、状态和文案。

| 画板与交互 | 实现入口 | 验收证据 |
| --- | --- | --- |
| 草稿冲突已解决 `0:40836`、发布确认 `0:41061`、发布时草稿版本已变化 `0:41288`。 | `getDraft`、`publishDraft` | 在发布事务重新读取任务状态与直接前置的完成事实。真实 HTTP 记录暂停、取消、未完成前置导致的 409 及版本计数。恢复后，前置实际完成则可发布为第 1 版。弹窗遇到最新排程变化时可重新审核。 |
| 日计划 `0:16205`、`0:16511`、不可排程警告 `0:18905`、新增计划项 `0:21718`。 | `getDayPlan`、`createPlanItem`、`updatePlanItem`、`listTasks`、`listActivityTags` | 标题、目标路径、活动标签与冲突来自正式计划聚合。新增已有任务后可继续调整时段。Web 可以带冲突保存。真实 HTTP 分别记录暂停任务与缺少休息的成功保存及冲突详情。Playwright 验证在新增表单选择任务时带入活动标签，保存后在计划项显示缺少休息的提示。 |
| 悬停进入任务详情 `0:25428`、任务详情从日计划进入 `0:71040`。 | `getDayPlan`、`getTaskDetail` | 侧栏任务名称打开详情。面包屑显示来源业务日期。面包屑返回及浏览器后退均恢复原选中项及整页滚动。Playwright 以第二项、非零滚动和未来业务日期取证。 |
| 版本记录 `0:66188`、`0:66441`、展开第 2 版 `0:68208`。 | `listPlanVersions` | 用稳定 `planItemId` 计算差异。版本按操作记录显示来源，快照保留 `kind` 与 `taskId`。真实 HTTP 核验 `ADDED`、`MOVED`、各版本时段、引用及冻结标志。 |
| 正式计划写入结果待核实。 | `readCreatePlanItemResult`、`readUpdatePlanItemResult`、`readDeletePlanItemResult` | Web 只读核实以原渠道、幂等键、操作、目标及输入识别已提交操作。返回该次操作的计划项标识或空数据。正式计划和历史各从自身读取入口更新。Chromium 使用真实打包服务，丢失新增与移除回执时各读回一次。同一时段由另一请求写入时读回为空，按原键及正文重试仍返回 `VERSION_CONFLICT`。外端移除后可核实原新增或原时段调整，界面跟随最新相邻行。错误的原基准版本返回 `IDEMPOTENCY_KEY_REUSED`。 |
| Components 的 Field/Input `0:140`、Choice `0:459`、Alert `0:477`、Dialog/Parts `0:511`、Tooltip `0:1806`、Exec/Status `0:1923`。 | 新增表单、冲突与任务详情跳转 | 草稿与正式计划复用任务选择、活动标签、起止时刻与 Dialog。显示排程冲突，支持鼠标与键盘打开任务详情。 |

## 验收差异

- 打包 JAR 的真实数据在 1440×900 与 1366×768 的横向溢出快照均为 0。使用正式的未来日画板 `0:17970` 与同日期、相同五个 TASK 和相同选中项对比，7,000 像素的严格比较分别得 60,352 与 58,124，均失败。画板中的 REVIEW 项、TASK 执行反馈、已保存备注以及对应的删除禁用状态需由 09 和 S3 接通后按相同完整数据复验。
- 票 11 尚未交付任务完成操作。发布测试只在隔离 SQLite 设置符合外键与状态约束的实际完成事实，然后经真实 HTTP 发布。11 或 19 联验时应改由 Web `previewTaskCompletion` 与 `completeTask` 确认前置任务完成，再用未修改的草稿版本调用 `publishDraft`。
- 执行能力由 09 接入。`DayPlanItemLookupService.CurrentItem` 当前只接受 LIFE，`historicalTitles` 只读 `life_title`。09 可从当前 `PlanVersionItem` 暴露 `kind`、`taskId`，并按历史快照的稳定引用解析活动或任务标题。08 已初始化独立执行状态，TASK 的执行写入动作等 09 接通后由后端开放。
