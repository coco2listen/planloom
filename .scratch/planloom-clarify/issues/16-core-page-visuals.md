# 16: 核心页面效果图

Type: task
Status: open
Blocked by: 01, 02, 03, 04, 05, 06, 24

## Question

HITL：为核心页面 `day-plan`、`day-draft`、`goal-detail` 写 ChatGPT 提示词（design/prompts/<page>.md），由用户出图并存为 design/reference/<page>-vN.png，反复调整至用户确认。页面结构、路由、职责与主导航已由 [页面清单与页面关系](01-page-inventory.md) 确定（见 [sitemap.md](../assets/sitemap.md)），本 ticket 不重新讨论。

设计输入（来源为页面清单 ticket）：视觉方向浅色、低饱和、紧凑，优先保证信息层级、对齐和日常操作效率；`day-plan` 在 1440×900 下首屏尽量完整展示 5 个计划项，属优化目标，不得以字号过小、严重压缩内容或损害可读性为代价。仓库当前没有可复用的 FIG 文件或设计规范。

阻塞范围：各阻塞 ticket 只需先解决直接影响三个核心页面布局、内容、操作入口、状态显示及反馈的事项；底层机制可并行。「作息、规则与复习」只需先明确复习内容在日计划中的表现方式、作息时段是否显示及相关交互；组件库与 UI 相关选型由 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md) 决定，本 ticket 不等待其余技术选型。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md)：已定的页面状态包括字段旁同字段冲突二选一（Q3，`day-plan`、`day-draft`）、复习计划项的达标确认控件（Q4，`day-plan`）、AI 取舍理由只读展示（Q5，`day-draft`）、目标与里程碑的暂停/恢复/取消入口及待确认变更审核区（Q11、Q12、Q14，`goal-detail`）。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q4、Q6、Q8、Q10、Q12、Q13、Q15：`day-plan` 的无正式计划空状态、草稿入口、排程冲突提示、过去业务日计划层只读、时间轴按实际日界展示；`day-draft` 的与上一修订差异切换（与排程冲突报告区分）、有排程冲突时禁止发布、拒绝（理由选填）与过期草稿只读状态。
