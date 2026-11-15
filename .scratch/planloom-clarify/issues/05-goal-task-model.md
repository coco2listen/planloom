# 05: 目标与任务模型及可改字段

Type: grilling
Status: open
Blocked by: None

## Question

枚举 Web 可直接修改的字段（疑点 6：目标、里程碑、阶段、任务、计划项分别列出）；阶段与里程碑的独立成果证明由谁记录、记录在哪里、存成什么形式（疑点 8，L511、L567、L825）；MCP 可写入的对象范围，包括里程碑、规则、跳过/待处理决策（疑点 10）；任务与目标是否多对多（L617、L2320）。见 [requirements-inventory.md](../assets/requirements-inventory.md) §3、§6、§7。

## Comments

- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q3、Q4、Q20、Q21：任务状态枚举由本 ticket 确定，计划项执行完成与任务完成确认是两个独立事实（`task-detail` 也可确认）；任务完成确认能否撤销由本 ticket 决定；处置意愿中的暂停、取消只记录意愿，实际改变任务生命周期走任务既有流程；父子层级须无循环，以支撑「含子任务累计耗时」。
