# 30: Components 组件集布局溢出修复

Type: task
Status: resolved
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
- 2026-11-16 检查点 1（修复完成，「计时中改为已完成」的变化待用户确认）：
  - 根因：
    1. `Field/Input` 与 `Section/Button`：OpenPencil 0.16.0 打开文件时，把被页面实例首次引用的组件变体挪到组件集最前，并按新顺序重排子项坐标；但组件集「按内容收缩」的尺寸仍按文件中保存的顺序计算，打开后不会重算。实验：在打开后的文件中切换尺寸模式，`Field/Input` 能算出 352，用 `-w` 写回后再次打开又是 256。所以构建末尾按打开后的尺寸写死分区坐标，没有办法修正这个问题。`Field/Input` 每行混有 32 高与 80 高的控件，重排后由 3 行变 4 行，溢出 96；`Button` 组件集本身尺寸正确，但它所在分区按打开前 112 的高度固定为 202，打开后 Body 为 152，超出 40。全部 34 个组件集中，只有 `Field/Input` 的尺寸过期。
    2. `Swatches`：网格布局在渲染时宽度就只记录为 100，子项实际宽 1116。没有填充与描边，导出图上看不出来。
    3. Dialog/Confirm 页脚：右对齐依赖页脚说明（`w: fill`）占位，`ShowFooterNote=false` 时说明不参与布局，Actions 回到靠左。
  - 修复（只改 [goal-detail-build](../assets/goal-detail-build/)，`.fig` 从零重建）：
    1. `build.mjs`：每个分区渲染后，在还没有实例引用其中组件时，把组件集一律改为不用自动布局，按渲染时的坐标与尺寸固定，`Swatches` 固定为子项实际范围（1116×1610）。固定前校验子项仍按渲染顺序逐行排列，被重排就中止构建。之后打开文件时的重排只改变图层顺序，不再改变坐标与尺寸，Components 目录恢复按源码顺序排列。
    2. `components.mjs`：Dialog/Confirm 与 Popover/Panel 的 Footer 改为 `justify: 'end'`。页脚说明仍是 `w: fill`，显示时说明靠左、按钮靠右；隐藏时按钮仍靠右，间距 8、顺序与尺寸不变。Popover/Panel Kind=Detail 原来用 `Spacer` 占位实现右对齐，Spacer 已删除。同类排查：表单弹窗外壳 `dialog()` 的页脚本来就是 `justify: 'end'`，没有这个缺陷；Popover/Panel Kind=Edit 的页脚说明没有显示开关，始终参与布局，原来也不会靠左。
    3. `build.mjs` 新增第 8 步实测：Components 页根框、分区、Body 与其中的组件集等容器必须包住全部可见子项，组件集内变体互不重叠，分区互不重叠，否则构建失败。把这项检查用在修复前的基线上，会报出 `Section/Button`、`Field/Input` 6 个变体与 74 个色板，也就是已知的三处问题。
    4. `day-draft-variants.mjs`：删除注释「Dialog/Confirm 隐藏页脚说明时 Actions 会靠左」，确认弹窗的内容不变。
  - 检查（改动前用原脚本重建并导出全部 75 张顶层画板作基线）：
    1. 逐像素：只有 2 张与基线不同。第一张是 Components，页面尺寸 3424×14402 不变，变化来自组件变体恢复目录顺序与溢出消除。第二张是「day-plan / 变体 / 计时中改为已完成」，差异范围只在弹窗按钮行（x 524–916，y 523–555）。其余 73 张（goal-detail 21、day-plan 29、day-draft 23）与基线 RGBA 原始字节一致，包括所有带页脚说明的确认弹窗与全部侧边浮层画板；`exports/` 6 张默认导出图与已提交文件一致。
    2. `check-text`：9894 个文字节点字体合规，75 张画板共检查 9371 处文字，缺失 0，与基线相同。
    3. `lint`：56 个错误，与基线逐条一致（按严重度、规则、消息、节点路径比较）；info 由 10317 减到 10315，减少的 2 条都来自已删除的 Popover Detail Spacer。`analyze`：文字样式与基线完全相同；颜色集合相同，只有节点总数少 2（同样来自已删除的 Spacer）。
    4. `check-overlaps`：Components 由 2470 条降到 2367 条，减少的全部是 `Section/Button` Body、`Field/Input` 6 个变体与 74 个色板的 parent-overflow critical，以及 `Field/Input` 压住「Choice」分区的 sibling-overlap；没有新增条目，品牌标志 `Mark` 的描边溢出属于既有问题，仍然存在。goal-detail 少 1 条（Popover Detail 的 Spacer）。day-draft 不变。day-plan 只有「计时中改为已完成」一张画板由 1341 条变为 1354 条，原因是按钮移到右侧后，与遮罩下另一组列表元素重叠，属于弹窗覆盖页面的正常情况。
  - 评审图：`goal-detail-review/`、`day-plan-review/`、`day-draft-review/` 中的 `Components.png` 已重新导出（三份相同）；`day-plan-review/变体_计时中改为已完成.png` 已更新；`总览_状态变体.png` 只替换了这一张的缩略图，替换前核对旧缩略图与基线逐像素一致（LANCZOS 0.4 倍，位置 (1224, 912)）。
  - 待用户确认的已确认画板变化（共 1 张）：[变体_计时中改为已完成.png](../assets/day-plan-review/变体_计时中改为已完成.png)，「保留计时」「停止并标为已完成」由靠左改为靠右，弹窗其余内容不变。

## Answer

用户于 2026-11-16 确认修复结果，包括「day-plan / 变体 / 计时中改为已完成」的按钮由靠左改为靠右。根因与逐项检查见 Comments 检查点 1。

1. **组件集固定布局**：OpenPencil 0.16.0 打开文件时会重排组件集中被实例引用的变体，但不重算组件集的收缩尺寸，所以换行组件集会溢出。构建改为在每个分区渲染后、还没有实例引用时，把组件集一律固定为渲染时的坐标与尺寸；颜色令牌的 `Swatches` 固定为子项实际范围。Components 目录恢复按源码顺序排列。
2. **页脚靠右**：Dialog/Confirm 与 Popover/Panel 的 Footer 改为 `justify: 'end'`，按钮靠右不再依赖页脚说明或 Spacer 占位；有页脚说明时说明靠左。表单弹窗的页脚本来就靠右。
3. **构建实测**：`build.mjs` 第 8 步检查 Components 页的容器包住全部可见子项、组件集变体之间与分区之间互不重叠，不通过则构建失败。
4. **回查**：已确认画板中只有「计时中改为已完成」变化（已获确认）；其余 73 张画板、`exports/` 6 张导出图与修复前逐像素一致；`check-text` 缺失 0；`lint` 错误与基线逐条一致；`analyze` 不变；Components 的 `check-overlaps` 溢出类报告全部消除，没有新增。

产物：
- `docs/design/frontend/planloom.fig`：从零重建。
- 构建脚本 [goal-detail-build](../assets/goal-detail-build/)：`build.mjs`、`components.mjs`、`day-draft-variants.mjs`（删除过期注释）。
- 评审图：三个评审目录中的 `Components.png`，`day-plan-review/` 中的 `变体_计时中改为已完成.png` 与 `总览_状态变体.png`。
