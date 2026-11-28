# dayplan、execution、dayreview 契约覆盖对照

> 部分已被取代（2026-11-21）：固定占用相关行已由 [ADR 0016](../../../../docs/adr/0016-schedule-base-template.md) 取代，见 [加减法讨论](../../../planloom-trim/issues/01-trim-grilling.md)。

[契约草案：dayplan、execution 与 dayreview](../../issues/48-contract-dayplan-execution.md) 的产出。

## 对账依据

- 契约：[docs/contracts/openapi.yaml](../../../../docs/contracts/openapi.yaml)。
- 画板：用 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig` 中四页的全部画板，含状态变体与局部状态板，共 88 张：
  - day-plan 34 张
  - day-draft 23 张
  - day-review 23 张
  - day-versions 8 张
- 页面 ticket 的完整 Answer：ticket 26、27、28、29、31、32、42，以及 `execution-segment-conflict.md`。
- 业务规则：ticket 02–06。
- 数据库：`schema.md`。

## 覆盖状态

> 冻结说明（[契约对账与冻结](../../issues/20-contract-freeze.md) 第二轮 Q11）：本节与五张模块表的覆盖状态只表示 **API 契约覆盖**。「已覆盖；设计缺口 Gn」表示契约已提供，画板的修正、补画与用户验收由 [设计缺口补画](../../issues/54-design-gap-fill.md) 跟踪，不表示画板已验收。冻结总表见 [freeze-acceptance.md](freeze-acceptance.md)。

| 状态 | 含义 |
|---|---|
| 已覆盖 | 有对应 operation 与 DTO/VO。 |
| 已覆盖（设计缺入口） | 业务规则要求、契约已提供，但画板没有入口，见「设计缺口」。冻结时改写为「已覆盖；设计缺口 Gn」。 |
| 他模块 | 由其他模块契约 ticket 提供，本表只列依赖。冻结时改写为「已覆盖，见 <表>」。 |
| 不需要接口 | 纯导航或纯前端状态，附理由。 |

页面读取统一在一个只读事务内完成，使用同一个 `now`。写入成功后，页面重新读取所在页面的聚合模型（ticket 48 Q13）。

## 作息卡与跨日期执行

| 场景 | 契约覆盖 | 实现入口 |
|---|---|---|
| 作息卡备注与计时 | `getDayPlan.scheduleActivities`、`ensureScheduleActivity`、`updateUnplannedActivity`、`startUnplannedActivityTimer` | 日计划桌面侧栏及窄屏抽屉 |
| 任意日期的正式计划项执行 | `startPlanItemTimer`、`updatePlanItemExecutionStatus`、`completePlanItemWithTask` | 原计划项的计时和状态操作 |
| 跨日期事实归属 | `ExecutionSegmentVO.businessDate` 和 `ownerBusinessDate`；日复盘汇总按实际日期 | 原卡保留执行详情，统计及复盘汇总使用真实开始日期 |

## day-plan（34 张）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| day-plan | 日期工具栏（日期、星期、「今天」）、版本与状态计数「正式计划 · 第 3 版 · 共 7 项 · 已完成 2 …」 | 业务日、正式计划摘要、执行状态计数 | `getDayPlan` | `BusinessDayVO`、`FormalPlanSummaryVO`、`ExecutionStatusCountsVO` | 已覆盖 |
| day-plan | 双轨时间轴：作息色带、固定占用、计划项、实际轨；「悬停同步」「固定占用悬停」 | 有效作息时段（标签、活动名、是否固定占用）、计划时段、执行时段 | `getDayPlan` | `ScheduleTrackSegmentVO`、`DayPlanItemVO.timeRange`、`ExecutionSegmentVO` | 已覆盖 |
| day-plan | 计划项行：时段、时长、标题、目标路径、类型、执行状态、实际耗时或「未记录耗时」、「已到计划时间」「已超出计划时长」、「计时中 00:50:12」 | 计划层、执行层、提示 | `getDayPlan` | `DayPlanItemVO`（`hints`、`execution.actualSeconds` 为 `null` 表示未记录）、`ExecutionSegmentVO.state` | 已覆盖 |
| day-plan | 排程冲突提示「占用固定活动（工作 16:00–17:00）」；「不可排程警告」 | 该项的排程冲突 | `getDayPlan` | `SchedulingConflictVO`（`occupation`、`notSchedulable`） | 已覆盖 |
| day-plan | AI 安排理由 | 计划项的 AI 理由；发布后 Web 新增的项没有 | `getDayPlan` | `DayPlanItemVO.aiReason` | 已覆盖 |
| day-plan | 「补充A 今天没有正式计划」 | 没有正式计划；仍可记录计划外活动 | `getDayPlan` | `formalPlan` 缺省；`day.allowedActions` 含 `CREATE_UNPLANNED_ACTIVITY` | 已覆盖 |
| day-plan | 「补充B 未来日期有待审核草稿」：AI 更新时间、之后有 Web 修改、冲突数、「审阅草稿」 | 草稿摘要 | `getDayPlan` | `DraftSummaryVO` | 已覆盖 |
| day-plan | 「未来日期 正式计划」：支持计时、状态和备注，禁用人工补录；已有执行事实时不能删除 | 禁用原因 | `getDayPlan` | `blockedActions`（`FUTURE_DATE_NOTE_ONLY`；`DELETE` + `HAS_EXECUTION_FACTS` + `facts: [NOTE]`） | 已覆盖 |
| day-plan | 「过去业务日 计划层冻结」：「业务日已结束，计划已冻结」，执行仍可补录与修正 | 冻结标记与计划层操作禁用 | `getDayPlan` | `day.planLayerFrozen`；`blockedActions` 含 `PLAN_LAYER_FROZEN` | 已覆盖 |
| day-plan | 「作息未配置」提示、「前往作息配置」 | 作息配置状态 | `getDayPlan` | `day.scheduleConfigured`；跳转不需要接口 | 已覆盖 |
| day-plan | 「未结束计时提醒」：其他业务日仍在运行的计时；「查看 11月15日」「现在停止」「修正结束时刻」 | 运行中计时；停止或修正 | `getDayPlan`、`stopTimer` | `runningTimer`（`ExecutionSegmentVO`）、`StopTimerDTO` | 已覆盖 |
| day-plan | 开始计时 | 开始计时；未开始改为进行中 | `startPlanItemTimer` | `StartPlanItemTimerDTO` → `ExecutionSegmentVO` | 已覆盖 |
| day-plan | 「停止并开始」弹窗 | 原子切换，绑定看到的运行中时段 | `startPlanItemTimer`（`stopRunningSegmentId`） | `Problem.segmentConflicts`（无绑定时 `SEGMENT_OVERLAP`）、`RUNNING_TIMER_CHANGED` | 已覆盖 |
| day-plan | 「计时中改为已完成」：「保留计时」「停止并标为已完成」 | 改状态并同事务停止计时 | `updatePlanItemExecutionStatus` | `UpdateExecutionStatusDTO`（`stopRunningSegmentId`）；未绑定时 `TIMER_RUNNING` | 已覆盖 |
| day-plan | 「标为已完成 任务完成确认」：「只完成本次计划项」与「同时确认任务完成」，显示任务完成标准 | 两种业务操作 | `updatePlanItemExecutionStatus`、`completePlanItemWithTask`；完成标准与预览来自 `previewTaskCompletion`（ticket 49） | `CompletePlanItemWithTaskDTO` → `PlanItemTaskCompletionVO` | 已覆盖；设计缺口 G1，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| day-plan | 「删除计划项确认」「删除后生成正式计划第 4 版」；「已有执行事实，不能删除」 | 计划层删除，有执行事实时禁止 | `deletePlanItem` | `FormalPlanSummaryVO`；`PLAN_ITEM_HAS_EXECUTION_FACTS` + `Problem.executionFacts` | 已覆盖 |
| day-plan | 「修改计划时段」 | 计划层时段修改，生成新版本 | `updatePlanItem` | `UpdatePlanItemDTO`（`timeRange`）→ `DayPlanItemVO` | 已覆盖 |
| day-plan | 「新增计划项」：已有任务或只用活动标签、起止时刻、「有排程冲突时仍可保存」 | 新增正式计划项；选择任务与标签 | `createPlanItem`；`listTasks`（ticket 49）、`listActivityTags`（ticket 50） | `CreatePlanItemDTO` → `DayPlanItemVO` | 已覆盖；任务与标签列表为他模块 |
| day-plan | 「补录时段 重叠被拒绝」 | 补录；重叠细节含冲突对象与时段 | `createPlanItemExecutionSegment` | `CreatePlanItemSegmentDTO`；`SEGMENT_OVERLAP` + `SegmentConflict`（`segmentId`、`ownerId`） | 已覆盖 |
| day-plan | 执行反馈：估计进度、执行位置、问题、处置意愿、备注；普通清除 | 执行层 PATCH | `updatePlanItemExecution` | `UpdatePlanItemExecutionDTO` → `DayPlanItemVO` | 已覆盖 |
| day-plan | 快捷反馈勾选与取消勾选 | 新增；取消勾选即作废 | `createQuickFeedback`、`voidQuickFeedback` | `CreateQuickFeedbackDTO`、`QuickFeedbackVO` | 已覆盖 |
| day-plan | 「快捷反馈互斥提示」：「保留『时间不够』」「改为『时间太长』」 | 原子替换，绑定被替换项与版本 | `createQuickFeedback`（`replaces`） | `QuickFeedbackReplacementDTO`；`QUICK_FEEDBACK_EXCLUSIVE` + `conflictingQuickFeedback` | 已覆盖 |
| day-plan、day-review | 快捷反馈附加信息：「时间太长」的合理分钟数、「暂时不想做」的可选重新考虑日期（创建与修改） | 写入附加信息 | `createQuickFeedback`、`updateQuickFeedback` | `CreateQuickFeedbackDTO`、`UpdateQuickFeedbackDTO` | 已覆盖；设计缺口 G34，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| day-plan | 「同字段冲突 处置意愿」：「保留当前值：延期 · 11月16日 14:12 · AI 经 MCP」「使用你的修改」 | 字段级冲突，每个字段带最后一次变更 | `updatePlanItemExecution` | `VersionConflict` / `VersionConflictField`（`FieldValue.disposition`、`lastChange`） | 已覆盖 |
| day-plan | 「复习计划项 范围与按轮确认」「本轮已确认达标」「撤销达标」 | 锁定范围、完成标准、轮次、同轮计划项、达标状态；确认与撤销 | 读取：`getDayPlan`；动作：`confirmReviewPass`、`undoReviewPass`（ticket 50） | `ReviewRoundVO`；`allowedActions` 含 `CONFIRM_REVIEW_PASS`、`UNDO_REVIEW_PASS` | 已覆盖；达标动作见 [schedule-rule-repetition.md](schedule-rule-repetition.md)「复习达标与复习序列」 |
| day-plan | 「生活计划项」：「可选记录」，详情只有状态、时段、备注；「共 8 项（含生活计划项 1）」 | 类型与可编辑字段 | `getDayPlan` | `kind: LIFE`、`title`（作息活动名）、`statusCounts.lifeItemCount`；其他字段返回 `FIELD_NOT_APPLICABLE` | 已覆盖（`title` 读取固化的 `life_title`，见「待对账事项」1） |
| day-plan | 「记录计划外活动」「记录计划外活动 标记为复习」（复习序列与轮次） | 新建计划外活动；可选的复习序列 | `createUnplannedActivity`；序列选项来自 `listDueReviewRounds`（ticket 50） | `CreateUnplannedActivityDTO` → `UnplannedActivityVO` | 已覆盖；序列选项为他模块 |
| day-plan | 「计划外活动详情 未关联任务」：「关联任务后才能记录处置意愿」、编辑名称/标签/关联任务、「作废计划外活动」 | 活动 PATCH、作废、禁用原因 | `updateUnplannedActivity`、`voidUnplannedActivity` | `UnplannedActivityVO.blockedActions`（`NOT_LINKED_TO_TASK`） | 已覆盖 |
| day-plan | 「保存失败」「结果待核实」：保留输入、重试沿用原请求标识 | 幂等重放 | 全部写入 | `Idempotency-Key`；MCP 侧 `RESULT_UNVERIFIED` | 已覆盖 |
| day-plan | 「服务不可用」「服务异常」「加载中」 | 连接失败、5xx、加载 | — | `Problem`（500） | 不需要接口：前端网络与加载状态 |
| day-plan | 「任务名称悬停 进入任务详情」「编辑当日作息例外」「版本历史」「开始复盘」 | 导航 | — | — | 不需要接口：导航；开始复盘不产生持久化状态（04 Q26） |
| day-plan | 1440、1366 及全高布局 | 布局 | — | — | 不需要接口 |

## day-draft（23 张）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| day-draft | 页头「草稿 · 待审核」「AI 更新于 11月16日 22:35 · 之后有 Web 修改」「共 6 项」「已保存」 | 草稿状态、最近 AI 修订、之后是否有 Web 修改 | `getDraft` | `DraftVO`、`AiRevisionSummaryVO` | 已覆盖 |
| day-draft | 「显示差异」开关、「与 AI 更新前相比：新增 1 · 删除 1 · 移动 2 · 字段变化 1」 | 差异摘要；从未被 AI 更新时没有 | `getDraft` | `diffSummary`（缺省即不显示开关） | 已覆盖 |
| day-draft | Diff/Marker「移动 · AI」「新增 · Web」「字段变化 · AI」、原时段删除线、「原关联任务」、删除项原位显示 | 按字段的差异、来源与原值 | `getDraft` | `DraftItemChangeVO`（`sources`、`baseline*`）、`removedItems` | 已覆盖 |
| day-draft | 「用户裁决项标记」：「AI 更新改动了/保留了此前的 Web 修改（时段）」 | 修订推导事实 | `getDraft` | `DraftAdjudicationVO` | 已覆盖 |
| day-draft | 排程冲突卡片「缺少必要休息」「不可排程」「容量超出（作息未配置）」与「定位到计划项」 | 冲突类型、涉及的计划项、锚点时刻、细节 | `getDraft` | `SchedulingConflictVO`（`planItemIds`、`anchorAt`、`missingBreak`、`notSchedulable`、`capacity`） | 已覆盖 |
| day-draft | AI 取舍理由：「来自 AI 更新 · 11月16日 22:35」、「容量（AI 更新时 / AI 生成时）」任务类可分配、已安排、剩余、「作息未配置」、未安排的任务及原因 | 来源修订、容量快照、未安排任务 | `getDraft` | `AiRationaleVO`、`CapacitySnapshotVO`（状态三态，剩余可为负）、`UnscheduledTaskVO` | 已覆盖 |
| day-draft | 「新增计划项表单」「用户新增计划项」 | 新增草稿计划项；有冲突时仍可保存 | `createDraftItem` | `CreateDraftItemDTO` → `DraftVO` | 已覆盖 |
| day-draft | 「编辑计划项表单」（关联任务、时段，「AI 理由只读」） | 修改草稿计划项 | `updateDraftItem` | `UpdateDraftItemDTO` → `DraftVO` | 已覆盖 |
| day-draft | 删除草稿计划项 | 删除，绑定草稿 ID 与版本 | `deleteDraftItem` | `VersionConflict.operation: DELETE` | 已覆盖 |
| day-draft | 「同字段冲突 时段」：「保留当前值：10:00–11:30 · 11月16日 22:52 · AI 经 MCP」「使用你的修改：09:40–11:10」 | 时段作为一个字段冲突 | `updateDraftItem` | `VersionConflictField`（`field: timeRange`、`FieldValue.timeRange`、`lastChange`） | 已覆盖 |
| day-draft | 「发布确认」「冲突已解决 可以发布」 | 发布，绑定草稿 ID 与版本 | `publishDraft` | `PublishDraftDTO` → `FormalPlanSummaryVO`；`SCHEDULING_CONFLICTS_UNRESOLVED`、`SCHEDULE_NOT_CONFIGURED` | 已覆盖 |
| day-draft | 「发布时草稿版本已变化」：「AI 更新于 11月16日 22:52」「重新审核」 | 草稿整体变化细节 | `publishDraft` | `DRAFT_CHANGED` + `DraftChanged`（`latestAiRevisionAt`、`lastChange`、当前草稿身份） | 已覆盖 |
| day-draft | 「拒绝确认」（理由选填）；「拒绝后可以重新生成，AI 生成时可以读取拒绝理由」 | 拒绝；AI 读取被拒草稿 | `rejectDraft`；`listDraftRevisions`（Web 与 MCP 共用；Web 没有画板入口，不需要） | `RejectDraftDTO` → `DraftRecordVO`；`DraftHistoryVO` | 已覆盖 |
| day-draft | 「过期草稿只读」：「过期时未解决 1 项」 | 过期标记与禁用 | `getDraft` | `expired`；`blockedActions`（`EXPIRED`）；写入返回 `DRAFT_EXPIRED` | 已覆盖 |
| day-draft | 「从未被 AI 更新」（「AI 生成于 … · 容量（AI 生成时）」） | 修订类型 | `getDraft` | `AiRevisionSummaryVO.kind: GENERATED`，差异字段缺省 | 已覆盖 |
| day-draft | 「作息未配置」：「草稿可以保存，但不能发布」「前往作息配置」 | 作息状态与发布禁用 | `getDraft` | `scheduleConfigured`；`blockedActions`（`SCHEDULE_NOT_CONFIGURED`） | 已覆盖 |
| day-draft | 「差异关闭」 | 只隐藏差异标记，不改数据 | — | — | 不需要接口：前端显示状态 |
| day-draft | AI 整份替换（Plan Tomorrow，MCP） | 创建或替换，只限下一个业务日期 | `replaceDraft` | `ReplaceDraftDTO` → `DraftVO`；`SCHEDULING_CONFLICTS`、`DATE_NOT_OPEN`、`DRAFT_CHANGED` | 已覆盖 |
| day-draft | 「保存失败」「结果待核实」「服务不可用」「服务异常」「加载中」、两种布局 | 同 day-plan | 全部写入 | `Idempotency-Key` | 已覆盖或不需要接口（同 day-plan） |

## day-review（23 张）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| day-review | 页头「复盘 · 未确认 / 已确认 / 确认后有更新」「首次确认于 … · 最近更新 …」 | 确认状态 | `getDayReview` | `DayReviewConfirmationStateVO` | 已覆盖 |
| day-review | 「2 项待核对」：计时仍在运行、计划项仍为进行中；「修正结束时刻」「现在停止」「定位到计划项」 | 待核对项；停止或修正 | `getDayReview`、`stopTimer` | `PendingCheckVO`（`segment`）、`StopTimerDTO` | 已覆盖 |
| day-review | 复盘概况：计划预计时长、计划内、计划外、总实际投入；有记录的项数；未结束时段不计入 | 四个统计口径 | `getDayReview` | `DayReviewSummaryVO` | 已覆盖 |
| day-review | 计划与实际对比「比计划少 5 分钟」「与计划一致」「未结束，不计入」 | 每项实际减计划 | `getDayReview` | `DayReviewItemVO.actualMinusPlannedSeconds` | 已覆盖 |
| day-review | 「过去业务日」：「业务日已于 … 结束」「最后有效正式版本第 2 版」 | 最后有效版本 | `getDayReview` | `formalPlan`、`day.planLayerFrozen` | 已覆盖 |
| day-review | 「没有正式计划」：只针对计划外活动复盘 | 无正式计划 | `getDayReview` | `formalPlan` 缺省、`summary.plannedMinutes: null` | 已覆盖 |
| day-review | 「确认复盘弹窗」：当前记录、待核对数、「确认后不可撤销」 | 确认 | `confirmDayReview` | `DayReviewConfirmationVO`；`DAY_REVIEW_ALREADY_CONFIRMED` + `dayReviewConfirmedAt` | 已覆盖 |
| day-review | 「修正结束时刻」：「未保存：结束时刻须晚于开始时刻」 | 修正并停止 | `stopTimer` | `StopTimerDTO`（`endedAt`）；`INVALID_TIME_RANGE` | 已覆盖 |
| day-review | 「记录计划外活动 与运行中计时重叠被拒绝」 | 重叠细节（运行中） | `createUnplannedActivity` | `SEGMENT_OVERLAP` + `SegmentConflict.state: RUNNING` | 已覆盖 |
| day-review | 「计划外活动详情 复习待确认」「确认任务完成」 | 活动详情；任务完成 | `getDayReview`；`completeTask`、`previewTaskCompletion`（ticket 49） | `UnplannedActivityVO.allowedActions` 含 `COMPLETE_TASK` | 已覆盖（`completeTask`、`previewTaskCompletion` 属 task 模块）；设计缺口 G1，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| day-review | 「计划外活动 复习已达标」「撤销达标」「承载有效复习达标，须先撤销达标才能作废」 | 达标状态；作废禁用 | `getDayReview`；`undoReviewPass`（ticket 50） | `ReviewRoundVO.passedAt`；`blockedActions`（`VOID` + `CARRIES_REVIEW_PASS`） | 已覆盖；动作为他模块 |
| day-review | 「复习补确认被拒绝」早于到期日、颠倒轮次顺序、已达标 | 复习达标的错误码 | `confirmReviewPass`（ticket 50） | `Problem`（复习达标错误码） | 已覆盖，见 [schedule-rule-repetition.md](schedule-rule-repetition.md)「复习达标与复习序列」 |
| day-review | 「同字段冲突 处置意愿」 | 同 day-plan | `updatePlanItemExecution`、`updateUnplannedActivity` | `VersionConflict` | 已覆盖 |
| day-review | 计划项与计划外活动的执行反馈编辑 | 同 day-plan | `updatePlanItemExecution`、`updateUnplannedActivity` | 同 day-plan | 已覆盖 |
| day-review | 「实际轨悬停 计划外」 | 执行时段 | `getDayReview` | `ExecutionSegmentVO` | 已覆盖 |
| day-review | 「保存失败」「结果待核实」「服务不可用」「服务异常」「加载中」、各布局；「返回日计划」 | 同 day-plan | — | — | 已覆盖或不需要接口（同 day-plan） |

## day-versions（8 张）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| day-versions | 版本列表：「第 3 版 · 当前版本 · 11:05 · Web」、移动前后时段、「定位到计划项」 | 版本、来源、与上一版本的改动 | `listPlanVersions`（Web 专属） | `PlanVersionVO`、`PlanVersionChangeVO`、`LastChange` | 已覆盖 |
| day-versions | 「第 1 版 22:40 · Web 发布 · 由草稿发布 · 共 6 项 · 草稿由 AI 经 MCP 生成，发布前有 Web 修改」 | 来源与草稿来历 | `listPlanVersions` | `origin`、`draftOrigin` | 已覆盖 |
| day-versions | 「展开第 1 版完整内容」「收起完整内容」 | 某版本的完整内容 | `listPlanVersions` | `PlanVersionVO.items` | 已覆盖 |
| day-versions | 「过去业务日 含删除」：「最终版本」「不在最终版本中」「不在当前版本中」 | 最终或当前标记，删除项是否在当前计划中 | `listPlanVersions` | `isFinal`、`isCurrent`、`inCurrentPlan` | 已覆盖 |
| day-versions | 「只有第 1 版」「版本很多 Body 滚动」 | 游标分页 | `listPlanVersions` | `HistoryBefore`、`HistoryLimit`、`nextCursor` | 已覆盖 |
| day-versions | 「加载中」「服务不可用」（「无法读取版本历史」与重试） | 读取失败 | `listPlanVersions` | `Problem` | 已覆盖 |

## 业务规则要求、但画板没有入口的操作

这些操作由第一轮 Q18、第二轮 Q23 与 Q26 确认保留（Web 专属），契约照规则提供。画板没有入口，交 [契约对账与冻结](../../issues/20-contract-freeze.md) 统一核对，不据此删除或收窄功能。

| 编号 | 缺口 | 契约 operation | 业务依据 |
|---|---|---|---|
| 1 | 标为已完成并确认任务完成的弹窗（day-plan「变体 / 标为已完成 任务完成确认」、day-review「变体 / 计划外活动详情 复习待确认」的「确认任务完成」）只显示完成标准，缺未完成子任务与「将自动开启复习序列」 | `completePlanItemWithTask`；活动上用 `completeTask`；预览用 `previewTaskCompletion` | 05 Q15.7、06 Q8 |
| 2 | 修改已结束的执行时段，以及作废、撤销作废、永久删除执行时段 | `updateExecutionSegment`、`voidExecutionSegment`、`restoreExecutionSegment`、`deleteExecutionSegment` | 04 Q6、Q7；`execution-segment-conflict.md` 入口表 |
| 3 | 执行备注的作废、撤销作废、永久删除（计划项与计划外活动） | `voidPlanItemNote`、`restorePlanItemNote`、`deletePlanItemNote`、`voidUnplannedActivityNote`、`restoreUnplannedActivityNote`、`deleteUnplannedActivityNote` | 04 Q7 |
| 4 | 快捷反馈的撤销作废与永久删除（取消勾选即作废，但没有恢复入口） | `restoreQuickFeedback`、`deleteQuickFeedback` | 04 Q7；第二轮 Q26 |
| 5 | 恢复已作废的计划外活动；预览并永久删除计划外活动 | `restoreUnplannedActivity`、`previewUnplannedActivityDeletion`、`deleteUnplannedActivity` | 04 Q7；schema.md 4.8 |
| 6 | 计划外活动的开始与停止计时；为已有计划外活动补录更多时段 | `startUnplannedActivityTimer`、`stopTimer`、`createUnplannedActivityExecutionSegment` | 04 Q9.1、Q5 |
| 7 | 「已完成」「未完成」的计划项再次计时前的「恢复执行」确认 | `startPlanItemTimer`（`resumeExecution: true`） | 04 Q21.3、Q21.5；第二轮 Q23 |

## 待对账事项（交 ticket 20）

1. **生活计划项的名称**：已由 [契约对账与冻结](../../issues/20-contract-freeze.md) 第一轮 Q2 决定固化。`draft_revision_item`、`plan_version_item` 新增 `life_title`，`LIFE` 时非空且非空白，其他类型为 NULL。生成时优先复制作息活动名，没有时复制标签名；之后的修订与版本原样继承，只有更换活动标签或重新生成计划项时才重新确定。契约 `title` 读取固化名称，不依赖当前作息。
2. **永久删除与快照残留警告**（已由 ticket 52 决定：返回 `Result<Void>`，之后读取快照状态）：ticket 15 Comments（07 Q3.6）要求永久删除的响应能报告快照残留警告，但第一轮 Q13 规定永久删除返回 `Result<Void>`。计划外活动的预览已含自由文本残留；HTML 快照残留如何报告，交 [契约草案：setup、settings、snapshot 与 integration](../../issues/52-contract-setup-settings.md) 与 ticket 20 一并决定。
3. **`listDraftRevisions` 的响应大小**：按草稿分页且不截断修订（第二轮 Q21），自动保存会产生大量 Web 修订。实现切片须实测响应大小与 MCP 上下文消耗，不静默截断。

## ticket 15 Comments 的去向

| Comment 来源 | 本模块的落实 | 去向 |
|---|---|---|
| 02：`VERSION_CONFLICT`（当前值、拟写入值、版本）、`NOT_INITIALIZED`；Web 与 MCP 复用同一校验 | `VersionConflict` 逐字段带 `FieldValue` 与 `lastChange`；所有 operation 的 409 含 `NOT_INITIALIZED`；按渠道拆分的 operation 共用 Service | 已落实；`PENDING_CHANGE_EXISTS` 归 ticket 49 |
| 03：`PLAN_ALREADY_PUBLISHED`、发布带草稿版本并幂等、共用排程冲突报告结构 | `publishDraft`、`replaceDraft`；`SchedulingConflictVO` 供 Web 读取与保存、MCP 拒绝、发布拒绝共用 | 已落实；日界与时区影响预览归 ticket 52 |
| 04：开始与停止计时、补录；重叠、跨业务日、未来日期、删除有执行事实的计划项须明确报错；MCP 执行侧只写处置意愿 | `startPlanItemTimer`、`startUnplannedActivityTimer`、`stopTimer`、两个补录；`SEGMENT_OVERLAP`、`START_OUTSIDE_BUSINESS_DATE`、`DATE_NOT_OPEN`、`PLAN_ITEM_HAS_EXECUTION_FACTS`；MCP 只有两个处置意愿写入 | 已落实 |
| 05：永久删除返回阻断项清单；Plan Tomorrow 写入不可排程任务时拒绝；依赖已取消作为依赖不满足内的标记 | 活动删除预览的 `blockedReasons`；`replaceDraft` 返回 `TASK_NOT_SCHEDULABLE`；`DependencyConflictDetailVO.predecessorCancelled` | 已落实；其余归 ticket 49 |
| 06：区分作息未配置与零预算；MCP 草稿写入返回作息未配置原因；缺少必要休息与不可排程；复习按可排程校验；作废或删除承载记录时校验达标引用 | `CapacitySnapshotVO.status`、`CapacityConflictDetailVO.scheduleNotConfigured`；`MissingBreakConflictDetailVO`、`NotSchedulableConflictDetailVO`；`ACTIVITY_HAS_REVIEW_PASS` | 已落实；达标的写入与错误码归 ticket 50 |
| 07：Web 专属操作拒绝 MCP 令牌；CSRF；「结果待核实」依赖幂等标识；永久删除报告快照残留 | 渠道与 401/403；`Idempotency-Key` 重放规则（第二轮 Q31） | 已落实；快照残留见「待对账事项」2 |
| 13：tag 即模块 | operation 分属 `dayplan`、`execution`、`dayreview` | 已落实；AI 集成归 ticket 52 |
| 14：ID 为十进制字符串；`baseVersion` 与 `Idempotency-Key`；幂等资源已删除；普通清除与永久删除分开；计划外活动作废与恢复返回冲突时段；实际耗时为空即未记录 | 全部 ID 为 `pattern` 字符串；版本域见 Answer；`restoreUnplannedActivity` 返回全部冲突时段；`actualSeconds` 可空 | 已落实。永久删除操作本身的重放改为返回原来的 200（第二轮 Q31，用户决定，细化该 Comment） |
| 14 补记：删除预览含自由文本残留与固定说明 | `UnplannedActivityDeletionPreviewVO.residualTextMatches`，说明写在 schema 描述中 | 已落实；通用预览依据已由 ticket 49 第一轮 Q3 落实（`previewBasis`，回填 `deleteUnplannedActivity` 与 `CompletePlanItemWithTaskDTO.taskPreviewBasis`） |
| ticket 27：差异基准、按字段差异与原值、删除项、AI 理由来源修订、最近 AI 更新与之后的 Web 修改、冲突带计划项与时段 | `DraftVO`、`DraftItemChangeVO`、`removedItems`、`AiRationaleVO`、`AiRevisionSummaryVO`、`SchedulingConflictVO` | 已落实；「Unconfirmed 差异来源」已由 ticket 15 Q24 决定为按字段的 `sources` |
| ticket 29：单项修改按 `plan_item_id` 比较修订求交集；发布以草稿版本为前置；拒绝理由选填 | `updateDraftItem`、`deleteDraftItem`、`publishDraft`、`rejectDraft`，并加绑草稿 ID | 已落实 |
| ticket 42：重叠拒绝时逐条返回冲突时段；修正运行中计时只校验晚于开始 | `SegmentConflict`（新增 `segmentId`、`ownerId`） | 已落实。修正结束时刻改为同时校验不晚于当前时刻并重新检查重叠（第二轮 Q24，用户决定，取代该 Comment 的「只校验」） |
