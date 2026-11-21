# S3-11 复盘读取与复盘页对账

- 业务规则来自 [04 执行记录与复盘口径](../../issues/04-execution-and-review.md) Q10–Q14、Q19 与 [48 接口定稿](../../issues/48-contract-dayplan-execution.md)。日期区间和时段按开始时间归属采用 [ADR 0001](../../../../docs/adr/0001-business-day-boundary.md) 与 [数据库设计](../../../../docs/design/database/schema.md) 的 `business_day`、`day_plan`、`plan_version`、`execution_segment`、`unplanned_activity`。
- 界面规则来自 [31 复盘默认页](../../issues/31-day-review-design.md)、[42 复盘状态](../../issues/42-day-review-state-variants.md) 与 [滚动规范](../../../../docs/design/frontend/page-layout.md)。OpenPencil CLI 实查正式画板 `day-review` 默认 1440×900（`0:49543`）、1366×768（`0:49848`）、过去业务日（`0:51693`）、没有正式计划（`0:51980`）。Components 页的状态徽标和执行状态控件随共用详情展示。
- [契约](../../../../docs/contracts/openapi.yaml) 的 `getDayReview` 和 `get_day_review` 共用 `Result<DayReviewVO>`。所选日期的正式计划、执行投影与待核对事项一并在 SQLite 只读事务内读取。

| 画板区域或交互 | 契约字段 | 实现与取证 |
|---|---|---|
| 日期工具栏、正式计划版本、过去日冻结、未来返回日计划 | `day.relation`、`day.planLayerFrozen`、`formalPlan` | 过去日期取已冻结的最后正式版本。未来日期 HTTP 200 返回业务日关系和空事实，路由据 `FUTURE` 跳转。 |
| 待核对提醒 | `pendingChecks`、`runningTimer` | 运行中计时显示开始时刻，同一个计时项不重复显示为「仍为进行中」。其余进行中项目显示最新有效时段或状态，支持页内定位。 |
| 复盘概况 | `DayReviewSummaryVO` | 计划内外读取原始有效已结束时段，先按毫秒汇总再转秒。无计划时 `plannedMinutes=null`、`plannedActualSeconds=0`（契约要求整数）。Web 以 `formalPlan` 区分缺失与有计划的实际值 0。 |
| 计划项/计划外活动、时间轴与右栏 | `items[].item`、`items[].actualMinusPlannedSeconds`、`unplannedActivities` | 双轨共用业务日期的区间坐标，执行时段跨日仍归开始日期。右栏复用 05 的详情组件。 |
| 操作与渠道 | `day.allowedActions`、`items[].item.allowedActions`、`unplannedActivities[].allowedActions` | 复盘不提供计划层编辑或新开计时。MCP 无 Web 专属操作。实际写入后的复盘刷新、修正及确认是 12、13 的验收范围。 |

`DayReviewVO` 没有返回服务器当前时刻字段。Web 的轨道用本机当前绝对时刻映射到 `day.startAt/endAt`，并以服务端的 `day.relation` 判定是否标记当前时刻。浏览器取证固定同一业务时钟及浏览器时钟。未改变契约。
