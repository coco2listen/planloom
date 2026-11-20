# goal、task、pendingchange、decision 契约覆盖对照

[契约草案：goal、task、pendingchange 与 decision](../../issues/49-contract-goal-task.md) 的产出（第二轮 2026-11-18 用户确认）。operation 与字段以 [docs/contracts/openapi.yaml](../../../../docs/contracts/openapi.yaml) 为准：本模块 68 个新 operation（另有已有的 `getGoalDetail`）、30 个新 MCP 工具。

画板数量沿用初次契约对账基线。历史归属更正的字段覆盖已按 [冻结契约变更：设计缺口补画提出的修订](../../issues/55-contract-change-from-gap-fill.md) 补充。

## 对账依据

- 画板：用 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig` 中以下各页的全部画板，含状态变体与局部状态板，共 99 张：
  - goal-detail 22 张
  - task-detail 21 张
  - task-list 22 张
  - goal-list 18 张
  - rules 16 张（只对账决策区与待确认变更区）
- 页面 ticket 的完整 Answer：ticket 16、17、33、34、35、37。
- 业务规则：ticket 02、05、06；ticket 15 Comments。
- 数据库：`schema.md`。

覆盖状态与 [dayplan-execution-dayreview.md](dayplan-execution-dayreview.md) 相同：已覆盖、已覆盖（设计缺入口）、他模块、不需要接口。

## goal-detail（22 张）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| goal-detail | 页头：名称、状态徽标、截止、优先级；「11月20日 取消」「已于 11月20日 确认完成」 | 目标与状态时刻 | `getGoalDetail` | `GoalHeaderVO.statusChangedAt` | 已覆盖 |
| goal-detail | 页头按钮：暂停、恢复、取消、确认完成、撤销完成；⋯ 菜单：归档、永久删除 | 可用操作；归档与取消归档 | `getGoalDetail`；`pauseGoal`、`resumeGoal`、`cancelGoal`、`completeGoal`、`undoGoalCompletion`、`archiveGoal`、`unarchiveGoal`、`deleteGoal` | `GoalHeaderVO.allowedActions` | 已覆盖；设计缺口 G35（已归档状态与取消归档），见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| goal-detail | 待确认变更卡片：来源与时间、类型、变更前后值、关联影响、AI 说明、重新校验/拒绝/确认执行、可能已失效、已失效、执行中、拒绝理由、确认执行成功 | 提议与动作 | `getGoalDetail`、`revalidatePendingChange`、`rejectPendingChange`、`confirmPendingChange` | `PendingChangeVO` | 已覆盖 |
| goal-detail | 进度：阶段与里程碑分段、关联任务 8/15、累计与本月投入 | 进度计数 | `getGoalDetail` | `GoalProgressVO` | 已覆盖 |
| goal-detail | 阶段路线、阶段节点状态、退出条件证明计数 | 阶段 | `getGoalDetail` | `PhaseVO` | 已覆盖 |
| goal-detail | 阶段详情浮层：前驱、后继、退出条件、归入本阶段的里程碑、编辑名称与说明、未保存修改 | 阶段详情与修改 | `getGoalDetail`、`updatePhaseInfo` | `PhaseVO` | 已覆盖 |
| goal-detail | 里程碑行：阶段与预计时间、条件证明计数、「有待确认变更」「缺少成果证明」、确认达成（禁用原因）、证明在达成后有修改、证明已失效、纠正达成 | 里程碑与动作 | `getGoalDetail`、`achieveMilestone`、`undoMilestoneAchievement` | `MilestoneVO` | 已覆盖 |
| goal-detail | 里程碑更多菜单：编辑名称与说明、暂停、恢复、取消 | 修改与重大动作 | `updateMilestoneInfo`、`previewMilestonePause`/`pauseMilestone`、`previewMilestoneResume`/`resumeMilestone`、`previewMilestoneCancel`/`cancelMilestone` | `MajorActionDTO`、`MilestoneWriteOutcomeVO` | 已覆盖（设计缺入口：暂停、恢复、取消的预览确认弹窗） |
| goal-detail | 里程碑永久删除 | 删除预览与删除 | `previewMilestoneDeletion`、`deleteMilestone` | `MilestoneDeletionPreviewVO` | 已覆盖；设计缺口 G10，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| goal-detail | 阶段永久删除（05 Q14.3） | 删除预览与删除 | `previewPhaseDeletion`、`deletePhase` | `PhaseDeletionPreviewVO` | 已覆盖；设计缺口 G10，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| goal-detail | 成果证明记录表单（文字、链接、本地路径、引用已完成任务）、重新记录证明 | 写入；选择已完成任务 | `recordOutcomeEvidence`、`listTasks?status=COMPLETED&q=` | `OutcomeConditionVO` | 已覆盖 |
| goal-detail | 撤回成果证明 | 撤回 | `withdrawOutcomeEvidence` | `OutcomeConditionVO` | 已覆盖；设计缺口 G9，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| goal-detail | 目标属性三项与「查看全部属性」、编辑、影响提示「可能影响未达成的里程碑 2 个、待办任务 7 个」、同字段冲突、保存失败与结果待核实 | 修改 | `updateGoal` | `GoalUpdateResultVO.impact`、`VersionConflict` | 已覆盖 |
| goal-detail | 最近两条变更历史、变更历史浮层 | 历史 | `getGoalDetail`、`listEntityHistory` | `HistoryEntryVO` | 已覆盖，见 [stats-audit.md](stats-audit.md)「变更历史」goal-detail 两行 |
| goal-detail | 暂停目标、恢复目标 | 预览与执行 | `previewGoalPause`/`pauseGoal`、`previewGoalResume`/`resumeGoal` | `GoalStatusImpactVO` | 已覆盖；设计缺口 G8，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| goal-detail | 取消目标确认：进行中阶段、未达成里程碑、待确认变更将失效（取消事务内转为 `INVALIDATED`，结案后修正） | 预览与执行 | `previewGoalCancel`、`cancelGoal` | `GoalStatusImpactVO.pendingChangesToInvalidate` | 已覆盖 |
| goal-detail | 确认目标完成弹窗：未达成里程碑、进行中阶段、待办任务、展开另外 4 个、确认中与失败 | 预览与执行 | `previewGoalCompletion`、`completeGoal` | `GoalCompletionPreviewVO` | 已覆盖 |
| goal-detail | 撤销完成 | 动作 | `undoGoalCompletion` | `GoalHeaderVO` | 已覆盖 |
| goal-detail | 永久删除被拒绝（执行投入、成果证明、阶段切换）、空目标删除预览（将删除的范围、任务归属） | 删除预览与删除 | `previewGoalDeletion`、`deleteGoal` | `GoalDeletionPreviewVO` | 已覆盖 |
| goal-detail | 永久删除结果中的快照残留 | 快照残留告知 | 永久删除之后 `getSnapshotStatus` | `SnapshotStatusVO.residue` | 已覆盖，见 [setup-settings-snapshot-integration.md](setup-settings-snapshot-integration.md)「goal-detail、task-detail 的永久删除结果」 |
| goal-detail | 已暂停、已取消只读、空目标、加载中、服务不可用、Toast | 聚合中的状态与可用操作 | `getGoalDetail` | — | 已覆盖或不需要接口（前端状态） |

## task-detail（21 张）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| task-detail | 页头：面包屑（日计划来源由前端路由携带）、名称、状态、期限、预计、「已开始 · 首次执行」、优先级、类型 | 任务 | `getTaskDetail` | `TaskVO`、`TaskDetailVO.started` | 已覆盖 |
| task-detail | 页头按钮与更多菜单：暂停、恢复、取消、恢复任务、确认完成、撤销完成、归档、取消归档、永久删除 | 可用操作 | `getTaskDetail`；`pauseTask`、`resumeTask`、`cancelTask`、`restoreTask`、`completeTask`、`undoTaskCompletion`、`archiveTask`、`unarchiveTask`、`deleteTask` | `TaskVO.allowedActions` | 已覆盖 |
| task-detail | 完成标准与执行详情的编辑与锁定，属性就地编辑 | 修改 | `updateTaskDetails` | `TaskVO.lockedFields` | 已覆盖 |
| task-detail | 投入：预计、本身累计、含子任务累计、最近一次估计进度 | 投入 | `getTaskDetail` | `TaskDetailVO.investment` | 已覆盖 |
| task-detail | 目标归属与可排程（路径有效性、复习可排程、不参与排程、两条路径都无效） | 归属与可排程 | `getTaskDetail` | `attributions`、`schedulability` | 已覆盖 |
| task-detail | 子任务（已完成 1/3）、前置与后续任务、依赖已取消、已记录的未满足原因 | 关系 | `getTaskDetail` | `subtasks`、`predecessors`、`successors` | 已覆盖 |
| task-detail | 执行历史（按日期、计划项与计划外活动、时段、反馈、查看当日） | 近期历史；完整历史分页 | `getTaskDetail`、`listTaskExecutionHistory` | `TaskExecutionDayVO` | 已覆盖；设计缺口 G12，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| task-detail | 复习：需要复习、复习序列五轮、暂停、恢复、调整剩余间隔、已结束、已作废 | 序列读取；序列动作 | `getTaskDetail`；`pauseReviewSequence`、`resumeReviewSequence`、`updateReviewSequenceIntervals` | `ReviewSequenceVO` | 已覆盖；序列动作见 [schedule-rule-repetition.md](schedule-rule-repetition.md)「复习达标与复习序列」 |
| task-detail | 确认任务完成弹窗：完成标准、待办子任务、锁定与复习开启、确认中与失败 | 预览与执行 | `previewTaskCompletion`、`completeTask` | `TaskCompletionPreviewVO` | 已覆盖 |
| task-detail | 撤销完成确认：复习序列作废、后续任务依赖重新变为不满足 | 预览与执行 | `previewTaskCompletionUndo`、`undoTaskCompletion` | `TaskCompletionUndoPreviewVO` | 已覆盖 |
| task-detail | 永久删除被拒绝、删除预览 | 删除预览与删除 | `previewTaskDeletion`、`deleteTask` | `TaskDeletionPreviewVO` | 已覆盖 |
| task-detail | 永久删除结果中的快照残留 | 永久删除之后 `getSnapshotStatus` | — | `SnapshotStatusVO.residue` | 已覆盖，见 [setup-settings-snapshot-integration.md](setup-settings-snapshot-integration.md)「goal-detail、task-detail 的永久删除结果」 |
| task-detail | 更正历史归属表单与影响预览 | 预览与执行 | `previewTaskAttributionCorrection`、`correctTaskAttributionHistory` | `AttributionCorrectionScopeDTO`、`AttributionCorrectionPreviewVO`、`CorrectTaskAttributionDTO` | 已覆盖；Web 直接预览也返回业务日期区间与原目标、新目标 |
| task-detail | 待确认变更卡片：历史归属更正 | 显示原提议的更正范围、投入影响及确认、拒绝、重新校验操作 | `getTaskDetail`、`confirmPendingChange`、`rejectPendingChange`、`revalidatePendingChange` | `TaskDetailVO.pendingChanges[]` → `PendingChangeVO.taskAttributionCorrection` → `AttributionCorrectionPreviewVO.dateFrom`、`dateTo`、`fromGoal`、`toGoal` | 已覆盖；`toGoal: null` 显示「不归属任何目标」，永久删除的目标引用显示「已删除的目标」 |
| task-detail | 待确认变更卡片：确认后已失效 | 显示提议的原预览与失效原因 | `confirmPendingChange`（HTTP 200） | `PendingChangeVO.status: INVALIDATED`、`invalidReason`、`taskAttributionCorrection` | 已覆盖；保留原提议范围与影响，沿用「已失效」状态和「知道了」操作 |
| task-detail | 变更历史 | 历史 | `listEntityHistory` | `HistoryEntryVO` | 已覆盖，见 [stats-audit.md](stats-audit.md)「变更历史」task-detail 行 |

MCP 发起更正时，`correctTaskAttributionHistory` 的 202 响应通过 `TaskAttributionWriteOutcomeVO.pendingChange` 返回同一预览。存储预览的范围取自原提议提交的业务日期与目标 ID，目标名称按 `PreviewRefVO` 在读取时解析。

## task-list（22 张）与 goal-list（18 张）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| task-list | 搜索、目标（含不归属任何目标）、类型、优先级、期限预设与区间、状态、开始情况、包含已归档、清除筛选、排序、共 N 项 | 列表查询 | `listTasks` | `TaskListVO` | 已覆盖 |
| task-list | 行：名称、父任务、状态与开始情况、目标归属（另 N 个）、类型、优先级、期限说明、本身累计/预计、不可排程徽标与原因、已归档 | 行字段 | `listTasks` | `TaskListItemVO` | 已覆盖 |
| task-list | 行内「有待确认变更」标记 | 标记 | `listTasks` | `TaskListItemVO.hasPendingChange` | 已覆盖；设计缺口 G11，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| task-list | 筛选浮层的目标与类型选项 | 目标、活动标签 | `listGoals`、`listActivityTags` | — | 已覆盖（`listActivityTags` 属 schedule 模块） |
| task-list | 新建独立任务：校验错误、新建中、失败重试不重复、成功后高亮或 Toast | 创建（幂等） | `createIndependentTask` | `TaskVO` | 已覆盖 |
| goal-list | 搜索、状态、优先级、截止预设与区间、包含已归档、排序、共 N 个、有待确认变更、里程碑分段与任务计数、累计与本月投入、空状态 | 列表查询 | `listGoals` | `GoalListVO` | 已覆盖 |
| 两页 | 加载中、服务不可用、无结果 | 前端状态 | — | — | 不需要接口 |

## rules（决策区与待确认变更区）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| rules | 决策分组（待处理、已确认、跳过）与计数、问题、结论、关联对象（目标、规则）、依赖决策、更新时间 | 决策读取 | `listDecisions` | `DecisionListVO` | 已覆盖 |
| rules | 规则的待确认变更：前后范围、影响、AI 说明、重新校验、拒绝、确认执行 | 提议与动作 | 确认、拒绝、重新校验；规则类字段块由 ticket 50 追加 | `PendingChangeVO` | 已覆盖；规则字段块见 [schedule-rule-repetition.md](schedule-rule-repetition.md)「rules」待确认变更行 |
| 全局 | 导航「目标」「任务」「规则与决策」待确认数量 | 计数 | `getAppShell` | `AppShellVO` | 已覆盖；「任务」徽标为设计缺口 G11，「规则与决策」徽标口径为 G36，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |

## ticket 15 Comments 继承条目的落实

| 条目 | 落实 | 状态 |
|---|---|---|
| 02：MCP 只能创建与查询提议，没有确认工具；`VERSION_CONFLICT`、`PENDING_CHANGE_EXISTS`、`NOT_INITIALIZED`；Web 直接操作与确认复用同一校验与事务 | 确认、拒绝、重新校验只限 Web；`Problem.existingPendingChangeId`；Web 直接执行与确认共用同一 `PendingChangeExecutor`（第二轮 Q24） | 已落实 |
| 05 Q4、Q8、Q10、Q11、Q14、Q15：MCP 写入权限表；重大操作走提议；阶段切换在一个事务内、确认时重新校验证明与被引用任务的完成状态；「已开始」与「可排程」由后端派生；永久删除返回阻断项 | 各 operation 的 `security` 与 `x-mcp-tool`；`switchPhase` 与确认；`TaskDetailVO.started`、`schedulability`；`DELETION_BLOCKED` 与预览阻断项 | 已落实 |
| 05 Q16–Q20：历史归属更正两个入口；「依赖已取消」；阶段切换只在目标进行中时可确认；已取消目标的下级只读；目标删除预览列出删除范围与解除归属 | 共用的 `correctTaskAttributionHistory`；`predecessors.cancelled`；`GOAL_STATUS_CONFLICT`；`GoalDeletionPreviewVO` | 已落实 |
| 06 Q20：删除目标时，失去最后一个目标的规则自动停用，纳入预览 | `GoalDeletionPreviewVO` 的「将停用的规则」 | 已落实 |
| 14：ID 为字符串；`baseVersion` 与幂等键；同键不同请求返回 422、资源已删除返回 410；目标删除预览含作废时段造成的阻断；提议的载荷与预览只存标识；图结构错误明确返回；自由文本残留 | 通用约定；阻断项中的执行投入含作废时段；`PreviewRefVO`（第二轮 Q25）；`GRAPH_INVALID`；`residualTextMatches` 计入预览依据 | 已落实 |
| 07：Web 专属操作拒绝 MCP 令牌；永久删除报告快照残留 | 渠道列；快照残留由 ticket 52 决定 | 部分他模块 |
| ticket 34 第 11 条、ticket 35 第 10 条：列表筛选、排序、行字段、去重总数、`status` 缺省与 `all` | 列表参数（第二轮 Q19） | 已落实 |

## 设计缺口（交 [契约对账与冻结](../../issues/20-contract-freeze.md)）

契约照业务规则提供，不据画板收窄：

1. goal-detail：暂停目标、恢复目标，以及里程碑暂停、恢复、取消，缺少「预览 → 确认」弹窗（02 Q11）。
2. goal-detail：成果证明缺少撤回入口（第一轮 Q13）。
3. goal-detail：阶段与里程碑缺少永久删除入口（05 Q14.3、`schema.md` 4.8）。
4. task-detail：初次对账缺少以任务为主目标对象的待确认变更审核卡片；Shell/TopBar 缺少「任务」待确认数量徽标；task-list 行内缺少「有待确认变更」标记（第一轮 Q9）。审核入口和徽标见 [设计缺口补画](../../issues/54-design-gap-fill.md)，卡片的更正范围见 [冻结契约变更：设计缺口补画提出的修订](../../issues/55-contract-change-from-gap-fill.md)。
5. task-detail：执行历史缺少「加载更多」（第一轮 Q14、第二轮 Q20）。
6. 前端须按 `PendingChangeVO.status` 显示确认结果，200 也可能是 `INVALIDATED`，不得统一提示「确认成功」（第二轮 Q16）。

## 待对账与后续验证

1. `HistoryEntryVO` 仍是 ticket 51 的占位，`recentHistory` 的字段由 [契约草案：stats 与 audit](../../issues/51-contract-stats-audit.md) 补全。
2. 规则类 `changeType` 与字段块由 [契约草案：schedule、rule 与 repetition](../../issues/50-contract-schedule-rule.md) 追加；复习序列动作复用 `ReviewSequenceVO`。
3. 永久删除的快照残留告知由 [契约草案：setup、settings、snapshot 与 integration](../../issues/52-contract-setup-settings.md) 决定。
4. 实现切片实测：长期任务的执行历史响应大小、查询性能与 MCP 上下文消耗（第二轮 Q20）；真实 Spring 容器的 Bean 依赖无环与跨模块事务回滚（第二轮 Q24）。
