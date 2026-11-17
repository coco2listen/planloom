# 44: check-overlaps 按画板范围

Type: task
Status: open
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
