# 43: 构建与检查提速

Type: task
Status: resolved
Blocked by: 42

## Question

AFK：按 [day-review 状态变体](42-day-review-state-variants.md) 之后用户选定的方案 1，改造 [goal-detail-build](../assets/goal-detail-build/) 与 `docs/design/frontend/tools/`，让页面设计 ticket 的迭代不再每轮从零重建完整的 `planloom.fig`。`planloom.fig` 仍是唯一产物，仍只由构建脚本从零重建；不拆分文件，不改画板内容。

背景：ticket 42 时一次完整循环约 26 分钟（重建 9.4 分钟：Components 约 2.2 分钟、98 张画板渲染约 5.3 分钟、插槽与实测约 1.5 分钟；`check-text` 99 张画板约 16 分钟），该 ticket 共跑 5 次。主要成本是每次 `tool`、`eval`、`export` 都启动一个 OpenPencil 进程并加载整个文件，次数与单次成本都随画板数增长。

待完成：

1. `build.mjs --pages <页面…>`：只构建 Components 与所列页面（含其状态变体），实测只针对所构建的画板；不带 `--pages` 时行为不变。带 `--pages` 时拒绝写入 `docs/design/frontend/planloom.fig`，避免用不完整的文件覆盖产物。
2. 批量渲染：一次进程渲染多张画板（例如先渲染到容器再移出），减少整文件加载次数。
3. 检查只跑必要的画板：把本轮用过的生成 JSX 快照（全部画板与 Components 分区）与 RGBA 逐像素比对脚本收进工具目录；`check-text` 支持指定画板或只检查生成 JSX 相对基线有变化的画板，文字区域改为一次 `eval` 取回全部画板。
4. 验收：
   1. 完整重建的 99 张画板与 `16a655c` 构建结果 RGBA 原始字节一致，生成 JSX 逐字一致，`exports/` 不变，`build.mjs` 全部实测通过。
   2. `--pages` 构建出的画板与完整构建中的同名画板逐像素一致。
   3. 全量 `check-text` 结论与改造前相同（字体合规、缺失 0），`lint` 与基线逐项相同。
   4. 记录改造前后的耗时：完整重建、单页 `--pages` 构建、全量与按变化范围的 `check-text`。
5. 更新 map Notes 的构建说明，使后续页面设计 ticket 按新流程执行。

## Answer

2026-11-17 完成（AFK）。`planloom.fig` 仍是唯一产物，仍只由构建脚本从零重建；画板内容与生成 JSX 未改。

1. **`build.mjs`**
   1. `--pages <页面…>`：只创建并构建 Components 与所列页面，各项实测（导航居中、三栏对齐、悬停说明、局部状态汇总板固定尺寸）只针对所构建的画板，Components 检查始终执行。按真实路径拒绝写入 `docs/design/frontend/planloom.fig`，相对路径、绝对路径与符号链接都会被识别（已逐一验证）。
   2. 批量渲染：每个页面只调用一次 `render`，各画板渲染进不用自动布局的临时容器 `Batch`，再用一次 `eval` 按登记顺序移到页面并放到登记坐标。另外三处合并：`lint_fix` 合并为一次调用，后处理中的只读实测合并为一次 `eval`，Components 各分区的根框 ID 由上一分区的固定脚本返回并核对（省掉每个分区一次 `find`）。
   3. `--snapshot <file.json>`：写出全部画板与 36 个 Components 分区的生成 JSX，以及令牌、图标文件摘要；不启动 OpenPencil。
2. **`docs/design/frontend/tools/`**
   1. `openpencil.sh --script <file.mjs>`：在同样的 PingFang SC 预加载环境中运行脚本。
   2. `headless.mjs`：照抄 CLI `export --node` 与 `eval` 的加载、布局与导出步骤，一个进程只加载一次文件。限制：一个进程只能打开一个文件。不同文件的节点 ID 会重复（如 `0:6`），渲染缓存按 ID 命中时会把前一个文件的矢量画到后一个文件上。这是本 ticket 中途实测发现的：初版比较工具在同一进程中打开两个文件，Components 画板误报 23432 个像素不同；改为每个文件一个子进程后，相关比较全部重做。
   3. `check-text.mjs`：经 `headless.mjs` 只加载一次文件；文字区域一次 `eval` 取回全部所选画板；新增 `--boards` 与 `--changed <基线快照> <新快照>`，原有的前缀参数保留。
   4. `jsx-diff.mjs`：比较两份快照，列出变化的画板与分区。Components 分区、令牌或图标输入有变化时，判定为需要检查全部画板，因为画板 JSX 只按名称引用组件。
   5. `compare-boards.mjs`：两个文件各在一个子进程中导出，按「页面 / 名称」配对，比较 RGBA 原始字节。
   6. `lint-diff.mjs`：按规则、级别、消息与节点路径逐项比较 `lint`。经管道读取 `openpencil lint --json` 时输出会截断在 64 KiB，所以改为写入文件后读取。

验收（基线为 `16a655c` 脚本的完整重建；先核对过该基线与已提交的 `planloom.fig`，99 张画板逐像素一致）：

1. **完整重建**：新脚本的 99 张画板（含 Components）与基线 RGBA 原始字节一致；生成 JSX 的 36 个分区、98 张画板与 `16a655c` 构建模块生成的逐字一致；8 张 `exports/` 默认导出图从新构建重新导出后与仓库文件逐字节相同；`build.mjs` 全部实测通过。
2. **`--pages`**：`--pages day-review` 的 Components 与 day-review 页 22 张画板，以及 `--pages goal-detail day-plan` 的 Components、goal-detail 21 张与 day-plan 32 张画板，都与完整构建中的同名画板逐像素一致。两次构建覆盖了按页面过滤的全部实测分支，包括局部状态汇总板、悬停说明、增补变体与三栏计数。
3. **`check-text`**：新版全量运行于基线文件，99 张 PNG 与旧版逐张调用 CLI 导出的结果逐字节相同，逐画板报告逐行相同（字体 13554 个文字节点、不合规 0，文字缺失 0）。`lint`：13998 条（56 个错误）与基线逐项相同。
4. **`--changed`**：只改两张画板时只检查这两张；改一个 Components 分区或令牌摘要时判定为全部画板。

耗时（本机 15 核；旧版全量 `check-text` 运行期间另有新版构建并行，旧版数字可能略偏高）：

| 项目 | 改造前 | 改造后 |
| --- | --- | --- |
| 完整重建 | 554.8 s（画板 5.5 分钟） | 185.2 s（画板约 45 s，Components 约 97 s） |
| 单页 `--pages day-review` | 无 | 125.7 s（Components 约 100 s） |
| `--pages goal-detail day-plan` | 无 | 133.7 s |
| 全量 `check-text`（99 张） | 979.4 s | 66.0 s |
| `check-text --changed`（2 张） | 无 | 5.6 s |
| 完整构建逐像素比对（99 张） | 无 | 约 86 s |

剩余主要成本是 Components 页：36 个分区每个都要先渲染、再固定组件集，各需加载一次整个文件，这一步不能合并，因为必须赶在后续分区引用这些组件之前完成。如需继续提速，可缓存 Components 阶段的结果文件，按分区 JSX 与令牌摘要命中；本 ticket 未做。`check-overlaps.mjs` 未改，仍按页面运行。

map Notes 的构建说明已改为新流程。
