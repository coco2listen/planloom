# 26: day-plan 设计

Type: task
Status: open
Blocked by: 17

## Question

HITL：在 `docs/design/frontend/planloom.fig` 中用 Components 页直接设计核心页面 `day-plan`（1440×900 与 1366×768），不经 ChatGPT 出图；缺少的组件与令牌先补进 Components 页并重新导出 `docs/design/frontend/tokens/theme.css`，再回查 `goal-detail` 是否受影响。导出图存为 `docs/design/frontend/exports/day-plan-<宽度>.png` 交用户确认。

设计依据：

1. 内容、示例数据与布局：[day-plan 提示词](../../../docs/design/frontend/prompts/day-plan.md)（主图与补充 A、B 作为设计说明使用），状态按其状态覆盖清单在画板中补齐。
2. 业务约束：[核心页面效果图](16-core-page-visuals.md) Comments 中与 `day-plan` 相关的条目。
3. 字体与导出检查：沿用 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md) 的「验收条件：字体」。
4. 优化目标：1440×900 首屏完整显示 5 个计划项，不得以字号过小或压缩可读性为代价。

退回条件：用户整体否定导出图的视觉质量（不只是细节修改）时，本页退回 ChatGPT 出图：沿用提示词文件，上传 Components 导出图作参考，确认后再复现。
