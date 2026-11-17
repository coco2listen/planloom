# 36: schedule 设计

Type: task
Status: open
Blocked by: 35

## Question

HITL：设计 `schedule`（`/schedule`），按 map Notes「页面设计 ticket」执行。本页内容多，默认页面若一个会话做不完，按页面分区拆出后续 ticket。

构建与检查（用户决定，适用于本 ticket 全程；工具见 [构建与检查提速](43-build-speedup.md)）：

1. 迭代时不从零重建 `planloom.fig`：用 `build.mjs --pages <本页>`（覆盖层加宿主页）把 Components 与本页构建到草稿目录的临时文件，评审图从临时文件导出；`check-text`、`check-overlaps` 只跑改动过的画板。
2. 改动波及共享模块（`components.mjs`、`page.mjs`、`day-plan.mjs` 等）时，迭代构建加入受影响的页面，一并回查这些页面的已确认画板。
3. 定稿前只做一次完整重建并写入 `docs/design/frontend/planloom.fig`：已确认画板的生成 JSX 与 RGBA 逐像素回查、`exports/` 默认导出图回查，全量 `check-text`、`lint`（与基线逐项比对）、`analyze`，以及本页 `check-overlaps`。

设计依据（[作息、规则与复习](06-schedule-rules-review.md)）：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `schedule` 行；跨午夜作息归属 F04。
2. 周模板（七天）与作息例外：Q1–Q3、Q18（作息例外管时段本身，按本地时刻定义）。
3. 未配置状态：Q14，以及示例模板（保存后才生效）；Q31（未配置时的保存与发布）。
4. 活动标签：Q16、Q26，分任务类与生活类，含固定占用、「纳入计划与记录」开关与停用。自定义活动标签的颜色分配由本 ticket 决定（ticket 26 留待本页），预置十类配色见令牌 `color/label-*`。
5. 全局专注与休息时长 Q15；复习默认间隔 Q10、Q11；研究建议开关 Q13。
6. 修改生效：Q17，默认从下一个业务日起生效，显示修改生效日期与受影响预算的预览。
7. 只在 Web 修改，MCP 只读：Q4。
