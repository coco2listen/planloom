# 38: stats 设计

Type: task
Status: open
Blocked by: 37

## Question

HITL：设计 `stats`（`/stats`），按 map Notes「页面设计 ticket」执行。本页首次引入图表组件，前端用 Recharts 3（[技术选型确认](13-tech-selection.md) 第一轮 Q6）。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `stats` 行，按日、周、月以及目标或活动类别统计投入，并与预计对比。
2. 口径：[执行记录与复盘口径](04-execution-and-review.md) Q12、Q13，区分计划预计时长、计划内实际投入、计划外实际投入与总实际投入；Q19，周期按业务日期划分，周从周一开始，包含当前业务日期的周期标「不完整」，存在未结束计时时提示有尚未计入的执行时段。
3. 归属：[目标与任务模型及可改字段](05-goal-task-model.md) Q9（按执行时段发生时的目标归属统计）、Q16（历史归属更正后重新计算）。
