# 34: task-list 设计

Type: task
Status: open
Blocked by: 33

## Question

HITL：设计 `task-list`（`/tasks`），按 map Notes「页面设计 ticket」执行。本页首次引入列表、筛选与排序组件，`goal-list` 将复用它们。

构建与检查（用户决定，适用于本 ticket 全程；工具见 [构建与检查提速](43-build-speedup.md)）：

1. 迭代时不从零重建 `planloom.fig`：用 `build.mjs --pages <本页>`（覆盖层加宿主页）把 Components 与本页构建到草稿目录的临时文件，评审图从临时文件导出；`check-text`、`check-overlaps` 只跑改动过的画板。
2. 改动波及共享模块（`components.mjs`、`page.mjs`、`day-plan.mjs` 等）时，迭代构建加入受影响的页面，一并回查这些页面的已确认画板。
3. 定稿前只做一次完整重建并写入 `docs/design/frontend/planloom.fig`：已确认画板的生成 JSX 与 RGBA 逐像素回查、`exports/` 默认导出图回查，全量 `check-text`、`lint`（与基线逐项比对）、`analyze`，以及本页 `check-overlaps`。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `task-list` 行，可按目标、类型、优先级、日期、状态筛选与排序，筛选不改变任务状态。
2. [目标与任务模型及可改字段](05-goal-task-model.md) Q3、Q8：按四态任务状态与派生的「未开始 / 已开始」筛选（Q8 示例：只有一个未完成、没有计时的计划项的任务仍算「未开始」）；Q14：归档项默认隐藏；Q15：是否可排程由后端判定，列表是否显示由本 ticket 决定；Q7：可新建单个独立任务（示例「整理电脑文件」）；Q2：一个任务可归属多个目标，子任务继承根任务归属。

## Comments

- 来自 [task-detail 设计](33-task-detail-design.md)：任务行整页进入 `task-detail`，面包屑为「任务 / 任务名」（子任务另带父任务）；goal-detail 的任务行沿用同一进入方式。任务状态徽标沿用 task-detail，不另定：待办 Info Solid、已暂停 Warning Solid、已完成 Success Solid、已取消 Neutral Soft，归档另加 Neutral Soft「已归档」；「已开始」是派生属性（05 Q8），不是任务状态。已归档的已取消任务只提供「取消归档」与永久删除（用户确认的约定）。
