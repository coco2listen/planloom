# 43: 构建与检查提速

Type: task
Status: open
Blocked by: 42

## Question

AFK：按 [day-review 状态变体](42-day-review-state-variants.md) 之后用户选定的方案 1，改造 [goal-detail-build](../assets/goal-detail-build/) 与 `docs/design/frontend/tools/`，让页面设计 ticket 的迭代不再每轮从零重建完整的 `planloom.fig`。`planloom.fig` 仍是唯一产物，仍只由构建脚本从零重建；不拆分文件，不改画板内容。

背景：ticket 42 时一次完整循环约 26 分钟（重建 9.4 分钟：Components 约 2.2 分钟、98 张画板渲染约 5.3 分钟、插槽与实测约 1.5 分钟；`check-text` 99 张画板约 16 分钟），该 ticket 共跑 5 次。主要成本是每次 `tool`、`eval`、`export` 都启动一个 OpenPencil 进程并加载整个文件，次数与单次成本都随画板数增长。

待完成：

1. `build.mjs --pages <页面…>`：只构建 Components 与所列页面（含其状态变体），实测只针对所构建的画板；不带 `--pages` 时行为不变。带 `--pages` 时拒绝写入 `docs/design/frontend/planloom.fig`，避免用不完整的文件覆盖产物。
2. 批量渲染：一次进程渲染多张画板（例如先渲染到容器再移出），减少整文件加载次数。
3. 检查只跑必要的画板：把本轮用过的生成 JSX 快照（全部画板与 Components 分区）与 RGBA 逐像素比对脚本收进工具目录；`check-text` 支持指定画板或只检查生成 JSX 相对基线有变化的画板，文字区域改为一次 `eval` 取回全部画板。
4. 验收：
   1. 完整重建的 99 张画板与 `16a655c` 构建结果 RGBA 原始字节一致，生成 JSX 逐字一致，`exports/` 不变，`build.mjs` 全部实测通过。
   2. `--pages` 构建出的画板与完整构建中的同名画板逐像素一致。
   3. 全量 `check-text` 结论与改造前相同（字体合规、缺失 0），`lint` 与基线逐项相同。
   4. 记录改造前后的耗时：完整重建、单页 `--pages` 构建、全量与按变化范围的 `check-text`。
5. 更新 map Notes 的构建说明，使后续页面设计 ticket 按新流程执行。
