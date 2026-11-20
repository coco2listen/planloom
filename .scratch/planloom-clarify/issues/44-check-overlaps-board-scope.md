# 44: check-overlaps 按画板范围

Type: task
Status: resolved
Blocked by: 43

## Question

AFK：给 `docs/design/frontend/tools/check-overlaps.mjs` 加画板范围，使页面设计 ticket（[day-versions 设计](32-day-versions-design.md) 至 [snapshot 设计](41-snapshot-design.md)）中「`check-overlaps` 只跑改动过的画板」可以执行。方案为 [构建与检查提速](43-build-speedup.md) 关闭后用户选定的选项 1；不做基线差异（选项 3）。

背景：`analyze overlaps` 只能按页面分析，没有画板参数。每页约 14 秒，耗时不是问题；问题是报告量（day-plan 页 19140 条、day-review 页 4924 条），而且工具只按「类别 · 节点 A / 节点 B」汇总整页。ticket 42 只能人工逐画板对照默认画板，从整页报告里挑出新画板多出的类别。

待完成：

1. 分析仍按页面进行，删除线例外的三条判定不变。每条报告按其节点所属的顶层画板归组。
2. 参数与 `check-text.mjs` 一致：
   1. `--boards <画板名…>`：只输出所列画板；
   2. `--changed <基线快照.json> <新快照.json>`：只输出生成 JSX 有变化的画板，判定沿用 `jsx-diff.mjs`（Components 分区、令牌或图标有变化时输出该页全部画板）；
   3. 不带范围参数时输出整页，行为与现在相同。
3. 输出：每张所选画板一行报告总数，下面按「类别 级别 · 节点 A / 节点 B」汇总，删除线例外仍逐条列出。所列画板不在该页时报错退出。
4. 验收：
   1. 不带范围参数时，在 `16a655c` 之后的完整构建上运行 day-plan、day-draft、day-review 三页，输出的总数、删除线例外与类别汇总都与改造前相同；
   2. 用 `--boards` 选出的各画板报告条数之和，等于整页中归属这些画板的报告条数；
   3. 在 `--pages` 构建的临时文件上 `--changed` 可用。
5. 更新 map Notes 构建流程第 3 步中 `check-overlaps` 的说明。

## Answer

2026-11-17 完成（AFK）。仅修改 `docs/design/frontend/tools/check-overlaps.mjs`；`planloom.fig` 与构建脚本不变。

1. **范围与输出**：新增 `--boards <完整画板名…>`、`--changed <基线快照.json> <新快照.json>`，同时指定时取并集；不指定范围时输出整页。每张所选画板先输出报告总数，再按「类别 级别 · 节点 A / 节点 B」汇总未豁免报告，删除线例外与不予豁免的候选仍逐条列出。分析始终按整页运行。
2. **画板归属**：按 `nodeA` 的顶层祖先 ID 归组，不按重复的节点名匹配；跨画板报告归 `nodeA` 所属画板，只计一次。验收的三页没有跨画板报告。用 `headless.mjs` 一次读取原文件并获取节点归属与候选边界，避免大量节点数据通过 CLI stdout 时被截断；删除线例外的三条判定表达式保持原样，去掉删除线后的复查仍在临时副本上运行，副本使用后清理。
3. **快照语义**：直接复用 `jsxDiff`。全量快照中的变化只选取当前页面的画板；Components 分区、令牌或图标摘要变化时选择该页全部画板。仅删除画板不选择已不存在的画板。显式指定其他页面或不存在的画板、当前页快照中的变化画板不在文件内时，以状态码 `2` 退出；未知参数、重复参数、空 `--boards` 与数量错误的 `--changed` 同样报错。没有变化时正常退出且不输出任何画板报告。

**Verified**：

- 本次执行 `build.mjs --out <完整临时.fig>`，179.3 秒从零完整重建，构建实测全部通过。在该文件上分别运行旧版与新版检查器（`node <check-overlaps.mjs> <完整临时.fig> <页面名>`）：下表各页总数一致；把新版逐画板类别计数重新合并后，与旧版每个「类别、级别、节点名称对」的计数完全一致；删除线候选的逐条判定与文字内容也完全一致。另在开始任务时仓库中的 `planloom.fig` 上运行旧版与新版，同样全部一致，且报告总数、各类别计数、删除线记录与本次完整重建相同。

| 页面 | 顶层画板 | 报告总数 | 未豁免类别汇总项 | 删除线例外 |
| --- | --- | --- | --- | --- |
| `day-plan` | 32 | 19140 | 2907 | 0 |
| `day-draft` | 23 | 14300 | 2030 | 110 |
| `day-review` | 22 | 4924 | 1193 | 0 |

- 独立读取三页原始 `analyze overlaps --json` 报告，并从各顶层画板向下收集节点 ID：全部 38364 条报告的归属计数与新版每张画板计数一致，且原始返回条数等于 `summary.overlapCount`，未被 `--limit` 截断。
- `--boards` 在三页各选择首尾两张画板：分别输出 `day-plan` 2167 条、`day-draft` 308 条、`day-review` 165 条；每张画板的完整输出块与整页输出中对应块逐字一致。
- 从真实生成的 JSX 快照制作旧快照夹具，模拟 `day-draft` 与 `day-review` 各一张画板变化：分别只输出当前页的 243 条、100 条报告；另一页变化不会混入；`--boards` 与 `--changed` 的并集只输出两张所选画板的 308 条。相同快照、只删除画板均输出空选择；Components、令牌、图标三种共享变化分别选中 `day-review` 全部 22 张画板与 4924 条报告。不存在的画板、跨页显式名称、变化画板缺失与非法参数均按预期报错。
- 真实执行 `build.mjs --pages day-draft --out <临时.fig> --snapshot <新快照.json>`，118.9 秒完成，构建实测全部通过。该临时文件上的 `--changed` 输出一张画板 243 条，并集输出两张 308 条，共享组件变化输出全页 23 张 14300 条；逐画板输出与完整文件对应块逐字一致。
- `node --check docs/design/frontend/tools/check-overlaps.mjs`、`git diff --check` 通过；输入 `planloom.fig` 的 SHA-256 在全部检查前后相同。

map Notes 的构建流程已更新。没有新增决策或待细化事项；[day-versions 设计](32-day-versions-design.md) 的此项阻塞已解除。
