# 30: Components 组件集布局溢出修复

Type: task
Status: open
Blocked by:

## Question

AFK：修复 `docs/design/frontend/planloom.fig` 的 Components 页中组件集容器高度没有随自动换行内容增长、内容溢出卡片的问题，并排查同类溢出。不并入 [day-plan 状态变体](28-day-plan-state-variants.md)，避免干扰该 ticket 已验证的像素基线（用户 2026-11-16 决定）。

已知现象（[day-plan 状态变体](28-day-plan-state-variants.md) 检查点 1 发现）：`Field/Input` 组件集为横向换行布局（宽 1400），重建后保存的高度与子项实际范围不一致（检查点 1 的构建中保存高度 256、子项到 336），最后一行 Date 与多行文本框溢出卡片，压住下方「Choice」分区标题。改动前的基线中已压住「Choice」标题；OpenPencil 0.16.0 把页面实例首次引用的组件变体挪到组件集最前，换行顺序随之改变，溢出更明显。

要求：

1. 保留原有组件、变体、令牌及实例关系；修改只在构建脚本 [goal-detail-build](../assets/goal-detail-build/) 中进行，`.fig` 仍从零重建。
2. 修复后检查 Components 页全部分区与组件集：容器边界包住全部子项，分区之间不重叠（不只看 `Field/Input`）。
3. 已确认的 goal-detail、day-plan、day-draft 画板与修复前逐像素一致；`check-text`、`lint`、`analyze` 不比修复前变差。
4. 重新导出 Components 评审图（`goal-detail-review/`、`day-plan-review/`、`day-draft-review/` 中的 `Components.png`）。

## Comments

- 2026-11-16 排查起点（来自 [day-plan 状态变体](28-day-plan-state-variants.md) 检查点 2 之后的只读检查，未修改任何文件）：
  - 检查缺口：`check-text` 只检查文字是否画出（笔画像素），不检查文字是否被其他节点盖住，所以 `Field/Input` 压住「Choice」标题时仍报告「缺失 0」；此前 `check-overlaps` 只对 day-plan、day-draft 页运行过，没有覆盖 Components 页。修复后应把 Components 页纳入重叠检查。
  - `node docs/design/frontend/tools/check-overlaps.mjs docs/design/frontend/planloom.fig Components` 共 2470 条，其中与本 ticket 相关的：
    1. `Field/Input` 的 Date 四态、Textarea Focus 与 Error 超出组件集（parent-overflow critical 6 条），Date 四态与「Choice」分区标题、说明重叠（sibling-overlap 8 条）。即已知现象。
    2. `Section/Button`：保存高度 202，子项到 242，`Body` 超出分区 40（parent-overflow critical 1 条）。是否与下一分区视觉重叠**待核实**（看 Components.png）。
    3. 颜色令牌 `Swatches`：保存宽 100，子项横向到 1116，74 个色板超出容器（parent-overflow critical）。可能是换行布局的宽度记录异常而导出时未裁剪，视觉影响**待核实**。
    4. 品牌标志 `Mark` 的描边路径超出 28×28 外框 36 条：ticket 26 已记录为既有、goal-detail 同样存在，不属于本 ticket。
- 2026-11-16 用户决定扩大范围（来自 [day-draft 状态变体](29-day-draft-state-variants.md) 检查点 1）：并入 Dialog/Confirm 的页脚按钮布局缺陷。现象：`ShowFooterNote=false` 时，Actions 插槽靠左排列；它的右对齐依赖页脚说明（`w: fill`）占位。已确认的 day-plan 变体「计时中改为已完成」受影响。day-draft 变体为了避开这个问题，确认弹窗都给了页脚说明。修复要求：
  1. 没有页脚说明时，按钮仍靠右；有页脚说明时，说明靠左、按钮靠右。
  2. 两种情况下按钮的间距、对齐、顺序与尺寸一致，不能靠页脚说明占位来实现右对齐。
  3. 修复要落在基础组件及其布局约束上，不能逐个实例补坐标；改完后修正「计时中改为已完成」的按钮位置。
  4. 同时修复 `Field/Input` 自动换行造成的组件集高度溢出，并检查其他同类组件（如 Popover/Panel 的页脚）是否有同样的缺陷。
  5. 已确认画板的逐像素回查不再全部要求一致：「计时中改为已完成」，以及其他受同一缺陷影响的画板，预期会变化。这些画板逐张列出并交用户确认；其余已确认画板仍须与修复前一致。
