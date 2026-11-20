# 46: 设计审查优化（三批）

Type: task
Status: resolved
Blocked by: 无

## Question

2026-11-17 对 `docs/design/frontend/planloom.fig` 全文件审查（148 张画板 + 39 个组件分区重新导出目视，`analyze`/`lint` 客观证据，核对已确认决策）后提出按严重程度排序的优化清单，用户确认按三批顺序执行：

1. **批次 1（语义色）**：导航「目标」「规则与决策」待确认数量徽标同为待处理语义，原为绿（`count`）/红（`destructive`）两色，与「琥珀色只用于需要提醒的警告与待处理事项」（[day-review 状态变体](42-day-review-state-variants.md)）冲突，统一为 Warning Solid + 白字（≈5.6:1）；复议 [核心页面复现](17-core-page-replica.md) 检查点 1 已接受的白字实心徽标对比度（Info 2.79:1、Success 2.62:1），Solid 底色加深至同族 foreground 令牌（`info-foreground` #33659F ≈6.0:1、`success-foreground` #346B40 ≈6.2:1），Soft 与状态点、进度分段不变；删除随之无引用的 `count` 令牌；Badge 组件说明补 Soft/Solid 分工（原留待 [跨页一致性收口](19-full-replica.md)）。
2. **批次 2（task-list 检索与措辞）**：筛选栏首位加名称搜索输入（宽 220、高 32，search 图标 + 占位「搜索名称」+ 有词时 ×）；按名称子串匹配（拉丁字母不区分大小写），与结构化筛选叠加取交集；搜索词即输入框内容、不显示为筛选标签；× 只清搜索词，「清除筛选」连搜索词一起清（排序保留）；断连时与筛选一同禁用；占位文字用 `muted-foreground`（`subtle-foreground` 按令牌语义只用于禁用文字）；新增「搜索命中」「搜索无结果」变体（无结果文案区分搜索与筛选）；状态列头改「状态 / 开始」（列内叠对象状态徽标与开始状态子文字两个维度）。列宽决策不变（[task-list 设计](34-task-list-design.md)）。
3. **批次 3（语言收口）**：goal-detail 进度卡内盒改灰底（`muted`）无边框，与执行概况、AI 说明、容量等同层级信息块统一，去掉盒中盒描边；时间轴纹理语义进悬停说明：新增 day-plan「固定占用悬停」（斜线纹理 = 作息固定占用）与 day-review「实际轨悬停 计划外」（空心细边框 = 计划外活动）变体，被悬停块加 ring 描边，说明落在与悬停同步相同的合法区（时间轴右缘外 4px；day-plan 在块上缘之上 4px、day-review 在块下缘之下 4px 以避开选中行）；构建新增「活动悬停」实测类别（高 TOOLTIP_H、不压时间轴与选中行；此类悬停没有对应列表行，不适用悬停同步的「不压被悬停行」断言）；控制层既成间距令牌化：`spacing/control-gap` 6、`control-x` 14、`control-pad` 10、`micro` 2，绑定 Button、Nav/Item、Pill/Today、Field/Input、Menu/Item、Timer/Button、Tooltip、Badge、Filter/Button、Tag/Category、Alert/Inline、Stat 等；派生与光学例外保留原值并写入 Tokens/Radius & Spacing 说明（9px = 12 − 3px 选中条、58px = TOOLTIP_H + 8、7px 待确认卡模块间距、18px 阶段路线左右内边距）。

审查同时确认不需要布局重构：栏系、顶端对齐、侧栏吸附与覆盖层让位规则跨页自洽，双视口无溢出裁切。豁免项不处理：disabled 态与面包屑分隔符对比度（WCAG 豁免）。

## Answer

2026-11-17 用户确认：按顺序执行三批（含批次 1 对 ticket 17 检查点 1 的复议）。执行沿用 [构建与检查提速](43-build-speedup.md) 流程：基线 `.fig` 与 JSX 快照 → 每批 `--pages` 迭代构建与 `check-text`/`check-overlaps`/`lint-diff` → 定稿一次完整重建写入 `planloom.fig` 并全量回查。

批次 1 检查：`lint-diff` 错误 79 → 75，消失的 4 条恰为 Info/Success Solid 白字对比度，无新增错误；全量 `check-text` 149 张画板文字缺失 0；导航居中、三栏/两栏、浮层与列表实测断言全部通过。批次 2 检查：task-list 全部画板（含 2 张新变体）文字缺失 0；`check-overlaps` 新增类别仅 search 图标内部路径（与既有图标路径同类）；筛选浮层左缘随搜索框右移实测通过（触发按钮 x 260）。批次 3 与定稿回查见 Comments。

受影响画板的导出图待用户重新确认（页面确认标准不变）；确认前本 ticket 保持 open。

2026-11-17 用户重新确认 14 张默认导出图与 4 张新变体（评审图存 [design-review-46](../assets/design-review-46/)），三批定稿，本 ticket resolved。

## Comments

- 来自批次 1：`count` 令牌删除后 Tokens/Color 色板少一格并重排；Badge 说明已补 Soft/Solid 分工与 Solid 对比度规则，[跨页一致性收口](19-full-replica.md) 不再需要改 Badge 说明（Switch、Tooltip 说明仍留待收口）。
- 来自批次 2：搜索框为令牌布局框（Field/Input 无前导图标槽），复用其高度、描边与焦点规格；goal-list（[goal-list 设计](35-goal-list-design.md)）复用 `filterBar` 时经 `search` 参数传入同款搜索框。
- 来自批次 3：0.16.0 headless 的 render 与 eval 均不支持 gap/padding 绑定变量（`figma.variables` 不存在），间距令牌以导出级（`tokens.tokens.json` → `tokens/theme.css`）为唯一来源、节点保留字面量，Tokens/Radius & Spacing 说明已注明；不影响像素。颜色与圆角仍经 render 绑定变量。
- 定稿回查（2026-11-17，一次完整重建写入 `planloom.fig` 后）：全量 `check-text` 153/153 张画板文字缺失 0；`compare-boards` 基线 149 张中 147 张像素变化（共享顶栏徽标色、Solid 徽标、进度内盒、搜索栏所致）、2 张逐像素一致（goal-detail 与 task-detail 的局部状态汇总板，不含顶栏与 Solid 徽标）、新增 4 张变体；Components 高 15132 → 15452（间距令牌 4 行与说明增补、色板少一格）；`lint-diff` 错误 79 → 76：消失 4 条为 Info/Success Solid 白字对比度，新增 1 条为「服务不可用」变体禁用搜索框占位文字 2.22:1（disabled 态，WCAG 豁免，与既有禁用态同类）；七页 `check-overlaps` 类别与基线同类（新增仅 search 图标内部路径与悬停说明浮层族，goal-detail 默认板类别与基线完全一致）；`tokens/theme.css` 重导出含 `--spacing-control-gap/-x/-pad`、`--spacing-micro`，`--color-count` 移除；14 张默认导出图重生成，6 张关键图目视核对通过（徽标琥珀统一、Solid 加深、进度灰底、搜索栏与列头、两张悬停变体落位与文案）。
- 重新确认范围：14 张默认导出图与 4 张新变体（其余变体继承同一批共享修改，已由上述检查覆盖）；2026-11-17 经用户确认，ticket 关闭，[跨页一致性收口](19-full-replica.md) 的 Badge 说明项视为已完成。