# 34: task-list 设计

Type: task
Status: open
Blocked by: 33

## Question

HITL：设计 `task-list`（`/tasks`），按 map Notes「页面设计 ticket」执行。本页首次引入列表、筛选与排序组件，`goal-list` 将复用它们。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `task-list` 行，可按目标、类型、优先级、日期、状态筛选与排序，筛选不改变任务状态。
2. [目标与任务模型及可改字段](05-goal-task-model.md) Q3、Q8：按四态任务状态与派生的「未开始 / 已开始」筛选（Q8 示例：只有一个未完成、没有计时的计划项的任务仍算「未开始」）；Q14：归档项默认隐藏；Q15：是否可排程由后端判定，列表是否显示由本 ticket 决定；Q7：可新建单个独立任务（示例「整理电脑文件」）；Q2：一个任务可归属多个目标，子任务继承根任务归属。
