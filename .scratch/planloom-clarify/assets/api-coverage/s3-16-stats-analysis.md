# S3-16 统计周期、分桶、分类与趋势对账

业务依据为 [统计与变更历史](../../issues/51-contract-stats-audit.md) Q1–Q7 及第三轮第 5 条、[统计设计](../../issues/38-stats-design.md) 第 5–7 条、[设计缺口补画](../../issues/54-design-gap-fill.md) G17–G19、[ADR 0001](../../../../docs/adr/0001-business-day-boundary.md)、[ADR 0002](../../../../docs/adr/0002-task-goal-attribution.md) 与 [数据库设计](../../../../docs/design/database/schema.md) 的业务日期、正式计划和时段物化归属。沿用 [OpenAPI](../../../../docs/contracts/openapi.yaml) 的 `getStats` 与 `get_stats`。

OpenPencil CLI 实查 `stats` 页的默认 1440（`0:112357`）及 1366（`0:112788`）、1366 全高（`0:113214`）、日（`0:113640`）、周（`0:113999`）、活动类别（`0:114403`）、空状态（`0:116749`）、已选目标（`0:116969`）、共享投入（`0:117587`）。默认卡片节点包含 `Breakdown`（`0:4833`）、`Trend`（`0:4878`）、`Donut`（`0:4839`）、`Composition`（`0:4870`）。组件来自 Components 页的 `Chart/Legend`（`0:1647`）和 `Chart/Tooltip`（`0:1669`），全高参考取 [当前正式画板的 OpenPencil 导出](../../../planloom-s3-review-stats/visual-references/stats-1366-full.png)。

| 画板区域或交互 | 契约字段 | 实现与取证 |
|---|---|---|
| 周期切换、当前周期标记、周一开始 | `range`、`currentBusinessDate` | 完整性与有无记录独立。当前周期截至当前业务日期且计入当天整日正式计划；其后的计划不会进入预计投入与差值。 |
| 日视图四小时横轴、记录摘要 | `buckets[].startAt/endAt`、`recordedBucketCount` | 按真实业务日起点和当地钟面推进；过渡日最后一桶截断在实际终点。跨桶、跨业务日的时段整条归入开始桶，日视图摘要显示有记录的四小时时段数。 |
| 分类投入图例、环形图、构成 | `breakdown.items`、`breakdown.totalActualSeconds`、`overlapSeconds` | 分类卡独立于选中范围。环形图根据各分类原始整数秒绘图，图例使用 `shareBasisPoints` 四舍五入到 0.1%。去重总量用于中心和计划内外条。只在共享目标事实使重复时长大于 0 时提示。活动类别没有未归类项。 |
| 趋势和完整周期均值 | `trend.points[].complete`、`actualSeconds`、`plannedMinutes`、`completeAverageSeconds`、`peak` | 月、周、日窗口为 6、8、14 个点。只用完整且有有效执行记录的周期计算均值。实际或预计缺失形成断点。预计为 0 时保留零值点，悬停区分 0 与 null。Web 目标筛选纳入全部状态及已归档目标。当前不完整周期在绘图区高亮，辅以说明和悬停标记。 |
| 归档和停用、归属更正 | `filter.ref`、`breakdown.items[].category`、`buckets` | 归档目标、停用标签仍解析，计划预计读取开始时的目标历史。真实归属更正只改物化实际归属，去重后的总量保持一致。 |

全部证据来自打包 JAR 与真实 SQLite，见 `web/tests/expected/stats-analysis-*.json`。业务规则、设计文件和契约均沿用原文。
