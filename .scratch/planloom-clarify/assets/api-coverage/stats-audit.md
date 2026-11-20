# stats、audit 契约覆盖对照

[契约草案：stats 与 audit](../../issues/51-contract-stats-audit.md) 的产出（第二轮 2026-11-19 用户确认）。operation 与字段以 [docs/contracts/openapi.yaml](../../../../docs/contracts/openapi.yaml) 为准：本模块 2 个 operation（`getStats`、`listEntityHistory`）、2 个 MCP 工具（`get_stats`、`list_entity_history`）。

## 对账依据

- 画板：用 OpenPencil CLI（`openpencil eval`）读取 `docs/design/frontend/planloom.fig` 全部 246 张画板的文字：
  - stats 12 张；
  - 含变更历史的画板：goal-detail 20 张（含「变更历史浮层」）、task-detail 18 张、rules 16 张（含「变更历史」浮层与规则卡「更新于 · 来源」）。
- 页面 ticket 的完整 Answer：ticket 38（stats）、16/17（goal-detail）、33（task-detail）、37（rules）；业务规则：ticket 04、05、02；需求原文 F79、F81、F86；数据库：`schema.md` §4.3、§4.6、§4.8、§4.11 与 audit 表。

覆盖状态的口径与 [dayplan-execution-dayreview.md](dayplan-execution-dayreview.md) 相同。

## stats（12 张）

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| stats | 周期分段（日/周/月）、‹ ›、今天、日期胶囊与日期选择浮层页脚「11月1日–11月30日 · 截至 11月16日」 | 周期起止、截至日期、当前业务日期 | `getStats` | `StatsVO.range`、`currentBusinessDate` | 已覆盖（日期切换由前端计算 `anchor`） |
| stats | 状态圆点「不完整 / 已结束」 | 周期完整性（只看日期，与有无记录或计划无关）；不完整周期照常给出预计差值，实际与预计同取周期起点至当前业务日期，当前业务日期计整日计划 | `getStats` | `StatsRangeVO.complete`、`StatsMeasuresVO.plannedDeltaSeconds`、`StatsTrendPointVO.complete` | 已覆盖（第三轮） |
| stats | 统计维度（按目标 / 按活动类别） | 维度参数 | `getStats?dimension=` | `StatsVO.dimension` | 已覆盖 |
| stats | 范围筛选（全部目标 / 各目标 / 未归属；全部类别 / 各类别）与浮层选项 | 筛选参数与回显；选项取分类投入的整维度列表 | `getStats?filter=` | `StatsFilterVO`、`StatsBreakdownVO.items` | 已覆盖 |
| stats | 四项 KPI 与辅助文字（计划内 · 计划外拆分、比预计少 9 小时 50 分） | 四项口径、计划内与预计差值 | `getStats` | `StatsMeasuresVO` | 已覆盖 |
| stats | 未结束计时提示 | 当前周期内的运行中计时 | `getStats` | `StatsVO.runningSegment` | 已覆盖 |
| stats | 主图：按天（日视图 4 小时分桶）堆叠柱、预计虚线、未来日期空白、周末底色 | 分桶序列 | `getStats` | `StatsBucketVO[]` | 已覆盖（周末由前端按日期判断） |
| stats | 主图摘要：有记录 N 天、最高、计划内占比、记录日均 | 派生指标 | `getStats` | `StatsMeasuresVO.recordedDateCount`、`recordedDailyAverageSeconds`、`plannedActualShareBasisPoints`，`StatsVO.peakBucket` | 已覆盖；设计缺口 G18，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| stats | 图表悬停（预计 / 计划内 / 计划外 / 合计） | 单个分桶 | `getStats` | `StatsBucketVO` | 已覆盖 |
| stats | 分类投入：环形、中心总量、图例（数值与占比）、计划内 / 计划外构成条 | 整维度分类与构成 | `getStats` | `StatsBreakdownVO` | 已覆盖；设计缺口 G19，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| stats | 按活动类别的「未归类」扇区 | — | — | — | 不需要接口：设计错误，每条执行时段都有活动标签，扇区由设计缺口 G17 删除，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| stats | 跨周期趋势（近 6 月 / 8 周 / 14 天）、不完整周期浅底、完整月均 / 周均 / 完整日均、最高 | 趋势序列与派生值 | `getStats` | `StatsTrendVO` | 已覆盖 |
| stats | 页脚口径说明 | 静态文案 | — | — | 不需要接口 |
| stats | 加载中、服务不可用（保留上次数据）、空状态 | 前端状态；空状态由 `recordedSegmentCount = 0` 驱动 | `getStats` | `StatsMeasuresVO.recordedSegmentCount` | 已覆盖 |

## 变更历史

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| goal-detail | 最近两条变更历史（时间 · 渠道、内容） | 同一条流的前 2 条 | `getGoalDetail` | `GoalDetailVO.recentHistory` | 已覆盖 |
| goal-detail | 「查看全部」与变更历史浮层：字段前后值、阶段切换、里程碑达成、提议 · 待确认、「AI 提议，Web 确认」 | 目标复合流 | `listEntityHistory`（`GOAL`） | `HistoryPageVO`、`HistoryEntryVO` | 已覆盖 |
| task-detail | 变更历史（预计耗时前后值、AI 经 MCP 新增子任务）与「查看全部」 | 任务复合流 | `getTaskDetail`、`listEntityHistory`（`TASK`） | `TaskDetailVO.recentHistory`、`HistoryEntryVO` | 已覆盖 |
| rules | 变更历史浮层：创建、修改正文、调整适用范围的前后值，渠道，「当前」版本强调 | 规则流与内容版本标识 | `listEntityHistory`（`RULE`） | `HistoryEntryVO.contentVersion`、`HistoryChangeVO`（`BODY`、`SCOPE`） | 已覆盖；设计缺口 G20，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| rules | 规则卡「更新于 … · 来源」 | 最后一次变更 | `listRules` | `RuleVO.lastChange`、`lastChangeViaProposal` | 已覆盖（ticket 50） |
| rules、goal-detail、task-detail | 服务不可用时变更历史仍可查看 | 前端保留已读数据 | — | — | 不需要接口 |
| schedule、repetition、decision | 无可见变更历史入口 | MCP 与后续页面读取 | `listEntityHistory` | `HistoryEntryVO` | 已覆盖（无画板） |
| goal-detail、task-detail、rules | 永久删除条目（名称为占位）、作息例外普通删除 | 删除元数据 | `listEntityHistory` | `HistoryEntryVO.deletion`、`PreviewRefVO.deleted` | 已覆盖；设计缺口 G21，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| task-detail、goal-detail | 历史归属更正、复习达标确认与撤销的历史 | 业务事实行 | `listEntityHistory`（`TASK`、`GOAL`、`REVIEW_SEQUENCE`） | `FieldValue.attributionCorrection`、`reviewPass` | 已覆盖（无独立画板） |

## 设计缺口（交 [契约对账与冻结](../../issues/20-contract-freeze.md)）

1. stats「按活动类别」画板的「未归类」扇区不应存在；「未归类」与「未归属」不得混用。
2. stats 日视图摘要「有记录 3 天」「记录日均」文案错误。
3. stats 分类投入缺少环形图构成口径说明与 `overlapSeconds > 0` 时的共享投入说明。
4. rules 变更历史浮层未画提议条目；「当前」按 `contentVersion` 显示。
5. 各变更历史未画永久删除条目与作息例外普通删除的区别。

## 引用类型核对（第二轮 Q19）

`HistoryEntryVO.subject`、`HistoryChangeVO.subject` 与 `FieldValue` 中的引用都用 `PreviewRefVO`，类型取 `RefTargetType`。

| 位置 | 允许的 `RefTargetType` |
|---|---|
| 条目与变化的 `subject` | 与 `HistoryEntityType` 同名的类型，加上目标流中的 `PHASE`、`MILESTONE`、`OUTCOME_CONDITION`，任务流中的子任务 `TASK`；单例设置的 `id` 为存储 ID，不是路径中的 `current` |
| `ACTIVITY_TAG` 字段、`SlotValue.activityTag` | `ACTIVITY_TAG` |
| `PARENT`、`DependencyValue.task`、`EvidenceValue.task`、`AttributionCorrectionValue.task` | `TASK` |
| `PHASE`、`RouteValue.phases`、`RoutePrecedenceValue` | `PHASE` |
| `REFERENCED_MILESTONE` | `MILESTONE` |
| `ATTRIBUTIONS`、`RuleScopeValue.goals`、`AttributionCorrectionValue.fromGoal/toGoal` | `GOAL` |
| `DEPENDS_ON` | `DECISION` |
| `LINKS` | `LinkTargetType` 的子集（`GOAL`、`PHASE`、`MILESTONE`、`TASK`、`RULE`），不扩大决策可关联对象 |
| `EvidenceValue.evidence` | `OUTCOME_EVIDENCE` |
| `ReviewPassValue.carrier` | `PLAN_ITEM`、`UNPLANNED_ACTIVITY` |
| `StatsFilterVO.ref`、`StatsCategoryVO.ref` | `GOAL`（目标维度）、`ACTIVITY_TAG`（活动类别维度） |
| 既有预览中的引用（ticket 49） | 原 `LinkTargetType` 的五种，取值不变 |

## 验收用例（第三轮补充）

1. 11 月 16 日查看本月：实际与预计都只取 11-01 至 11-16，11-17 已发布的计划不计入，11-16 计整日计划。
2. 当前周期仍返回 `plannedDeltaSeconds`；趋势中该点 `complete: false`，不计入 `completeAverageSeconds`。
3. 过去完整周期无记录、无正式计划：`complete: true`，预计时长与差值为 null。
4. 非法参数返回 400，不回退默认值；省略全部参数等价于本月、按目标、全部。
5. 删除目标清空规则范围：规则历史的 `DELETE_GOAL` 条目用实际渠道、`deletion` 为 null、`contentVersion` 为 `CURRENT`。
