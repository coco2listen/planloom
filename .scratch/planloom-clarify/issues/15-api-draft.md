# 15: API 草案与 MCP 工具映射

Type: grilling
Status: open
Blocked by: 14

## Question

用 api-design 与 contract-first 设计接口、DTO、响应结构与错误码，写出 contracts/openapi.yaml 草案；按 F65/F66 的允许范围列出 MCP 工具，并用 x-mcp-tool 标注映射到 operation（不得包含发布、永久删除、确认完成等禁止操作）。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q3、Q8、Q9、Q13、Q15：MCP 只能创建与查询待确认变更，不提供确认工具；错误码含 `VERSION_CONFLICT`（含当前值、拟写入值与版本）、`PENDING_CHANGE_EXISTS`、`NOT_INITIALIZED`；Web 直接操作与确认复用同一后端校验与事务逻辑（Q11）。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q3、Q5、Q7、Q8、Q11：错误码 `PLAN_ALREADY_PUBLISHED`、`VERSION_CONFLICT`；发布携带草稿版本并保证幂等与事务一致；Web 与 MCP 共用排程冲突定义与报告结构（Web 保存附报告、MCP 拒绝）；日界与业务时区修改的影响预览与生效日期计算。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q5、Q8、Q15、Q16、Q18、Q21、Q24：开始、停止计时与人工补录接口；时段重叠、跨业务日归属、未来日期操作及删除有执行事实的计划项须返回明确错误（重叠时返回冲突时段）；MCP 可读全部执行事实，执行侧只能写处置意愿且须指定计划项或关联任务的计划外活动，限制由后端校验保证；处置意愿适用同字段冲突规则。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q4、Q8、Q10、Q11、Q14、Q15：MCP 写入权限表见该 ticket Q11（目标完成、里程碑达成、任务完成及其撤销、成果证明、归档、永久删除均无 MCP 工具）；目标恢复、规则停用与恢复、重大路线变更、历史归属更正走待确认变更，权限由后端按结构化业务效果判定；阶段切换在一个事务内完成并在确认时重新校验成果证明与被引用任务的完成状态；「是否已开始」与「可排程」由后端派生，Plan Tomorrow 写入不可排程任务时拒绝；永久删除返回阻断项清单。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q16–Q20：历史归属更正有 MCP 待确认变更与 Web 直接操作两个入口，确认时重新校验；「依赖已取消」作为「依赖不满足」冲突内的标记；阶段切换只在目标进行中时可确认，已取消目标的下级对象拒绝写入；目标删除返回预览清单（将删除的阶段、里程碑、成果条件与将解除的任务归属）。
