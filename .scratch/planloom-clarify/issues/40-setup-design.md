# 40: setup 设计

Type: task
Status: open
Blocked by: 39

## Question

HITL：设计全屏初始化引导 `setup`（`/setup`，不显示主导航），按 map Notes「页面设计 ticket」执行。

构建与检查（用户决定，适用于本 ticket 全程；工具见 [构建与检查提速](43-build-speedup.md)）：

1. 迭代时不从零重建 `planloom.fig`：用 `build.mjs --pages <本页>`（覆盖层加宿主页）把 Components 与本页构建到草稿目录的临时文件，评审图从临时文件导出；`check-text`、`check-overlaps` 只跑改动过的画板。
2. 改动波及共享模块（`components.mjs`、`page.mjs`、`day-plan.mjs` 等）时，迭代构建加入受影响的页面，一并回查这些页面的已确认画板。
3. 定稿前只做一次完整重建并写入 `docs/design/frontend/planloom.fig`：已确认画板的生成 JSX 与 RGBA 逐像素回查、`exports/` 默认导出图回查，全量 `check-text`、`lint`（与基线逐项比对）、`analyze`，以及本页 `check-overlaps`。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `setup` 行，包括首次初始化、识别并接续既有数据、初始化中断后继续；提供默认数据路径并允许修改。
2. 数据安全：[用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q8。三种目录状态（空或不存在、已是合法规划空间、非空且不是规划空间）对应三种结果；不覆盖、不清空、不合并已有数据；「确认创建」即为确认依据。
3. 路径与运行：[技术选型确认](13-tech-selection.md) 第一轮 Q4（默认建议 `~/Planloom`，不放在 `~/Documents`、`~/Desktop` 或 iCloud）；`/setup` 完成后无需重启即可使用（[MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md)）。
4. 初始化建立的初始值：业务时区取本机时区（[日计划生命周期](03-daily-plan-lifecycle.md) Q2），日界默认 04:00（03 Q1），作息为「未配置」（[作息、规则与复习](06-schedule-rules-review.md) Q14）。这些值是否在引导中展示或允许修改，由本 ticket 决定。
5. 本 ticket 须决定：初始化进行中与失败时的页面表现（依据中没有写明）。
