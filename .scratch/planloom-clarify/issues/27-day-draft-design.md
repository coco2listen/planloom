# 27: day-draft 设计

Type: task
Status: open
Blocked by: 26

## Question

HITL：在 `docs/design/frontend/planloom.fig` 中用 Components 页直接设计核心页面 `day-draft`（1440×900 与 1366×768），复用 [day-plan 设计](26-day-plan-design.md) 的计划项行等组件；缺少的组件与令牌先补进 Components 页并重新导出令牌，再回查 `goal-detail`、`day-plan`。导出图存为 `docs/design/frontend/exports/day-draft-<宽度>.png` 交用户确认。

设计依据：

1. 页面职责与布局：[sitemap.md](../assets/sitemap.md)；状态按下面第 2 项的条目在画板中补齐。已删除的 v1 提示词可作参考，但不是约束：`git show be43f6d:docs/design/frontend/prompts/day-draft.md`（含示例数据、布局草案与状态覆盖清单）。
   页面外壳（顶部居中导航、连接状态与设置位置）与视觉语言以 [核心页面效果图](16-core-page-visuals.md) Answer 为准；v1 提示词中的左侧导航与蓝灰配色已作废。
2. 业务约束：[核心页面效果图](16-core-page-visuals.md) Comments 中与 `day-draft` 相关的条目。
3. 字体与导出检查：沿用 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md) 的「验收条件：字体」。
4. 修订差异与排程冲突在视觉上必须明确区分。

退回条件同 [day-plan 设计](26-day-plan-design.md)。

## Comments

- 2026-11-16 来自 [day-plan 设计](26-day-plan-design.md) Answer 的约束：版面为「全宽日期工具栏 + 三栏工作区」（时间轴 128 | 16 | 工作区 | 20 | 详情 430，三栏同一容器顶端对齐）；类别色、执行状态、选中、警示四者分工；页面级令牌 `page-day-background`、`page-day-border` 与共享令牌暂时共存的原因；计划项行、双轨时间轴与 Components 页新增组件可直接复用。`day-draft` 是否沿用同一版面在本 ticket 中决定。
