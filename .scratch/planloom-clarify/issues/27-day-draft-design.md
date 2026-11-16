# 27: day-draft 设计

Type: task
Status: open
Blocked by: 26

## Question

HITL：在 `docs/design/frontend/planloom.fig` 中用 Components 页直接设计核心页面 `day-draft`（1440×900 与 1366×768），复用 [day-plan 设计](26-day-plan-design.md) 的计划项行等组件；缺少的组件与令牌先补进 Components 页并重新导出令牌，再回查 `goal-detail`、`day-plan`。导出图存为 `docs/design/frontend/exports/day-draft-<宽度>.png` 交用户确认。

设计依据：

1. 内容、示例数据与布局：[day-draft 提示词](../../../docs/design/frontend/prompts/day-draft.md)（主图与补充 A、B 作为设计说明使用），状态按其状态覆盖清单在画板中补齐。
2. 业务约束：[核心页面效果图](16-core-page-visuals.md) Comments 中与 `day-draft` 相关的条目。
3. 字体与导出检查：沿用 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md) 的「验收条件：字体」。
4. 修订差异与排程冲突在视觉上必须明确区分。

退回条件同 [day-plan 设计](26-day-plan-design.md)。
