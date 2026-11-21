# S2 任务执行与近期投入覆盖

依据包括 [S2 任务 09](../../../planloom-s2-goals-tasks-rules/issues/09-task-execution-facts-and-recent-investment.md)、[执行规则 Q4–Q24](../../issues/04-execution-and-review.md#answer)、[执行契约 Q26、Q35](../../issues/48-contract-dayplan-execution.md#answer)、[任务契约 Q20](../../issues/49-contract-goal-task.md#answer)、[渠道与错误约定](../../issues/15-api-draft.md#answer)、[数据库 §4.4、§4.5](../../../../docs/design/database/schema.md)、[事务与审计 ADR 0011](../../../../docs/adr/0011-operation-record-and-field-revision.md)、[OpenAPI](../../../../docs/contracts/openapi.yaml)、[日计划设计](../../issues/26-day-plan-design.md#answer)及[任务详情设计](../../issues/33-task-detail-design.md#answer)。

| 实际画板或动作 | 正式入口 | 覆盖 |
|---|---|---|
| `day-plan` 计时与执行反馈 `0:16205`、`0:16511`、`0:30427` | `startPlanItemTimer`、`stopTimer`、`createPlanItemExecutionSegment`、`updatePlanItemExecutionStatus`、`updatePlanItemExecution` | `TASK` 复用现有生命周期、时间区间与版本检查。计划项的执行状态独立于任务生命周期，`LIFE` 保持既有行为。估计进度、位置和问题走执行层版本，并作为计划项删除阻断事实。 |
| `day-plan` 互斥、附加信息和撤销作废 `0:24296`、`0:27312`、`0:29502` | `createQuickFeedback`、`updateQuickFeedback`、`voidQuickFeedback`、`restoreQuickFeedback` | 当前计划的 `TASK` 可记录反馈；误勾选用作废。替换确认携带原反馈独立版本，事务失败保留原有状态和版本。补充信息按反馈种类校验。永久删除超出本票。 |
| `day-plan` 计划外活动 `0:22041`、`0:24915`、`0:26676` | `createUnplannedActivity`、`updateUnplannedActivity`、`createUnplannedActivityExecutionSegment`、`voidExecutionSegment` | Web 可选择、替换或清空关联任务，读取活动时批量解析任务引用。活动关联影响实时任务投入与开始事实。活动的复习标记、处置意愿写入和关联任务完成单独交付。 |
| `task-detail` 默认双视口、空态和执行历史 `0:70353`、`0:70582`、`0:73705`、`0:75651` | `getTaskDetail`、`listTasks` | 任务自身按业务日读取最近七个有记录的日期，单日记录完整返回。开始状态及首个执行业务日包含后代；全量有效结束时段区分本身累计与含子任务累计。最近自评来自本任务全量记录，按业务日期排序。同日按记录更新时间及标识决定先后。完整历史分页留给 S3，当前游标为 `null`。 |

OpenPencil CLI 已读取原生 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 的 `day-plan`、`task-detail` 及 Components，核对 `Field/Input` `0:140`、`Choice` `0:459`、`Dialog/Parts` `0:511`、`Dialog/Confirm` `0:1491`、`Exec/Status` `0:1923`。画板的计划项任务名按快照中的稳定任务引用解析当前名称。生活计划项直接读快照冻结标题。

## 验收记录

- C2 真实 JAR 与 HTTP 通过。过期版本返回 `409 VERSION_CONFLICT`，已作废返回 `409 RECORD_VOIDED`，两次失败后分别读回有效的版本 1 和已作废的版本 2；成功替换后旧反馈作废，新反馈有效。
- 父子开始状态与列表过滤通过。子任务计时使父子同时开始，作废时段后有效执行状态仍成立。清除该状态后恢复未开始；关联活动、清空关联、恢复关联再作废时段反映在相同读取入口。
- E5 真实 JAR 与 HTTP 通过。9 个日期返回最近 7 个，其中一天完整包含 2 条。任务本身累计 6000 秒，含子任务 6600 秒。最近估计为窗口外的 11 月 10 日 40%。HTTP 200 响应体实测 6831 字节。
- MockMvc、正式 Flyway、真实 SQLite 通过。1 条和 24 条记录的任务详情均为 13 条查询，使用同一个 JDBC 连接，观测值均为 `DEFERRED/false/true`（SQLite 模式、自动提交、Spring 事务只读）。
- Playwright 打包 JAR 的活动关联、反馈切换、画板数据与横向溢出快照通过。双视口整页严格门禁仍未通过。原门槛为 7000 像素，1440×900 实测 56855，1366×768 实测 46124。原 04 基线分别为 74772、67043。画板包含任务完成、历史归属更正及后续历史入口。当前主要差异也包括完成标准和任务关系区的间距与字体。

## 默认详情布局复验

- OpenPencil CLI 复核正式的 1440×900 和 1366×768 画板（`0:70353`、`0:70582`），以及 Button、Badge、IconButton、Disclosure 和 Field/Row 组件。按画板对齐标题、投入摘要、资料字段、关系行和执行历史，显示任务完成及历史归属更正入口。保留 [任务详情设计第 1 条](../../issues/33-task-detail-design.md#answer) 规定的完整面包屑和既有分组编辑按钮。
- 本轮基线为合入 11 的 JDK 25 打包 JAR。浏览器在 DPR 1 下以原画板和 `top: 56` 进行比较，1440×900 差异由 56,849 降至 20,579，1366×768 由 46,118 降至 13,653。最终数据来自合入 15 后重建的 JAR。两种视口距离 7,000 像素门槛分别还有 13,579 和 6,653 像素。仍有编辑控件、复习区和文字渲染差异，画板另包含 S3 的变更历史。
- Web 构建及类型检查通过。Playwright 的任务详情、执行、完成和历史归属更正普通检查全部通过（14 项），双视口横向溢出均为 0。任务完成确认弹窗严格检查通过，两种视口均差 4,343 像素。历史归属更正的严格比较仍未通过，1440×900 下待确认、失效和更正弹窗分别相差 49,436、48,937、55,545 像素，1366×768 下更正弹窗相差 45,146 像素。
