# 02: 用户确认渠道与 MCP 确认依据

Type: grilling
Status: open
Blocked by: None

## Question

确定每个用户确认动作发生在 Web 还是外部对话（疑点 7 的清单：里程碑延期/暂停、阶段切换、规则范围、子任务审核、取舍理由查看、复习达标确认等）；MCP 重大操作的「真实确认依据」由什么机制提供，使后端能区分用户确认与 AI 自述（疑点 1，L2093、L2102）；MCP 写入引起的同字段冲突由用户在哪里二选一（疑点 2，L2456–2459）。见 [requirements-inventory.md](../assets/requirements-inventory.md) §7。

页面归属已由 [页面清单与页面关系](01-page-inventory.md) 确定，本 ticket 不再决定：初始化（F01/F02）在 Web 全屏引导页 `/setup` 完成；规则与决策有独立页面 `/rules`（决策只读）。本 ticket 仍需决定：规则在 Web 的可改范围、初始化的数据安全与确认依据，以及其余确认动作的渠道与机制。

[核心页面效果图](16-core-page-visuals.md) 只等待其中直接影响 `day-plan`、`day-draft`、`goal-detail` 的部分：同字段冲突在哪里二选一，里程碑延期、阶段切换等是否在 Web 操作。
