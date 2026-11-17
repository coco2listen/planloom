# 38: stats 设计

Type: task
Status: open
Blocked by: 37

## Question

HITL：设计 `stats`（`/stats`），按 map Notes「页面设计 ticket」执行。本页首次引入图表组件，前端用 Recharts 3（[技术选型确认](13-tech-selection.md) 第一轮 Q6）。

构建与检查（用户决定，适用于本 ticket 全程；工具见 [构建与检查提速](43-build-speedup.md)）：

1. 迭代时不从零重建 `planloom.fig`：用 `build.mjs --pages <本页>`（覆盖层加宿主页）把 Components 与本页构建到草稿目录的临时文件，评审图从临时文件导出；`check-text`、`check-overlaps` 只跑改动过的画板。
2. 改动波及共享模块（`components.mjs`、`page.mjs`、`day-plan.mjs` 等）时，迭代构建加入受影响的页面，一并回查这些页面的已确认画板。
3. 定稿前只做一次完整重建并写入 `docs/design/frontend/planloom.fig`：已确认画板的生成 JSX 与 RGBA 逐像素回查、`exports/` 默认导出图回查，全量 `check-text`、`lint`（与基线逐项比对）、`analyze`，以及本页 `check-overlaps`。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `stats` 行，按日、周、月以及目标或活动类别统计投入，并与预计对比。
2. 口径：[执行记录与复盘口径](04-execution-and-review.md) Q12、Q13，区分计划预计时长、计划内实际投入、计划外实际投入与总实际投入；Q19，周期按业务日期划分，周从周一开始，包含当前业务日期的周期标「不完整」，存在未结束计时时提示有尚未计入的执行时段。
3. 归属：[目标与任务模型及可改字段](05-goal-task-model.md) Q9（按执行时段发生时的目标归属统计）、Q16（历史归属更正后重新计算）。
