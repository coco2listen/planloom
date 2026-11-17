# 32: day-versions 设计

Type: task
Status: open
Blocked by: 31, 42, 43, 44

## Question

HITL：设计日计划页的版本历史与比较覆盖层 `day-versions`（宿主 day-plan，入口为日期工具栏的「版本历史」），按 map Notes「页面设计 ticket」执行。

构建与检查（用户决定，适用于本 ticket 全程；工具见 [构建与检查提速](43-build-speedup.md)）：

1. 迭代时不从零重建 `planloom.fig`：用 `build.mjs --pages <本页>`（覆盖层加宿主页）把 Components 与本页构建到草稿目录的临时文件，评审图从临时文件导出；`check-text`、`check-overlaps` 只跑改动过的画板。
2. 改动波及共享模块（`components.mjs`、`page.mjs`、`day-plan.mjs` 等）时，迭代构建加入受影响的页面，一并回查这些页面的已确认画板。
3. 定稿前只做一次完整重建并写入 `docs/design/frontend/planloom.fig`：已确认画板的生成 JSX 与 RGBA 逐像素回查、`exports/` 默认导出图回查，全量 `check-text`、`lint`（与基线逐项比对）、`analyze`，以及本页 `check-overlaps`。

设计依据：

1. 职责：[sitemap.md](../assets/sitemap.md)「覆盖层」，选择版本后比较变更内容、时间与来源；不另建版本页。
2. 版本粒度：[日计划生命周期](03-daily-plan-lifecycle.md) Q9。只有计划层修改产生版本，记录变更字段、前后值、时间与来源；可以按时间分组显示，但不改变实际版本粒度。Q10：过去业务日的计划层已冻结，但仍可查看版本历史（ticket 28 第 4 项）。
3. 可复用：day-draft 的 Diff/Marker 与「类型 · 来源」表达（[day-draft 设计](27-day-draft-design.md)）；goal-detail 的历史抽屉；全局侧边面板规范 Popover/Panel（[OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md)）。

本 ticket 须决定：

1. sitemap 中「侧边抽屉，空间不足时允许更宽的覆盖层」与 ticket 17「侧边面板统一为无遮罩的 Popover/Panel」怎样统一：比较视图是沿用 Popover/Panel，还是需要更宽的覆盖层。
2. 版本比较是与上一版本比较，还是任选两个版本比较。
