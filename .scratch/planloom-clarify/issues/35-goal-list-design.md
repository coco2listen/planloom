# 35: goal-list 设计

Type: task
Status: open
Blocked by: 34

## Question

HITL：设计 `goal-list`（`/goals`），按 map Notes「页面设计 ticket」执行，复用 [task-list 设计](34-task-list-design.md) 的列表与筛选组件。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `goal-list` 行，浏览和筛选目标及其状态。
2. [目标与任务模型及可改字段](05-goal-task-model.md) Q4（目标状态模型）、Q14（支持归档筛选）。
3. [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q14：标记存在待确认提议的目标（05 Q11.9 示例：AI 经 MCP 恢复已暂停的「数据库专项」，该目标显示提议标记）；主导航「目标」徽标数量与之对应。

本 ticket 须决定：列表中的进度表达。goal-detail 不显示整体百分比（[核心页面效果图](16-core-page-visuals.md)），是否同样适用于列表由本 ticket 决定。
