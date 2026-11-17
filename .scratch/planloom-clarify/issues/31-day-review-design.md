# 31: day-review 设计

Type: task
Status: open
Blocked by: 18

## Question

HITL：设计 `day-review`（`/day/:date/review`），按 map Notes「页面设计 ticket」执行。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `day-review` 行。可复用 day-plan 的日期工具栏、计划项行、Exec/Status 与 Status/Save（[day-plan 设计](26-day-plan-design.md)、[day-plan 状态变体](28-day-plan-state-variants.md)）。
2. 复盘确认：[执行记录与复盘口径](04-execution-and-review.md) Q10、Q11、Q26。只有未确认与已确认两态，按钮文案为「确认今日复盘」（今天）或「确认该日复盘」（过去日期），未来日期不可复盘；确认后仍可补录与修正，并显示「复盘确认后有更新」；没有正式计划的日期可以只针对计划外活动复盘。
3. 未结束计时：04 Q14.2，该日 `day-review` 显著提醒未结束计时和仍为进行中的计划项。
4. 执行事实核对与修正：04 Q5–Q7、Q15–Q18、Q20–Q24（执行时段补录与作废、计划外活动、估计进度、快捷反馈、处置意愿）；当日预计与实际对比口径：04 Q12、Q13。
5. 复习达标：[作息、规则与复习](06-schedule-rules-review.md) Q24、Q27、Q28。复习计划项的补确认已在 day-plan 定稿（ticket 28 第 4、9 项）。
6. 同字段冲突：[用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q3，表现沿用 day-plan（`Status/Save` Conflict）。

本 ticket 须决定：

1. `day-review` 与 day-plan 的版面关系：沿用三栏，还是改为核对清单式版面。
2. 06 Q24「关联原任务并标记为复习的计划外活动」的复习达标确认入口放在 `day-review` 还是 day-plan 的计划外活动详情。若放在 day-plan，须作为 day-plan 的增补变体，交用户确认。
