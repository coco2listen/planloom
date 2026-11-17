# 37: rules 设计

Type: task
Status: open
Blocked by: 36

## Question

HITL：设计 `rules`（`/rules`），按 map Notes「页面设计 ticket」执行。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `rules` 行，分为规则区与只读决策区（已确认、跳过、待处理）；数据来自已有业务数据，不维护另一套事实。
2. Web 可改范围：[用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q7、Q11，可以修改正文、调整适用范围、停用与恢复；不能新建、不能永久删除；决策区只读。
3. 待确认提议：02 Q14，就地显示规则适用范围的提议，主导航「规则与决策」徽标数量与之对应；审核交互沿用 goal-detail 的待确认变更区。
4. 适用范围：[作息、规则与复习](06-schedule-rules-review.md) Q5、Q6、Q26，以目标集合 × 业务日期区间为范围，显示派生的「已过期」；规则冲突交给用户裁决。
