# S3-15 统计核心与主图对账

- 业务规则来自 [统计与变更历史](../../issues/51-contract-stats-audit.md) Q1–Q8、Q23 和 [统计设计](../../issues/38-stats-design.md)。[ADR 0001](../../../../docs/adr/0001-business-day-boundary.md) 以所在业务日和本地边界确定统计日期。[ADR 0002](../../../../docs/adr/0002-task-goal-attribution.md) 确定实际时段的物化归属及更正语义。[数据库设计](../../../../docs/design/database/schema.md) 规定正式版本、计划项、目标历史归属和时段物化归属的来源。
- OpenPencil CLI 实查正式 `stats` 画板：1440 × 900（`0:4572`）、1366 × 768（`0:5003`）、日（`0:5855`）、周（`0:6214`）、活动类别（`0:6618`）、日期选择（`0:7067`）、图表悬停（`0:7617`）、范围筛选（`0:8050`）、空状态（`0:8964`）、已选目标（`0:9184`）、有计划尚无执行（`0:9495`）。Components 页使用 `Chart/Legend`（`0:1647`）和 `Chart/Tooltip`（`0:1669`）。
- [OpenAPI](../../../../docs/contracts/openapi.yaml) 的 `getStats` 与 `get_stats` 共用 `Result<StatsVO>`。非法枚举、日期、筛选语法分别按契约返回 400。存在的归档目标和停用标签可筛选，未知或类型不符的合法 ID 返回 422。

| 画板区域或交互 | 契约字段 | 实现与取证 |
|---|---|---|
| 日／周／月、日期、目标／活动类别与筛选菜单 | `period`、`anchor`、`dimension`、`filter`、`currentBusinessDate`、`range` | 初始查询使用服务端返回的锚点和默认值。过去周期读取整段，当前周期截至当前业务日期。对象名回显使用当前引用。 |
| 预计计划时长与预计差值 | `measures.plannedMinutes`、`measures.plannedDeltaSeconds` | 对日期取最后正式版本，同一计划项按开始时刻有效的目标归属筛选。正式版本缺失时返回空值并以「—」呈现，已有正式版本且范围内无匹配项时为 0。 |
| 计划内／外实际与总实际 | `measures.plannedActualSeconds`、`unplannedActualSeconds`、`totalActualSeconds`、`recordedSegmentCount` | 只纳入未作废、已结束的时段，按时段身份保留同耗时的不同行，且多条物化归属不会复制时段。计入修正后的事实。 |
| 主图及相关读数 | `buckets`、`recordedBucketCount`、`peakBucket`、`measures.recordedDailyAverageSeconds` | 按绘图区粒度分桶，保留空值和真实零值，过去和今天的桶按契约判断完整性。堆叠显示实际投入，折线显示正式计划预计量，虚线显示已记录桶均值。 |
| 正在计时提示 | `runningSegment` | 全部查询条件下显示同一未结束时段的开始时间，聚合保持只计已结束的时段。 |
| 分类投入、趋势载荷 | `breakdown`、`trend` | 提供契约需要的字段给 16 号消费者。分类投入覆盖整维度，趋势沿用选中筛选。对应图表、明细和边界专项验收在 16 号实施。 |

实际时段按毫秒聚合再换算整数秒，均值和百分比由原始毫秒计算。Recharts 负责主图渲染，令牌与组件样式来自现有 Web 和正式画板。已登记的业务规则、设计文件和契约均沿用原文。
