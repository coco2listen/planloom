# 前端设计与 API 初步覆盖对照

> 已被取代：本表是 ticket 15 的初步对账，「骨架已有」「已规划」「待定」等状态均已由五张模块覆盖表落实，冻结验收以 [freeze-acceptance.md](freeze-acceptance.md) 与模块表为准（[契约对账与冻结](../../issues/20-contract-freeze.md) 第二轮 Q11）。

[API 草案与 MCP 工具映射](../../issues/15-api-draft.md) 第三轮「前端设计与 API 契约对账」要求的初步对账，2026-11-18。

**依据**：用 OpenPencil CLI（`docs/design/frontend/tools/openpencil.sh --script`，经 `headless.mjs` 打开 `docs/design/frontend/planloom.fig`）提取 14 个页面、247 张画板中每张画板的全部可见文字与组件实例。对照的文字资料是实际打开过的这些：[核心页面效果图](../../issues/16-core-page-visuals.md)、[OpenPencil 复现核心页面](../../issues/17-core-page-replica.md)、[day-plan 设计](../../issues/26-day-plan-design.md)，[day-draft 设计](../../issues/27-day-draft-design.md) 与 [day-draft 状态变体](../../issues/29-day-draft-state-variants.md) 的相关段落，以及 ticket 34–41「本页的数据需求」各条；ticket 15 Comments 中继承的业务规则；[schema.md](../../../../docs/design/database/schema.md) 中的状态与时间约定。day-versions（32）与 task-detail（33）没有「本页的数据需求」段落，只按画板核对；其余页面 ticket 的完整 Answer 留给模块 ticket 在字段级对账时阅读。

**范围**：本表为初步对账，粒度是「UI 元素或交互 → operation」，不核对字段。字段级与交互级对账由五个模块契约 ticket 完成，完整覆盖验收在 [契约对账与冻结](../../issues/20-contract-freeze.md)。

**状态**：
- **骨架已有**：已在 `docs/contracts/openapi.yaml` 中定义 operation，字段待补。
- **已规划**：operation 或 MCP 工具已在 ticket 15 第二轮定名，或者这里只给出拟定名称，由所列模块 ticket 落地。
- **待定**：交互可以由契约表达，但接口形态有未决点，由所列模块 ticket 提出并经用户确认。

拟定的 operationId 是建议名称，模块 ticket 可以调整；带 MCP 工具的 operation，名称须与第二轮 Q23 的工具名对应。Web 专属操作不出现在 MCP 中。

## 全局

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| 全部 | 顶栏导航徽标（目标、规则与决策）、「今天」 | 待确认数量、当前业务日期、是否已初始化 | `getAppShell` | `AppShellVO` | 骨架已有 |
| 全部 | 连接状态三态（已连接、服务不可用、服务异常） | 健康检查轮询 | `getHealth` | `HealthVO` | 骨架已有 |
| 全部 | 保存失败与「结果待核实」，重试沿用原请求标识 | `Idempotency-Key` 重放、`Problem` | 所有写入 | `Problem` | 骨架已有 |
| 全部 | 同字段冲突二选一（保留当前值或使用你的修改，显示来源与时间） | `VERSION_CONFLICT` 细节：当前值、拟写入值、来源、修改时间 | 所有 PATCH | `VersionConflict` | 骨架已有；`changedAt` 暂定可空，由 ticket 48 核实 |
| 全部 | 侧边浮层加载中、Toast | 无独立数据 | — | — | 不需要接口 |

## goal-detail（22 张）

> 2026-11-18 已由 [契约草案：goal、task、pendingchange 与 decision](../../issues/49-contract-goal-task.md) 落实，operation 与 VO 名称以 [goal-task-pendingchange-decision.md](goal-task-pendingchange-decision.md) 为准（例如取消预览为 `GoalStatusImpactVO`，永久删除成功返回 `Result<Void>`，不设 `DeletionResultVO`）。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 页头、七项属性、阶段路线、里程碑、进度、最近两条历史、待确认变更卡片（含 AI 说明、关联影响、「可能已失效」） | 页面聚合 | `getGoalDetail` | `GoalDetailVO` | 骨架已有（ticket 49） |
| 变更历史浮层 | 游标分页历史 | `listEntityHistory` | `HistoryEntryVO` | 已规划（ticket 51） |
| 暂停、恢复、取消目标（取消确认弹窗列出受影响对象） | 动作与取消预览 | `pauseGoal`、`resumeGoal`、`cancelGoal`、`previewGoalCancel` | `GoalCancelPreviewVO` | 已规划（ticket 49） |
| 确认目标完成弹窗（未结束的里程碑、阶段、待办任务清单）、撤销完成 | 完成预览、完成、撤销 | `previewGoalCompletion`、`completeGoal`、`undoGoalCompletion` | `GoalCompletionPreviewVO` | 已规划（ticket 49） |
| 归档 | 动作 | `archiveGoal` | — | 已规划（ticket 49） |
| 永久删除预览、被拒绝（阻断项）、成功与快照残留 | 删除预览与删除，残留警告 | `previewGoalDeletion`、`deleteGoal` | `GoalDeletionPreviewVO`、`DeletionResultVO` | 已规划（ticket 49、52 共用快照残留结构） |
| 属性编辑与影响提示（「可能影响未达成的里程碑 2 个、待办任务 7 个」） | PATCH 响应带影响提示 | `updateGoal` | `GoalVO` | 已规划（ticket 49） |
| 阶段详情浮层与编辑名称、说明 | 阶段详情在聚合中；修改阶段 | `updatePhase`（2026-11-18 ticket 49 Q1 由 `updateStage` 改名） | `PhaseVO` | 已规划（ticket 49） |
| 记录或重新记录成果证明（链接、本地路径、引用已完成任务）、证明失效提示 | 写入证明；选择已完成任务 | `recordOutcomeEvidence`、`listTasks` | — | 已规划（ticket 49） |
| 里程碑编辑名称与说明、暂停、恢复、取消、确认达成、纠正达成 | 动作 | `updateMilestoneInfo`（Web；MCP 用 `updateMilestone`，第四轮 Q30）、`pauseMilestone`、`resumeMilestone`、`cancelMilestone`、`achieveMilestone`、`undoMilestoneAchievement` | — | 已规划（ticket 49） |
| 待确认变更：重新校验、确认执行、拒绝（理由选填）、执行中、已失效 | 动作 | `revalidatePendingChange`、`confirmPendingChange`、`rejectPendingChange` | `PendingChangeVO` | 已规划（ticket 49） |
| 加载中、服务不可用、确认中与确认失败 | 前端状态与 `Problem` | — | — | 不需要额外接口 |

## day-plan（34 张）

> 2026-11-18 已由 [契约草案：dayplan、execution 与 dayreview](../../issues/48-contract-dayplan-execution.md) 落实。本节「待定」项已定（停止并开始为原子动作，标为已完成并确认任务完成为组合动作），operation 名称以 [dayplan-execution-dayreview.md](dayplan-execution-dayreview.md) 为准。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 日期工具栏、版本与状态计数、双轨时间轴、计划项行、右栏详情、计划外活动、「无正式计划」「作息未配置」「已冻结」「未来日期只开放备注」 | 页面聚合；须含作息未配置标记 | `getDayPlan` | `DayPlanVO` | 骨架已有（ticket 48） |
| 草稿待审核提示（AI 更新时间、冲突数） | 草稿摘要 | `getDayPlan` | `DraftSummaryVO` | 骨架已有（ticket 48） |
| 其他业务日运行中的计时提示：查看该日、现在停止、修正结束时刻 | 运行中计时；停止；修正结束 | `getDayPlan`、`stopTimer`、`correctTimerEnd` | `RunningTimerVO` | 已规划（ticket 48） |
| 新增计划项（已有任务或活动标签）、修改时段、删除（有执行事实时禁止） | 正式计划写入并生成新版本；选择任务与标签 | `createPlanItem`、`updatePlanItem`、`deletePlanItem`、`listTasks`、`listActivityTags` | — | 已规划（ticket 48） |
| 开始计时；「停止当前计时并开始新的计时」 | 开始计时，可以同时停止另一项 | `startTimer` | — | **待定**（ticket 48）：一个原子动作，还是先 `stopTimer` 再 `startTimer` |
| 标为已完成，并「同时确认任务完成」；计时运行时先停止 | 改执行状态，可以同时完成任务 | `updateExecutionStatus`、`completeTask` | — | **待定**（ticket 48、49）：一个事务，还是两次调用 |
| 补录执行时段；与计划外活动重叠时提示 | 写入时段；重叠细节 | `createExecutionSegment` | `Problem.segmentConflicts` | 已规划（ticket 48） |
| 执行反馈：快捷反馈（互斥）、估计进度、执行位置、问题、处置意愿、备注；普通清除 | 执行层 PATCH | `updatePlanItemExecution`（Web；MCP 用 `updatePlanItemDisposition`，第四轮 Q30） | — | 已规划（ticket 48） |
| 记录、编辑、作废计划外活动；关联任务；标记为复习（序列与轮次） | 计划外活动写入；复习序列选项 | `createUnplannedActivity`、`updateUnplannedActivity`、`voidUnplannedActivity`、`listDueReviewRounds` | — | 已规划（ticket 48、50） |
| 确认复习达标、撤销达标；同一轮多个计划项 | 达标动作 | `confirmReviewPass`、`undoReviewPass` | — | 已规划（ticket 50） |
| 生活计划项可选记录、固定占用悬停说明 | 聚合中的标记 | `getDayPlan` | `DayPlanItemVO`、`ScheduleTrackSegmentVO` | 骨架已有（ticket 48） |
| 打开任务详情、编辑当日作息例外、前往作息配置、开始复盘 | 导航 | — | — | 不需要接口 |

## day-draft（23 张）

> 2026-11-18 已由 [契约草案：dayplan、execution 与 dayreview](../../issues/48-contract-dayplan-execution.md) 落实。本节「待定」项已定（停止并开始为原子动作，标为已完成并确认任务完成为组合动作），operation 名称以 [dayplan-execution-dayreview.md](dayplan-execution-dayreview.md) 为准。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 差异开关与摘要、Diff/Marker「类型 · 来源」、删除项原位显示、AI 理由、用户裁决标记、排程冲突卡片与「定位到计划项」、AI 取舍理由（容量快照、未安排的任务及原因） | 草稿聚合 | `getDraft` | `DraftVO` | 骨架已有（ticket 48） |
| 新增、编辑、删除草稿计划项；按计划项字段检测同字段冲突 | 草稿写入 | `createDraftItem`、`updateDraftItem`、`deleteDraftItem` | — | 已规划（ticket 48） |
| 发布确认；审阅期间草稿被修改时拒绝并「重新审核」 | 带草稿版本发布；冲突细节含最新 AI 更新时间 | `publishDraft` | `Problem`（须新增草稿已变化的细节块） | 已规划（ticket 48）；细节块待补 |
| 拒绝草稿（理由选填） | 动作 | `rejectDraft` | — | 已规划（ticket 48） |
| 已过期只读、从未被 AI 更新、作息未配置、不可排程冲突 | 聚合中的状态与 `allowedActions` | `getDraft` | `DraftVO` | 骨架已有（ticket 48） |
| AI 整份替换（MCP） | 创建或替换 | `replaceDraft` | — | 已规划（ticket 48） |

## day-review（23 张）

> 2026-11-18 已由 [契约草案：dayplan、execution 与 dayreview](../../issues/48-contract-dayplan-execution.md) 落实。本节「待定」项已定（停止并开始为原子动作，标为已完成并确认任务完成为组合动作），operation 名称以 [dayplan-execution-dayreview.md](dayplan-execution-dayreview.md) 为准。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 复盘状态（未确认、已确认、确认后有更新）、待核对提醒、四口径概况、计划与实际对比、计划外活动、过去业务日、没有正式计划 | 复盘聚合 | `getDayReview` | `DayReviewVO` | 已规划（ticket 48） |
| 确认复盘弹窗（当前记录与待核对数） | 动作 | `confirmDayReview` | — | 已规划（ticket 48） |
| 修正结束时刻；与运行中计时重叠时被拒绝 | 修正与冲突细节（已结束或运行中） | `correctTimerEnd`、`createUnplannedActivity` | `Problem.segmentConflicts` | 已规划（ticket 48） |
| 计划外活动详情：确认任务完成、复习达标及其校验错误（早于到期、轮次颠倒、同轮重复）、承载达标时不能作废 | 动作与错误码 | `completeTask`、`confirmReviewPass`、`voidUnplannedActivity` | `Problem` | 已规划（ticket 49、50、48） |

## day-versions（8 张）

> 2026-11-18 已由 [契约草案：dayplan、execution 与 dayreview](../../issues/48-contract-dayplan-execution.md) 落实。本节「待定」项已定（停止并开始为原子动作，标为已完成并确认任务完成为组合动作），operation 名称以 [dayplan-execution-dayreview.md](dayplan-execution-dayreview.md) 为准。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 版本列表（与上一版本的改动、「由草稿发布」摘要、最终版本或当前版本标记）、展开完整内容、定位到计划项、读取失败后重试 | 计划版本历史（游标分页） | `listPlanVersions` | `PlanVersionVO` | 已规划（ticket 48，Web 专属读取） |

## task-detail（21 张）

> 2026-11-18 已由 [契约草案：goal、task、pendingchange 与 decision](../../issues/49-contract-goal-task.md) 落实，operation 与 VO 名称以 [goal-task-pendingchange-decision.md](goal-task-pendingchange-decision.md) 为准（例如取消预览为 `GoalStatusImpactVO`，永久删除成功返回 `Result<Void>`，不设 `DeletionResultVO`）。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 页头、完成标准与执行详情、子任务与依赖（只读，含「依赖已取消」与已记录原因）、执行历史、投入、目标归属与可排程、复习序列、属性、变更历史 | 任务详情聚合 | `getTaskDetail` | `TaskDetailVO` | 已规划（ticket 49） |
| 暂停、恢复、取消、从已取消恢复、归档、取消归档 | 动作 | `pauseTask`、`resumeTask`、`cancelTask`、`restoreTask`、`archiveTask`、`unarchiveTask` | — | 已规划（ticket 49） |
| 确认完成（未完成子任务提示、开启复习序列）、撤销完成（影响：复习序列、后续任务） | 预览与动作 | `previewTaskCompletion`、`completeTask`、`previewTaskCompletionUndo`、`undoTaskCompletion` | — | 已规划（ticket 49） |
| 永久删除预览、被拒绝、成功 | 删除预览与删除 | `previewTaskDeletion`、`deleteTask` | `DeletionResultVO` | 已规划（ticket 49） |
| 更正历史归属（区间、原目标、新目标、影响预览） | Web 直接执行时先预览；MCP 生成待确认变更 | `previewTaskAttributionCorrection`、`correctTaskAttributionHistory` | — | 已规划（ticket 49） |
| 修改属性、完成标准与执行详情、「需要复习」 | PATCH | `updateTaskDetails`（Web；MCP 用 `updateTask`，第四轮 Q30） | — | 已规划（ticket 49） |
| 复习序列：调整剩余间隔、暂停复习、恢复复习，以及已结束、已作废的序列 | 动作 | `updateReviewSequenceIntervals`、`pauseReviewSequence`、`resumeReviewSequence` | — | 已规划（ticket 50，Web 专属） |
| 「查看当日」、从日计划进入的面包屑 | 导航 | — | — | 不需要接口 |

## task-list（22 张）

> 2026-11-18 已由 [契约草案：goal、task、pendingchange 与 decision](../../issues/49-contract-goal-task.md) 落实，operation 与 VO 名称以 [goal-task-pendingchange-decision.md](goal-task-pendingchange-decision.md) 为准（例如取消预览为 `GoalStatusImpactVO`，永久删除成功返回 `Result<Void>`，不设 `DeletionResultVO`）。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 名称搜索、多条件筛选（目标含无目标、类型、优先级、四态、开始情况、期限预设与区间、包含已归档）、排序（期限、优先级、最近执行、最近更新、名称，以任务 ID 稳定）、`status` 缺省与 `all` 的区分、去重总数、不可排程说明、空状态 | 列表查询（ticket 34 第 11 条） | `listTasks` | `TaskListItemVO` | 已规划（ticket 49） |
| 筛选浮层的目标选项 | 目标列表 | `listGoals` | — | 已规划（ticket 49） |
| 新建独立任务（校验错误、新建中、失败重试不重复、新建后不在筛选结果中的提示） | 创建 | `createTask` | — | 已规划（ticket 49） |

## goal-list（18 张）

> 2026-11-18 已由 [契约草案：goal、task、pendingchange 与 decision](../../issues/49-contract-goal-task.md) 落实，operation 与 VO 名称以 [goal-task-pendingchange-decision.md](goal-task-pendingchange-decision.md) 为准（例如取消预览为 `GoalStatusImpactVO`，永久删除成功返回 `Result<Void>`，不设 `DeletionResultVO`）。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 名称搜索、状态、优先级、截止（含自定义区间）、包含已归档、排序（优先级、截止、最近更新、累计投入、名称，以目标 ID 稳定）、`status` 缺省与 `all` 的区分、里程碑分段与任务计数、累计与本月投入、有待确认提议标记、空状态；没有新建目标 | 列表查询（ticket 35 第 10 条） | `listGoals` | `GoalListItemVO` | 已规划（ticket 49） |

## schedule（19 张）

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 周模板、有效作息带、时段表、覆盖校验、可分配预算、专注与休息、复习默认间隔、研究建议开关、未配置 | 作息页聚合 | `getSchedulePage` | `SchedulePageVO` | 已规划（ticket 50） |
| 保存周模板与设置：生效预览（生效日期、首效日、预算变化），失败重试 | 预览与保存 | `previewScheduleChange`、`saveSchedule` | — | 已规划（ticket 50） |
| 「保存示例模板后生效」的示例周模板 | 示例数据来源 | — | — | **待定**（ticket 50）：后端提供，还是前端常量 |
| 作息例外：新建（复制当日有效作息）、编辑、恢复周模板、删除 | CRUD | `createScheduleException`、`updateScheduleException`、`deleteScheduleException` | — | 已规划（ticket 50） |
| 活动标签：新建、修改、停用（被引用时阻止并列出引用） | 写入与引用检查 | `createActivityTag`、`updateActivityTag`、`disableActivityTag` | — | 已规划（ticket 50） |
| 复制到其他星期 | 只改前端编辑态，随保存提交 | — | — | 不需要接口 |
| 配置历史 | 版本历史 | `listScheduleVersions` | — | 已规划（ticket 50） |
| 按日期读取有效作息与预算（MCP） | 有效作息 | `getEffectiveSchedule` | — | 已规划（ticket 50） |

## rules（16 张）

> 2026-11-18 已由 [契约草案：goal、task、pendingchange 与 decision](../../issues/49-contract-goal-task.md) 落实：决策区与待确认变更框架（规则部分属 ticket 50），operation 与 VO 名称以 [goal-task-pendingchange-decision.md](goal-task-pendingchange-decision.md) 为准（例如取消预览为 `GoalStatusImpactVO`，永久删除成功返回 `Result<Void>`，不设 `DeletionResultVO`）。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 规则卡片（生效中、已过期、已停用的两种原因、最近操作渠道与客户端标签）、显示已停用（按状态读取）、待确认提议就地审核（`target_type=RULE`）、决策区（待处理、已确认、跳过，依赖与关联） | 规则与决策（ticket 37 第 11 条） | `listRules`、`listDecisions` | — | 已规划（ticket 50、49） |
| 编辑正文（校验、失败、同字段冲突） | PATCH | `updateRuleText` | — | 已规划（ticket 50） |
| 调整适用范围（影响预览、校验） | 预览与动作 | `previewRuleScopeChange`、`changeRuleScope` | — | 已规划（ticket 50） |
| 停用、恢复（目标范围已清空时须先选目标） | 动作 | `disableRule`、`enableRule` | — | 已规划（ticket 50） |
| 变更历史 | 历史 | `listEntityHistory` | — | 已规划（ticket 51） |

## stats（12 张）

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 日、周、月，日期选择，按目标或活动类别，范围筛选，四项口径，主图与悬停，分类环形，跨周期趋势，不完整与未结束计时提示，空状态 | 统计读取（ticket 38 第 10 条） | `getStats` | `StatsVO` | 已规划（ticket 51） |

## settings（15 张）

> 2026-11-19 已由 [契约草案：setup、settings、snapshot 与 integration](../../issues/52-contract-setup-settings.md) 落实，operation 与 VO 名称以 [setup-settings-snapshot-integration.md](setup-settings-snapshot-integration.md) 为准（不设 `retrySnapshotCleanup`、`getSetupProgress`；「查看日志」不新增接口，按钮复制日志目录；「处理冲突」只展开详情，不提供覆盖动作）。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 业务日界与时区（IANA 与显示名、当前业务日起止、生效历史）、修改预览（过渡日、生效日期延后、受影响的计划与作息例外、无法衔接及原因） | 读取、预览、保存 | `getBusinessDaySettings`、`previewBusinessDayChange`、`updateBusinessDaySettings` | — | 已规划（ticket 52）；现行接口见[设置改版 #05 覆盖](settings-business-day-save.md) |
| 运行配置：状态（受管、非受管、无法确认）、服务地址、启动与停止时间、最近退出原因、启动配置解析状态、刷新、启动方式切换、无法识别时恢复、切换失败 | 读取与动作 | `getServiceStatus`、`updateLaunchMode`、`restoreLaunchConfig` | — | 已规划（ticket 52） |
| 「查看日志」 | 查看日志的方式 | — | — | **待定**（ticket 52）：显示路径、读取日志尾部，还是在访达中打开 |
| HTML 快照：路径、最近成功与失败、手动生成、包含备注开关、云同步与残留警告、重试清理 | 读取与动作 | `getSnapshotStatus`、`generateSnapshot`、`updateSnapshotSettings`、`retrySnapshotCleanup` | — | 已规划（ticket 52） |
| 规划空间路径、数据库、应用目录、日志、云同步检测 | 读取 | `getPlanningSpaceInfo` | — | 已规划（ticket 52） |
| AI 集成：Codex 与 Claude Code 的 MCP、Skill 状态，一键安装全部，按客户端安装，冲突与路径失效 | 读取与动作 | `getIntegrationStatus`、`installIntegrations` | — | 已规划（ticket 52）；「处理冲突」只展示详情还是另有动作，**待定**（ticket 52） |

## setup（9 张）

> 2026-11-19 已由 [契约草案：setup、settings、snapshot 与 integration](../../issues/52-contract-setup-settings.md) 落实，operation 与 VO 名称以 [setup-settings-snapshot-integration.md](setup-settings-snapshot-integration.md) 为准（不设 `retrySnapshotCleanup`、`getSetupProgress`；「查看日志」不新增接口，按钮复制日志目录；「处理冲突」只展开详情，不提供覆盖动作）。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 名称、位置（默认 `~/Planloom`）、时区与日界；检查位置（空、已有规划空间、非空、无法访问、检查中）；新建子目录建议 | 位置检查 | `checkSetupLocation` | — | 已规划（ticket 52） |
| 初始化状态（未开始、进行中、已完成、失败）、默认位置、业务时区候选（含本机时区）与日界候选 | 读取（ticket 40 第 7 条） | `getSetupState` | — | 已规划（ticket 52） |
| 确认创建、四步进度、失败与重试、中断接续、继续使用已有空间 | 初始化动作与进度读取 | `startSetup`、`getSetupProgress`、`resumeSetup`、`useExistingPlanningSpace` | — | 已规划（ticket 52） |

## snapshot（4 张）

> 2026-11-19 已由 [契约草案：setup、settings、snapshot 与 integration](../../issues/52-contract-setup-settings.md) 落实，operation 与 VO 名称以 [setup-settings-snapshot-integration.md](setup-settings-snapshot-integration.md) 为准（不设 `retrySnapshotCleanup`、`getSetupProgress`；「查看日志」不新增接口，按钮复制日志目录；「处理冲突」只展开详情，不提供覆盖动作）。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 离线 HTML 文件的全部内容 | 由后端渲染，不新增 Web 路由、MCP 工具或 operation（ticket 41 第 6 条）；渲染视图数据是手写 `*VO`（`code-structure.md` 允许的非生成 VO） | — | — | 不需要接口 |

## 结论

- **缺失接口**：没有找到无法由已规划 operation 承担的页面数据或操作。表中拟定的 Web 专属 operation 与第二轮 Q23 的 MCP 工具对应的 operation，由五个模块 ticket 落地。
- **缺失字段**（骨架中已识别的）：
  1. `VersionConflict` 缺少冲突修改的时间（页面显示「11月21日 21:52 · AI 经 MCP」）。
  2. `Problem` 缺少「草稿已变化」细节块（发布被拒时需要最新 AI 更新时间）。
  3. `Problem` 缺少执行时段冲突细节块 `segmentConflicts`（第一轮已定字段）。
  4. `DayPlanVO` 缺少「作息未配置」标记。

  其余字段都在 `*VO` 外壳内，由模块 ticket 补全。
- **待定的接口形态**：共 5 项，分别列在上表各模块中，由对应模块 ticket 提出并经用户确认。（2026-11-19：5 项均已由 ticket 48、49、50、52 确认。）
- **设计与已定稿业务规则的冲突**：初步文字扫描没有发现，但不能据此证明不存在（未验证）。字段级对账时如有发现，按规则列出画板、组件与冲突内容，交用户确认。
- **MCP 工具清单**：页面中出现的 AI 能力（创建与修改目标、任务、规则、决策，替换草稿，写处置意愿，各类提议）都有对应工具，不需要增删。
