# 06: 作息、规则与复习

Type: grilling
Status: open
Blocked by: None

## Question

作息「唯一一份」与「每天不同配置」、F04 日期例外与 F06 指定日期规则如何分工（疑点 11）；复习间隔由谁在哪里调整，复习轮次与实际完成日期由 Web 执行记录推导还是由 MCP 写入，复习在日计划中的表现方式（疑点 9）。见 [requirements-inventory.md](../assets/requirements-inventory.md) §4.3、§7。

[核心页面效果图](16-core-page-visuals.md) 只等待其中直接影响 `day-plan` 的部分：复习内容在日计划中的表现方式、作息时段是否在日计划中显示及相关交互；复习算法等底层细节不阻塞效果图。复习任务与计划项不是天然互斥的概念，数据关系由本 ticket 与数据库设计决定。复习间隔的配置入口若落在作息页 `/schedule`，以 [sitemap.md](../assets/sitemap.md) 的页面归属为准。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q4：复习达标只能由用户在 Web 确认，MCP 不写达标结果；复习计划项须区分「执行完成」与「复习达标」。本 ticket 决定轮次推导与达标标准。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q1、Q15：作息轴与时间轴按实际日界展示（默认 04:00 至次日 04:00，不写死）；`/schedule` 只读显示日界标记，修改入口在 `/settings`。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q9：计划外活动的字段与记录规则已定，生活活动是否纳入执行记录（F04 L210）由本 ticket 决定。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q3.3、Q12、Q11：任务完成确认可在 Web 撤销（恢复待办），撤销对复习轮次与已排复习的影响由本 ticket 决定；已完成任务的完成标准与执行详情锁定，复习依据其完成时的范围；规则停用与恢复属于重大操作，经 MCP 发起时走待确认变更。
