# 19: 跨页一致性收口

Type: task
Status: resolved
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

## Answer

用户于 2026-11-18 确认收口，map Destination 中的「全部页面设计已确认」达成。七项跨页检查的结论与用户决定：

1. **令牌统一（用户决定：保持共存）**：`color/page-day-background`（`#FAF9F6`）、`color/page-day-border`（`#E5E8E7`）与共享 `background`（`#F8F7F6`）、`border`（`#E6E8E8`）每通道只差 1–2；统一会打破已确认画板的像素基线（统一到 page-day 值波及全部 244 张画板，统一到共享值推翻布局规范给定色值），故保持共存，实现阶段可在主题中别名。决定与理由已写入 `tokens.tokens.json` 的令牌说明；`tokens/theme.css` 逐字节不变。
2. **Components 审查**：无重复组件；`Dialog/Parts` 分区内的 `Dialog/Fact`、`Dialog/Group` 均有使用。唯一未实例化且漂移的组件是 `Chart/Legend`（stats 手绘图例：文字 12、多 pill 形状）——用户决定对齐组件并改实例化：组件改为文字 12、高度随内容、补 `Kind=Actual`（pill），stats 的 `legend()` 改为 `Inst('Chart/Legend')`，**stats 全部 12 张画板逐像素不变**。`Switch` 说明补全 8 类用法（显示差异、包含已归档 ×2、显示已停用、包含备注与反馈、固定、纳入计划、研究建议、标记为复习），`Tooltip` 说明补全时间轴固定占用/计划外悬停、task-list 不可排程、任务名称悬停「打开任务详情」四类用法；`Badge` 说明批次 1 已补 Soft/Solid 分工，不再改。说明变更使 Components 增高 638px，36 个未改动分区平移后逐像素一致。
3. **全局元素一致**：12 个 Web 页面共用 `Shell/TopBar`（day-review、day-versions 复用 day-plan 外壳），当前项、连接三态、设置入口一致；`/setup` 与 `snapshot` 无主导航。规则徽标隐藏（用户决定：只加 rules 页 6 变体）：`Shell/TopBar` 新增 `Page=rules × 3 连接态 × GoalCount 显隐` 共 6 个 `RulesCount=Hidden` 变体（+432px），既有 42 个变体名称与像素不变；rules 页新增变体画板「无待确认提议」（规则卡无提议区与「有待确认提议」徽标、顶栏规则徽标隐藏）。其余页面顶栏画板零变化，隐藏规则写入 TopBar 与 Nav/Item 说明，实现阶段按数量动态隐藏。
4. **永久删除结果**：goal-detail 新增变体「永久删除结果 快照残留」（空目标「测试」宿主），与 task-detail 既有画板同一文案结构：Warning 残留警告 + 快照路径与「复制路径」+ 手动处理说明 + 「前往设置 / 知道了」。两页永久删除结果均显示快照残留警告（07 Q3.5–Q3.7）。
5. **覆盖核对与全量检查**：sitemap 14 个画板 slug 均有 1440×900 与 1366×768 默认画板，共 246 张画板 + Components，28 张默认导出图齐全，各页状态变体均已在对应 ticket 确认。完整重建后全量回查：`check-text` 247/247 张文字缺失 0、字体不合规 0；`check-overlaps` 14 页全部通过、新画板无新类别（critical 仅品牌标志描边既有类）；`lint` 错误 77→78，唯一新增为新画板的面包屑分隔符 `/`（2.57:1，ticket 26 已决定保留的既有类别），stats 图例实例化后嵌套深度类 info 减少；`analyze` 70 种颜色全部来自变量、24 种文字样式全在字号表内；`compare-boards` 基线 245 张中 243 张逐像素一致，仅 Components 与 settings「启动配置无法识别」两处预期差异；`theme.css` 与 28 张默认导出图逐字节不变。
6. **布局与滚动**：各多栏页面设计 ticket 均已注明主栏与吸附侧栏；[页面布局与滚动规范](../../../docs/design/frontend/page-layout.md) 的表补齐 `task-detail`（主栏左 912）、`task-list`/`goal-list`（单栏不吸附）、`day-versions`（覆盖层不受约束）四行，删除「其余页面」兜底行；Playwright 验收条件按「每个适用页面」泛化书写，覆盖全部适用页面。
7. **执行时段冲突反馈（用户决定：规则覆盖）**：[执行时段冲突反馈规范](../../../docs/design/frontend/execution-segment-conflict.md) 覆盖全部入口；day-plan「补录时段 重叠被拒绝」表达与已结束时段重叠、day-review「记录计划外活动 与运行中计时重叠被拒绝」表达与运行中计时重叠（点名计时 + 「修正结束时刻」），两页文案结构一致、各入口共用表单，不新增画板。

其他小修（用户认可）：settings「启动配置无法识别」的「需处理」徽标由 Warning Solid 改 Soft（[状态徽标规范](../../../docs/design/frontend/status-badge.md) 第 4 条），仅该变体 1006 像素变化。任务名称悬停规则覆盖核对：day-review 与 day-plan 共用渲染代码、计划外活动详情「关联任务」名称由 ticket 33 Answer 1 的规则覆盖；day-draft 右栏为审阅面板、没有计划项详情，规则在该页无适用对象，无需重画。

渲染误差记录（非设计变化）：Components 的 `Section/Badge` 在平移 +108px 后有 9 个像素差（Solid 徽标白字抗锯齿边缘，每通道 ≤2，生成 JSX 零变化），与 [过高画板分段导出](45-tall-board-export.md) 记录的 float32 亚像素渲染误差同类；TopBar 组件集旧区域比对时底边 16px 为新增变体占据的结构边界，前 42 个变体逐像素一致。

产物：`docs/design/frontend/planloom.fig`（246 张画板 + Components，提交 `5f9c7a3`）、评审图 [closure-review](../assets/closure-review/)（2 张新画板、TopBar 新增 6 变体、settings 徽标基线/新对比、4 个说明更新分区）、[页面布局与滚动规范](../../../docs/design/frontend/page-layout.md)、构建脚本 [goal-detail-build](../assets/goal-detail-build/)。迭代与定稿检查均按 [构建与检查提速](43-build-speedup.md) 流程：`--pages` 迭代只查改动画板，定稿一次完整重建后全量回查。
