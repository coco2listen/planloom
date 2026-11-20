# 45: 过高画板分段导出

Type: task
Status: resolved
Blocked by: None

## Question

AFK：让 `docs/design/frontend/tools/` 的检查工具能导出超过 headless 上限的画板。方案为 [task-list 设计](34-task-list-design.md) 检查点 2 后用户选定的选项 1（另两项为压缩新组件高度、Components 改两栏排布，未采用）。

背景：ticket 34 新增 `Filter/Button`、`Menu/Option`、`Toast/Action` 三个分区后，Components 根框为 3424×15132，`headless.mjs` 的 `exportPng`（scale 1）导出时 canvaskit `RuntimeError: Aborted()`。副本实测：3424×14906 可以导出，3424×15132 不行；基线 3424×14402 可以。`check-text.mjs` 与 `compare-boards.mjs` 都经 `exportPng` 导出整张画板，所以 ticket 34 定稿时 Components 的全量文字检查与 RGBA 逐像素比对无法执行；之后各页面 ticket 新增组件，Components 还会继续增高。

待完成：

1. `headless.mjs`：高度超过阈值（建议 12000px）的画板按纵向分段导出，只在内存中进行，不写回 `.fig`；阈值以下的画板沿用现有整张导出，输出逐字节不变。
2. `check-text.mjs`：分段画板逐段检查文字区域（按段的偏移换算坐标，跨段的文字归入完整包含它的段，或用重叠段避免切断），输出格式与现在相同；写出的 PNG 可以是分段文件。
3. `compare-boards.mjs`：分段画板逐段比较 RGBA；两边尺寸不同时照常报告不一致。需要时能只比较基线画板范围内的区域（新增分区使 Components 变高时，用于证明原有区域不变）。
4. 一个进程只打开一个文件的限制不变。
5. 验收：
   1. 在 `HEAD` 的 `planloom.fig`（Components 3424×14402）上，分段导出拼接后的 RGBA 与整张导出逐字节相同，`check-text` 的已检查、可视范围外与缺失计数与改造前相同；
   2. 阈值以下的画板，`check-text` 与 `compare-boards` 的输出与改造前相同；
   3. 在 ticket 34 的 `--pages task-list` 临时构建（Components 3424×15132）上，`check-text` 与 `compare-boards` 能完成，Components 文字缺失 0。
6. 更新 map Notes 构建流程中检查工具的说明。

## Answer

2026-11-17 完成（AFK）。修改 `docs/design/frontend/tools/headless.mjs` 与 `compare-boards.mjs`；`check-text.mjs`、`planloom.fig` 与构建脚本不变。实现没有采用「平移画布、按段渲染」，原因见第 1 条；所有验收项按原文通过，产出整张 PNG（不分段文件），因此 `check-text` 不需要按段换算坐标。

1. **为什么不按段渲染**：在 `HEAD` 的 Components（3424×14402）上实测，按 12000 平移画布分两段渲染时，第 1 段与整张导出逐字节相同；第 2 段有 385 行、7220 个字节不同，最大差值 42/255，集中在文字行。原因推断为：整张导出时设备坐标约为 24000–28800，float32 的舍入粒度比分段时粗，字形的亚像素定位与抗锯齿随之不同。分段起点取 8 的倍数（抖动图案周期）也无法消除，所以分段渲染不能满足验收 5.1 的逐字节相同。
2. **实际做法**：CLI 先把画板按 2 倍分辨率画到整张表面，截图后再缩小；ticket 中实测 3424×14906 能导出、3424×15132 时 `Aborted()`。原因推断为截图又复制一份 2 倍像素，导致 wasm 堆分配失败，**未证实**。`exportPng` 对高于 `TALL_HEIGHT`（12000）的画板改走 `exportTall`：同样画到整张 2 倍表面，矩阵与 CLI 相同，但不截图，而是每 512 行用与 CLI 相同的线性插值缩小，拼成整张预乘像素后按 PNG（quality 100）编码。只在内存中进行，不写回 `.fig`；只支持顶层画板。不高于 12000 的画板仍走原来的 `io.exportContent`。调用方接口不变。
3. **上限**：2 倍表面需要一整块连续内存。把 Components 在内存中加高，宽 3424、高 20000 至 32000 时，以下两种情况都能连续导出两次并解码：新进程直接导出；先导出 8 张其他画板再导出。`MAX_TALL_PIXELS` 取 3424×26000 的面积，低于 Pillow 的 `MAX_IMAGE_PIXELS`（89478485，`check-text.py` 读取超过该像素数的 PNG 时会告警），超过时报错并说明处理方式（先压缩画板，或重新实测后调整），不会出现不确定的 `Aborted()`。task-list 使 Components 增高 730；按这个增速，剩余页面 ticket 完成后仍远低于上限。
4. **`compare-boards --base-area`**：新画板宽高都不小于基线时，只比较新画板左上角与基线同尺寸的区域，相同即算一致，并输出「基线范围内一致」；区域内有差异时报告差异像素数；新画板更小时照常报告尺寸不同。不带此选项时行为不变。
5. 一个进程只打开一个文件的限制不变。

**Verified**：

- 5.1：在 `HEAD` 的 `planloom.fig` 上运行改造前与改造后的 `check-text`，全部 129 张画板的输出除用时外逐行相同；其中 Components 为 3424×14402，已检查 998 处、可视范围外 0 处、缺失 0 处。两次写出的 129 个 PNG 逐字节相同，含 Components（经 `exportTall` 导出），用 PIL 解码后的 RGBA 也相同。
- 5.2：`compare-boards <HEAD.fig> <HEAD 副本.fig>` 改造前后输出除用时外相同，均为一致 129、不一致或缺失 0。阈值以下画板的 PNG 逐字节相同，结果同上。
- 5.3：`build.mjs --pages task-list --out <临时.fig>` 在当前工作区构建完成（Components 3424×15132），用时 132 秒，构建实测全部通过。改造前的 `check-text` 在该文件上 `RuntimeError: Aborted()`，退出码 1。改造后的 `check-text` 检查 21/21 张画板，Components 已检查 1026 处、可视范围外 0 处、缺失 0 处，退出码 0。`compare-boards <HEAD.fig> <临时.fig> --boards Components --base-area` 输出「基线范围内一致（3424×14402 / 3424×15132）」，退出码 0，说明 ticket 34 新增的分区都在原有区域下方，原有区域没有变化。不带 `--base-area` 时报告尺寸不同，退出码 1。
- 上限报错：内存中加高到 3424×28001 时按预期报错；上限降到 3424×26000 后复测，先导出其他画板再导出 3424×26000 两次正常、3424×26001 报错。
- **Not Verified**：高于 15132 的画板只实测了 `exportPng` 与解码，没有跑完整的 `check-text`、`compare-boards`。
- `node --check`（两个文件）与 `git diff --check` 通过；`docs/design/frontend/planloom.fig` 与 `HEAD` 相同。

map Notes 的构建流程已更新。没有新增决策或待细化事项；[task-list 设计](34-task-list-design.md) 的此项阻塞已解除，它的定稿检查可以执行。
