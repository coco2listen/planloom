# 33: task-detail 设计

Type: task
Status: open
Blocked by: 32

## Question

HITL：设计 `task-detail`（`/tasks/:id`），按 map Notes「页面设计 ticket」执行。可复用 goal-detail 的版面、属性区、历史抽屉、Dialog/Confirm 与 Popover/Panel（[OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md)）。本页内容多，默认页面若一个会话做不完，按页面分区拆出后续 ticket。

构建与检查（用户决定，适用于本 ticket 全程；工具见 [构建与检查提速](43-build-speedup.md)）：

1. 迭代时不从零重建 `planloom.fig`：用 `build.mjs --pages <本页>`（覆盖层加宿主页）把 Components 与本页构建到草稿目录的临时文件，评审图从临时文件导出；`check-text`、`check-overlaps` 只跑改动过的画板。
2. 改动波及共享模块（`components.mjs`、`page.mjs`、`day-plan.mjs` 等）时，迭代构建加入受影响的页面，一并回查这些页面的已确认画板。
3. 定稿前只做一次完整重建并写入 `docs/design/frontend/planloom.fig`：已确认画板的生成 JSX 与 RGBA 逐像素回查、`exports/` 默认导出图回查，全量 `check-text`、`lint`（与基线逐项比对）、`analyze`，以及本页 `check-overlaps`。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `task-detail` 行（F21/F78：资料、步骤、完成标准、子任务、多日执行历史、复习序列）。
2. 字段与生命周期：[目标与任务模型及可改字段](05-goal-task-model.md) Q3、Q12、Q14、Q15。可改名称、类型、说明、优先级、期限、预计耗时；完成标准与执行详情在已完成后锁定；提供完成确认、撤销完成、暂停、取消、从已取消恢复、归档与永久删除（列出阻断项）；父任务确认完成时列出未完成子任务（Q15.7）；是否可排程由后端判定（Q15），页面只显示结果。永久删除结果中的快照残留警告（[HTML 快照与本地服务](07-snapshot-and-service.md)，见 [其他页面效果图](18-other-page-visuals.md) Comments）。
3. 历史归属更正：05 Q16。入口为「更正历史归属」：选择业务日期区间与「原目标 → 新目标」，预览统计变化后确认。
4. 子任务与依赖：[用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q6（只读显示子任务、依赖与已记录的未满足原因）；05 Q18（依赖区标记「依赖已取消」）。
5. 执行与投入：[执行记录与复盘口径](04-execution-and-review.md) Q4（任务完成确认与计划项执行完成独立）、Q22（按日期显示历次估计进度）、Q12.3（任务预计耗时与累计实际耗时的对比）；显示「本身累计耗时」与「含子任务累计耗时」；05 Q9、Q2（多目标归属与按发生时归属统计）。
6. 复习序列：[作息、规则与复习](06-schedule-rules-review.md) Q11、Q25、Q29、Q30。显示序列状态、各轮完成日期与到期日，提供「暂停复习」「恢复复习」与剩余间隔调整；「需要复习」在任务完成确认后锁定；06 Q22（撤销任务完成确认使复习序列作废）。

本 ticket 须决定：从日计划进入 `task-detail` 的跳转与返回方式（sitemap 标为在设计阶段确定）。
