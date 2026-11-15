# 15: API 草案与 MCP 工具映射

Type: grilling
Status: open
Blocked by: 14

## Question

用 api-design 与 contract-first 设计接口、DTO、响应结构与错误码，写出 contracts/openapi.yaml 草案；按 F65/F66 的允许范围列出 MCP 工具，并用 x-mcp-tool 标注映射到 operation（不得包含发布、永久删除、确认完成等禁止操作）。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q3、Q8、Q9、Q13、Q15：MCP 只能创建与查询待确认变更，不提供确认工具；错误码含 `VERSION_CONFLICT`（含当前值、拟写入值与版本）、`PENDING_CHANGE_EXISTS`、`NOT_INITIALIZED`；Web 直接操作与确认复用同一后端校验与事务逻辑（Q11）。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q3、Q5、Q7、Q8、Q11：错误码 `PLAN_ALREADY_PUBLISHED`、`VERSION_CONFLICT`；发布携带草稿版本并保证幂等与事务一致；Web 与 MCP 共用排程冲突定义与报告结构（Web 保存附报告、MCP 拒绝）；日界与业务时区修改的影响预览与生效日期计算。
