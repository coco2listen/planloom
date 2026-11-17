# 41: snapshot 设计

Type: task
Status: open
Blocked by: 40

## Question

HITL：设计离线 HTML 只读快照 `snapshot`，按 map Notes「页面设计 ticket」执行。它是本地静态文件，不是 Spring Boot 路由，没有主导航与连接状态。

构建与检查（用户决定，适用于本 ticket 全程；工具见 [构建与检查提速](43-build-speedup.md)）：

1. 迭代时不从零重建 `planloom.fig`：用 `build.mjs --pages <本页>`（覆盖层加宿主页）把 Components 与本页构建到草稿目录的临时文件，评审图从临时文件导出；`check-text`、`check-overlaps` 只跑改动过的画板。
2. 改动波及共享模块（`components.mjs`、`page.mjs`、`day-plan.mjs` 等）时，迭代构建加入受影响的页面，一并回查这些页面的已确认画板。
3. 定稿前只做一次完整重建并写入 `docs/design/frontend/planloom.fig`：已确认画板的生成 JSX 与 RGBA 逐像素回查、`exports/` 默认导出图回查，全量 `check-text`、`lint`（与基线逐项比对）、`analyze`，以及本页 `check-overlaps`。

设计依据（[HTML 快照与本地服务](07-snapshot-and-service.md)）：

1. 内容按 Q2 的闭合清单设计：页头有生成时间与业务时区、生成时的业务日期、可能已过期的提示、通过 `planloom start` 恢复的说明；每个日期分区用显式日期加星期，复盘状态用「已确认」「未确认」；不包含草稿、待确认变更、版本历史、任务详情、目标路线、统计与作息；提示快照是本地可直接阅读的文件，有隐私风险。
2. 范围：Q1，覆盖生成时业务日期之前 6 天、当天，以及之后全部已有正式计划的业务日期；「包含备注与反馈」关闭时不出现备注与反馈。
3. 自包含：Q2.7，不依赖外部网络、CDN、在线字体或远程脚本。字体方案（例如只用系统 PingFang SC）由本 ticket 决定。
4. 日期分区的内容与 day-plan、day-review 一致，可复用它们的计划项与执行状态表达，但快照只读、没有任何操作入口。
