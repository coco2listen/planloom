# 19: 跨页一致性收口

Type: task
Status: claimed
Blocked by: 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42

## Question

HITL：全部页面逐页定稿后（[其他页面效果图](18-other-page-visuals.md) Answer 的页面设计 ticket，以及它们拆出的状态变体 ticket），对 `docs/design/frontend/planloom.fig` 做最后一轮跨页检查，交用户确认后达成 map Destination 中的「全部页面设计已确认」。

1. 令牌统一：[day-plan 设计](26-day-plan-design.md) Answer 中 day-plan 页面级令牌 `color/page-day-background`、`color/page-day-border` 与共享令牌 `background`、`border` 暂时共存，是否统一须另行决定；在本 ticket 决定，统一时同步 `tokens/theme.css`，并重新确认受影响画板的基线。
2. Components 页审查：重复或未使用的组件、命名、组件说明与令牌说明是否与各页实际用法一致。
3. 全局元素一致：主导航（当前项、「目标」「规则与决策」待确认数量徽标、连接状态、设置）在各页一致；`/setup` 与 `snapshot` 不显示主导航。
4. 永久删除结果：goal-detail 与 task-detail 的永久删除结果都显示快照残留警告（[HTML 快照与本地服务](07-snapshot-and-service.md)）。
5. 覆盖核对：sitemap 中每个画板都有 1440×900 与 1366×768 默认画板与导出图，以及已确认的状态变体；全量运行 `check-text`、`check-overlaps`、`lint`、`analyze` 并汇总。
6. 布局与滚动：各多栏页面都按 [页面布局与滚动规范](../../../docs/design/frontend/page-layout.md) 在设计 ticket 中注明了主栏与吸附的侧栏；该规范的 Playwright 验收条件覆盖全部适用页面（[day-review 设计](31-day-review-design.md) 用户决定）。
7. 执行时段冲突反馈：写入执行时段的各入口都按 [执行时段冲突反馈规范](../../../docs/design/frontend/execution-segment-conflict.md) 区分「与已结束执行时段重叠」与「与运行中计时重叠」，文案结构与「修正结束时刻」入口一致（[day-review 状态变体](42-day-review-state-variants.md) 用户决定 1）。

构建与检查（用户决定，工具见 [构建与检查提速](43-build-speedup.md)）：中途修正用 `build.mjs --pages` 迭代并只检查改动过的画板；第 5 项的全量检查与统一令牌后的基线回查只在一次完整重建上进行，写入 `docs/design/frontend/planloom.fig`。

原题「全部页面复现与验收」（补齐交互状态与 1366×768 布局）已由逐页的页面设计 ticket 承担，本 ticket 只做跨页收口。

## Comments

- 来自 [task-detail 设计](33-task-detail-design.md)：进入任务详情的入口只在 day-plan 画了一张悬停变体（右栏任务名称下划线与悬停说明）；同一规则适用于 day-review、day-draft 的计划项详情与计划外活动详情中的「关联任务」名称，只以规则表达、不重画已确认画板，一致性收口时核对规则覆盖即可。对 day-plan 页运行 `check-overlaps` 时，该变体会多出 1 条 `parent-overflow critical · Title / Title row` 与 2 条相关报告，是下划线被算进文字范围的误报（与删除线同类；去掉下划线后消失、节点边界不变），见 ticket 33 检查点 1。
- 来自 [task-list 设计](34-task-list-design.md)：`Switch` 的组件说明仍写「用于草稿页「显示差异」」，task-list 筛选栏的「包含已归档」也用它；改说明会改变已确认的 Components 像素，所以留到 Components 审查时统一更新组件说明。
- 来自 [task-list 设计](34-task-list-design.md)：新增跨页规则 [状态徽标规范](../../../docs/design/frontend/status-badge.md)（列表类页面的状态徽标用 Soft，详情页保留 Solid，色调语义一致）。`Badge` 组件说明仍写「Sm 用于列表与卡片内，Md 用于页头」，没有写 Soft / Solid 的分工；改说明会改变已确认的 Components 像素，留到 Components 审查时与 `Switch` 说明一并更新。一致性收口时核对各列表类页面是否遵循该规范。
- 来自 [task-list 设计](34-task-list-design.md)：`Tooltip` 组件说明仍只写缩略时间轴的用法；task-detail 的任务名称悬停与 task-list 的「不可排程」说明（悬停或键盘聚焦徽标时显示）也用它，Components 审查时与 `Switch`、`Badge` 说明一并更新。
- 来自 [设计审查优化](46-design-review-optimization.md)（2026-11-17）：`Badge` 说明已在批次 1 补 Soft/Solid 分工与 Solid 对比度规则，收口时不再改；`Switch`、`Tooltip` 说明仍留待收口（Tooltip 另含批次 3 的固定占用/计划外悬停用法）。 Tokens/Radius & Spacing 说明已记录控制层间距令牌与派生/光学例外；goal-detail 进度内盒灰底无边框为批次 3 决定的次级表面语言，收口时核对其他页面内盒是否遵循。
- 来自 [rules 设计](37-rules-design.md)（2026-11-17）：`Shell/TopBar` 目前只有 `GoalCount` 一个隐藏开关，规则待确认数量徽标始终显示；rules 页的默认画板有 1 条待确认提议，徽标为 1 是一致的，但规则为 0 条或没有待确认提议时徽标应隐藏。收口时评估给 `Shell/TopBar` 增加 `RulesCount` 变体（或等价机制），并按变更影响重新确认 Components 与各页顶栏画板。
