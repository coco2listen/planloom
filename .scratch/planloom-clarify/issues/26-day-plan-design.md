# 26: day-plan 设计

Type: task
Status: open
Blocked by: 17

## Question

HITL：在 `docs/design/frontend/planloom.fig` 中用 Components 页直接设计核心页面 `day-plan`（1440×900 与 1366×768），不经 ChatGPT 出图；缺少的组件与令牌先补进 Components 页并重新导出 `docs/design/frontend/tokens/theme.css`，再回查 `goal-detail` 是否受影响。导出图存为 `docs/design/frontend/exports/day-plan-<宽度>.png` 交用户确认。

设计依据：

1. 页面职责与布局：[sitemap.md](../assets/sitemap.md)；状态按下面第 2 项的条目在画板中补齐。已删除的 v1 提示词可作参考，但不是约束：`git show be43f6d:docs/design/frontend/prompts/day-plan.md`（含示例数据、布局草案与状态覆盖清单）。
   页面外壳（顶部居中导航、连接状态与设置位置）与视觉语言以 [核心页面效果图](16-core-page-visuals.md) Answer 为准；v1 提示词中的左侧导航与蓝灰配色已作废。
2. 业务约束：[核心页面效果图](16-core-page-visuals.md) Comments 中与 `day-plan` 相关的条目。
3. 字体与导出检查：沿用 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md) 的「验收条件：字体」。
4. 优化目标：1440×900 首屏完整显示 5 个计划项，不得以字号过小或压缩可读性为代价。

退回条件：用户整体否定导出图的视觉质量（不只是细节修改）时，本页退回 ChatGPT 出图：为本页写提示词（可参考上述 v1 提示词），上传 Components 导出图作参考，确认后再复现。
