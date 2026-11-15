# 21: Skill 草稿与评估用例

Type: grilling
Status: open
Blocked by: 02, 03, 06, 13, 15

## Question

用 skill-creator 访谈并写出 Goal Planning、Plan Tomorrow、Review Scheduler 的 SKILL.md 草稿（路径按技术选型确认 ticket 的决定），定稿 evals/evals.json 的用例与断言，以及触发描述的正反用例。实现阶段只做自动评估迭代，不再等用户评审。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q15、Q16：提议后告知用户 Web 确认位置并暂停依赖该结果的操作，回到对话后先读状态；`pending` 不等于同意；无新事实不重复提交被拒提议；同字段冲突在对话中由用户二选一（Q3）。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q1、Q3、Q7、Q8：「明天」指下一个业务日期；遇到 `PLAN_ALREADY_PUBLISHED` 只在对话中给调整建议；更新已有草稿须读取修订历史、标出会覆盖用户修改的内容并由用户裁决，`VERSION_CONFLICT` 后重新读取比较；MCP 因排程冲突拒绝写入时按冲突信息修正。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q8、Q10、Q11、Q14、Q22、Q24：Plan Tomorrow 遇到「进行中」视为尚未确认结果并询问，不得改为「未完成」；复盘未确认时只提醒、不阻止；「复盘已确认」不代表此后没有修正；取最近一次有效的处置意愿与估计进度；用户在对话中陈述的执行事实只能提醒到 Web 记录。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q4、Q5、Q10、Q11、Q15：Goal Planning 不得写入目标完成、里程碑达成、任务完成与成果证明，只能建议用户到 Web 确认或记录；目标恢复、重大路线变更、历史归属更正须创建待确认变更；修改成果条件须先经重大路线变更确认，再依新条件验收；Plan Tomorrow 只排可排程任务，暂停目标下的任务不进入草稿。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q16–Q18：用户要求更正历史投入时，Goal Planning 创建历史归属更正的待确认变更（同一任务最多一条）；提议取消阶段时须说明对后继阶段的影响；遇到「依赖已取消」时按用户决定移除或替换依赖，不得视为已满足。
