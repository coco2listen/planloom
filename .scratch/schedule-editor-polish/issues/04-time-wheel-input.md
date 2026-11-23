# 04: 时间滚轮输入

**What to build:** 在作息页编辑弹层中，开始、结束和拆分点三个时间输入显示为 `HH:MM`。点中小时或分钟段时显示闪烁的文字光标，不出现蓝色块，可以直接输入数字；下方弹出小时和分钟两列 3D 滚轮，可以滚动、拖动、点击，并吸附到选项上。键盘输入和滚轮双向同步。见 [spec](../spec.md)「时间滚轮输入」。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 组件放在作息功能内，值是 `HH:MM` 字符串，沿用现有的时间校验和错误提示
- [x] 分钟 00–59，一分钟一档；小时 00–23
- [x] ↑↓ 调整当前段的数值，←→ 在小时和分钟之间切换，Enter、Esc 或点击外部时关闭滚轮
- [x] 滚轮弹层使用现有的 Popover 基础组件，动效用 `motion`；`prefers-reduced-motion` 下关闭 3D 和惯性动效
- [x] 每列滚轮按 listbox 或 spinbutton 的语义暴露当前值，可以按角色和名称定位
- [x] 参考 kokonutui Wheel Picker 的视觉和手感，自己实现，不引入它的源码
- [x] Playwright 快照覆盖：键盘输入和滚轮选择各走一遍后的时间值和格子分布；滚轮打开状态和光标状态的截图
- [x] 通过 FigCraft MCP 在 `schedule.figcraft` 新增「G9 滚轮选择时间」画板（包括滚轮打开状态和光标状态），并同步更新设计索引

## Comments

由 [PR #13](https://github.com/coco2listen/planloom/pull/13) 闭合。Chromium 快照覆盖键盘输入、方向键、Enter、Esc、外部收起、滚动、点击、拖动、减少动态效果、校验、保存读回及光标和滚轮截图。滚轮打开时的水平溢出为 0。已核对 G9。
