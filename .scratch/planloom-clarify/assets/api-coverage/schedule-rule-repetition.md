# schedule、rule、repetition 契约覆盖对照

> 部分已被取代（2026-11-21）：作息相关行已由 [ADR 0016](../../../../docs/adr/0016-schedule-base-template.md) 取代，见 [加减法讨论](../../../planloom-trim/issues/01-trim-grilling.md)。

[契约草案：schedule、rule 与 repetition](../../issues/50-contract-schedule-rule.md) 的产出（第二轮 2026-11-18 用户确认）。operation 与字段以 [docs/contracts/openapi.yaml](../../../../docs/contracts/openapi.yaml) 为准：本模块 31 个 operation、9 个 MCP 工具。

## 对账依据

- 画板：用 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig`：
  - schedule 19 张；
  - rules 16 张（规则区与待确认变更区；决策区见 [goal-task-pendingchange-decision.md](goal-task-pendingchange-decision.md)）；
  - 复习达标入口所在的 day-plan、day-review、task-detail 画板，沿用 ticket 48、49 的读取结果。
- 页面 ticket 的完整 Answer：ticket 36、37、33；业务规则：ticket 02、05、06；数据库：`schema.md`。

覆盖状态的口径与 [dayplan-execution-dayreview.md](dayplan-execution-dayreview.md) 相同。

## schedule（19 张）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| schedule | 页头说明、生效条（当前版本起始日、日界只读、默认下一业务日生效）、「已保存」 | 当前与待生效版本、日界 | `getSchedulePage` | `SchedulePageVO.currentVersion`、`pendingVersion`、`dayBoundary` | 已覆盖 |
| schedule | 周模板：七日标签、有效作息色带（含前一日跨日承接）、时段表、覆盖状态、添加时段 | 编辑基准模板、覆盖结果 | `getSchedulePage` | `WeekTemplateVO` | 已覆盖 |
| schedule | 复制到其他星期 | 只改编辑态 | — | — | 不需要接口（随保存提交） |
| schedule | 未保存修改、保存生效预览（生效日期、本次修改、首次生效日、预算变化）、保存失败与重试 | 预览与保存 | `previewWeekTemplate`、`saveWeekTemplate` | `WeekTemplatePreviewVO`、`SaveWeekTemplateDTO` | 已覆盖 |
| schedule | 周模板缺口「12:00–13:00 未覆盖」 | 覆盖校验 | `previewWeekTemplate`、`saveWeekTemplate` | `Problem.coverageIssues` | 已覆盖 |
| schedule | 未配置：示例模板、「保存并启用」、预算 0、例外空状态与「配置周模板后才能新建」 | 示例与未配置状态 | `getSchedulePage`、`saveWeekTemplate` | `exampleTemplate`、`exampleUnavailableReason`、`blockedActions`、`BudgetVO.allocatableMinutes` | 已覆盖 |
| schedule | 可分配预算（按日期选择、按标签、固定占用不计入） | 有效作息与预算 | `getSchedulePage?date=` | `EffectiveScheduleDayVO.budget` | 已覆盖 |
| schedule | 作息例外列表（接下来、已过期只读）、新建（选日期、复制有效作息）、编辑整日时段、恢复周模板、删除 | 例外读写；预填 | `getSchedulePage`、`getEffectiveSchedule`、`createScheduleException`、`updateScheduleException`、`deleteScheduleException` | `ScheduleExceptionVO` | 已覆盖 |
| schedule | 「该日期已有例外时打开原例外」 | 冲突细节 | `createScheduleException` | `Problem.existingScheduleExceptionId` | 已覆盖 |
| schedule | 活动标签表、新建（类别、颜色、纳入计划）、改名换色、纳入计划开关 | 标签读写 | `getSchedulePage`、`createActivityTag`、`updateActivityTag` | `ActivityTagVO` | 已覆盖 |
| schedule | 停用标签被引用时的弹窗与「去调整周模板」 | 停用与引用清单 | `disableActivityTag` | `Problem.activityTagReferences` | 已覆盖 |
| schedule | 恢复启用已停用标签 | 恢复 | `enableActivityTag` | `ActivityTagVO` | 已覆盖；设计缺口 G15，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| schedule | 专注与休息、研究建议开关（含「未配置」画板） | 读取与保存当前设置 | `getSchedulePage`、`updateScheduleSettings` | `SchedulePageVO.settings`、`ScheduleSettingsVO` | 已覆盖 |
| schedule | 复习默认间隔、部分保存结果（0:98490） | 设置 | `getSchedulePage`、`updateRepetitionSettings` | `RepetitionSettingsVO`、`Problem.versionConflict` | 真实 HTTP 与 Playwright 证据见 [S2 工单 10](../../../planloom-s2-goals-tasks-rules/issues/10-repetition-defaults-on-schedule-page.md#comments) |
| schedule | 同字段冲突「其他修改已保存 · 默认专注时长待解决」 | 按对象分别保存 | `saveWeekTemplate`、`updateScheduleSettings`、`updateRepetitionSettings` | `VersionConflict` | 已覆盖 |
| schedule | 配置历史（生效版本、例外数量、查看） | 历史与版本快照 | `listScheduleVersions`、`getScheduleVersion` | `WeekTemplateVersionSummaryVO`、`WeekTemplateVO` | 已覆盖 |
| schedule | 加载中、服务不可用 | 前端状态 | — | — | 不需要接口 |

### 明日规划的作息设置读取（契约 1.2.0）

| 用户可见行为 | 所需数据 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| `schedule / 1440×900` 与 `schedule / 变体 / 未配置` 均展示三项设置。Plan Tomorrow 用同一组已保存设置安排专注与休息，并按开关决定是否提出研究建议 | 每次查询读取当前全局设置，连同所请求日期的有效作息与预算一起返回 | `getEffectiveSchedule`（`get_effective_schedule`） | `EffectiveScheduleVO.focusMinutes`、`restMinutes`、`researchAdviceEnabled`、`days` | 契约已覆盖。定向 MCP 与两条 Skill 场景交实现验收 |
| `day-draft / 变体 / 作息未配置` 提示先配置作息后才能发布。Plan Tomorrow 停止具体排程和草稿保存 | 各业务日期的作息配置状态及预算。`null` 表示未配置，`0` 表示已配置的零预算 | `getEffectiveSchedule` | `EffectiveScheduleDayVO.configured`、`budget.allocatableMinutes` | 已覆盖 |

画板与 Components 的 `Switch` 状态经 OpenPencil CLI 从 [`planloom.fig`](../../../../docs/design/frontend/planloom.fig) 核对。读写权限与画板现有交互一致。评估快照范围见 [冻结契约变更：明日规划读取作息设置](../../issues/56-contract-schedule-planning-settings.md)。

## rules（规则区与待确认变更区）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| rules | 规则卡片：状态（生效中、已过期、已停用及两种原因）、正文、适用范围（目标、日期、全局/长期/临时）、「更新于 … · 来源」 | 规则列表 | `listRules` | `RuleVO`、`RuleScopeVO` | 已覆盖 |
| rules | 计数「6 条生效中 · 1 条已过期 · 2 条已停用」、显示已停用开关 | 计数与筛选 | `listRules?includeDisabled=` | `RuleListVO.statusCounts` | 已覆盖 |
| rules | 编辑正文、校验错误、保存失败、同字段冲突 | 正文修改 | `updateRuleText` | `UpdateRuleTextDTO`、`VersionConflict` | 已覆盖 |
| rules | 调整适用范围（目标多选、日期、影响预览、校验错误） | 预览与执行 | `previewRuleScopeChange`、`changeRuleScope`、`listGoals` | `RuleScopePreviewVO` | 已覆盖 |
| rules | 「变体 / 无待确认提议」：规则卡不显示提议区与「有待确认提议」徽标，导航「规则与决策」徽标隐藏 | 无提议状态 | `listRules`、`getAppShell` | `RuleVO.pendingChanges` 与 `RuleListVO.newRuleProposals` 为空，`AppShellVO.pendingRuleChangeCount = 0` | 已覆盖 |
| rules | 停用规则、恢复规则、恢复目标范围已清空的规则（须选目标） | 预览与执行 | `previewRuleDisable`、`disableRule`、`previewRuleEnable`、`enableRule` | `RuleStatusPreviewVO`、`EnableRuleDTO` | 已覆盖 |
| rules | 规则下的待确认变更（适用范围变更、AI 说明、重新校验、拒绝、确认执行） | 提议与动作 | `listRules`；ticket 49 的确认、拒绝、重新校验 | `RuleVO.pendingChanges`、`PendingChangeVO.ruleScopeChange` | 已覆盖 |
| rules | 新规则提议（`RULE_CREATE`）的审核 | 提议与动作 | `listRules`；ticket 49 的确认、拒绝、重新校验 | `RuleListVO.newRuleProposals` | 已覆盖；设计缺口 G14，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| rules | 变更历史浮层 | 历史 | `listEntityHistory` | `HistoryEntryVO` | 已覆盖，见 [stats-audit.md](stats-audit.md)「变更历史」rules 行 |
| 全局 | 导航「规则与决策」待确认数量 | 计数 | `getAppShell` | `AppShellVO.pendingRuleChangeCount` | 已覆盖 |

## 复习达标与复习序列（day-plan、day-review、task-detail）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| day-plan、day-review | 确认复习达标（同轮多个计划项只确认一次）、撤销达标 | 达标动作 | `confirmReviewPass`、`undoReviewPass` | `ConfirmReviewPassDTO`、`ReviewSequenceVO` | 已覆盖 |
| day-review | 补确认被拒绝：早于到期日、颠倒轮次顺序、同轮已达标 | 错误码 | `confirmReviewPass` | `REVIEW_NOT_DUE`、`REVIEW_ROUND_ORDER`、`REVIEW_ROUND_ALREADY_PASSED` | 已覆盖 |
| day-plan | 新增复习计划项、计划外活动标记为复习（序列与轮次） | 到期轮次 | `listDueReviewRounds` | `DueReviewRoundVO` | 已覆盖 |
| task-detail | 复习序列：暂停、恢复、调整剩余间隔，已结束、已作废 | 序列动作 | `pauseReviewSequence`、`resumeReviewSequence`、`updateReviewSequenceIntervals` | `ReviewSequenceVO` | 已覆盖 |

## ticket 15 Comments 继承条目的落实

| 条目 | 落实 | 状态 |
|---|---|---|
| 06 Q4、Q9、Q11、Q25、Q30：MCP 只读有效作息、预算、规则与复习派生值，不提供作息、间隔、序列状态与达标的写入工具 | 作息、标签、复习写入只限 Web；MCP 只有 `get_effective_schedule`、`list_activity_tags`、`list_rules`、`list_due_review_rounds` 四个读取工具，加规则的写入工具 | 已落实 |
| 06 Q14、Q31：区分作息未配置与零预算 | `BudgetVO.allocatableMinutes` 为 null 与 0 区分；`configured`；`SCHEDULE_NOT_CONFIGURED` | 已落实 |
| 06 Q20、Q21、Q23、Q24、Q27、Q28：达标幂等、按轮唯一、轮次顺序与到期日校验、承载记录引用 | `confirmReviewPass` 的错误码与幂等说明；`undoReviewPass` 只撤销最近一次 | 已落实 |
| 14：作息例外锚定与显式偏移 | `ExceptionSlotDTO` 的 null 锚定与 `LocalDateTimeDTO.offsetMinutes` | 已落实 |
| 日界与时区变更预览列出作息例外 | ticket 52 | 他模块 |

## 设计缺口（交 [契约对账与冻结](../../issues/20-contract-freeze.md)）

1. rules 页缺少新规则提议（`RULE_CREATE`）的审核区。
2. schedule 页缺少已停用活动标签的恢复启用入口。
3. 前端须按对象分别记录作息页三项保存的结果，允许部分成功。

## 待对账与后续验证

1. 规则变更历史的 `HistoryEntryVO` 由 [契约草案：stats 与 audit](../../issues/51-contract-stats-audit.md) 补全。
2. 实现切片实测：覆盖校验在日界与 DST 下的结果；31 天有效作息的计算耗时；`confirmReviewPass` 的并发与幂等；`TaskCompletionParticipant` 在 task 事务内开启和作废序列。
