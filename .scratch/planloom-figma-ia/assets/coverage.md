# 文件、Page 与画板覆盖表

以开工时的仓库为盘点范围。用 `rg --files --hidden --no-ignore -g '*.fig'` 重扫，随后以项目锁定的 OpenPencil 0.16.0 展开所有 Page。表中每份清单列有每个顶层节点的名称、ID、类型、宽高和一级区域。正式设计由 goal-detail-build 生成；v3 是第 41 票默认快照检查点，v4 在同一设计上补隐私变体。历史原件仅供追溯。

- 开工时的 `docs/design/frontend/planloom.fig`（[原文件副本](baseline/formal.fig)）· SHA-256 `6a219c5477ef8afc6209bc792028627db8a6932ced63b7919df18eb493bb9c5c`
- `.scratch/planloom-clarify/assets/snapshot-draft/snapshot-v3.fig` · SHA-256 `9fd468ae012eef96acf8eac4e1aac312e6b5d57684a95751622597f3d3d0c4c0`
- `.scratch/planloom-clarify/assets/snapshot-draft/snapshot-v4.fig` · SHA-256 `39c4db99bb815c07d333ae838cc4d4eb76caf23adf5a698fed14e18a42955bf0`

本轮正式文件哈希为 `f08af2a4138db4999b2c1d03201652558beb77e59f991b8c8ae161f65fcae256`。定稿后重新展开的[正式清单](gates/release-inventory.json)与[完整复验](acceptance.md#正式定稿与复验)可和下列开工基线逐一对照。

## 基线与复现

- [正式文件副本](baseline/formal.fig) 和[正式 JSX](baseline/formal.json)。正式文件逐字节匹配上一轮的 base.fig。
- [开工时的完整源](baseline/ticket57-source.tgz)、[实际 JSX](baseline/ticket57.json)、[原有源改动](baseline/preexisting.patch)。开工时的 JSX 以 `node .scratch/planloom-clarify/assets/goal-detail-build/build.mjs --snapshot <输出.json>` 生成，逐字节匹配第 57 票的 final.json。
- 第 57 票的[联合候选](baseline/ticket57-union.fig)加[最后一次设置局部构建](baseline/ticket57-settings.fig)构成像素基线。上轮[原尺寸评审图](../../planloom-clarify/assets/design-review-57/)保持原位。
- CLI 的 pages 命令对惰性加载 Page 返回 nodes=0，且隐藏内部 Canvas。实际采用项目 headless.openDocument 展开所有页，再读取 figma.root.children 和各页的直接子项。计数括号内是标题带「变体」的画板数，其他命名的局部状态、全高和弹层同样在清单内。

| 文件清单 | Page 与 ID | 画板（变体） | 实际尺寸 px | clarify 依据票 | 独立审查 | 实施票 |
|---|---|---:|---|---|---|---|
| [planloom](baseline/planloom-inventory.json) | Components · `0:3` | 1（0） | 3424×17253 | 19、30、46 | [planloom-Components](audits/planloom-Components.md) | 03 |
| [planloom](baseline/planloom-inventory.json) | goal-detail · `0:4` | 34（30） | 1440×900、1366×768、1366×978、3040×2714 | 16、17、54、55 | [planloom-goal-detail](audits/planloom-goal-detail.md) | 05 |
| [planloom](baseline/planloom-inventory.json) | day-plan · `0:5` | 50（46） | 1440×900、1366×768、1440×1012、1366×1012、1440×1252、1440×1240、1440×1236、1440×1076、1440×1140、1440×910、1440×946、1440×1118、1440×1074、1440×1016、1440×1108 | 26、28、42、54 | [planloom-day-plan](audits/planloom-day-plan.md) | 04 |
| [planloom](baseline/planloom-inventory.json) | day-draft · `0:6` | 23（19） | 1440×900、1366×768、1440×878、1366×878 | 27、29、54 | [planloom-day-draft](audits/planloom-day-draft.md) | 04 |
| [planloom](baseline/planloom-inventory.json) | day-review · `0:7` | 35（31） | 1440×900、1366×768、1440×1268、1366×1268、1440×1226 | 31、42、54 | [planloom-day-review](audits/planloom-day-review.md) | 04 |
| [planloom](baseline/planloom-inventory.json) | day-versions · `0:8` | 8（6） | 1440×900、1366×768 | 32、54 | [planloom-day-versions](audits/planloom-day-versions.md) | 04 |
| [planloom](baseline/planloom-inventory.json) | task-detail · `0:9` | 26（22） | 1440×900、1366×768、1366×1261、3040×1088、1440×1261、1440×1375 | 33、54、55 | [planloom-task-detail](audits/planloom-task-detail.md) | 05 |
| [planloom](baseline/planloom-inventory.json) | task-list · `0:10` | 23（19） | 1440×900、1366×768、1366×1074、3040×957 | 34、46、54 | [planloom-task-list](audits/planloom-task-list.md) | 05 |
| [planloom](baseline/planloom-inventory.json) | goal-list · `0:11` | 18（14） | 1440×900、1366×768、1366×457、3040×526 | 35、54 | [planloom-goal-list](audits/planloom-goal-list.md) | 05 |
| [planloom](baseline/planloom-inventory.json) | schedule · `0:12` | 22（18） | 1440×900、1366×768、1366×1895、3040×568 | 36、54、56 | [planloom-schedule](audits/planloom-schedule.md) | 06 |
| [planloom](baseline/planloom-inventory.json) | rules · `0:13` | 21（17） | 1440×900、1366×768、1366×2438、1440×1310 | 37、54 | [planloom-rules](audits/planloom-rules.md) | 05 |
| [planloom](baseline/planloom-inventory.json) | stats · `0:14` | 13（10） | 1440×900、1366×768、1366×1128、1440×1212 | 38、54 | [planloom-stats](audits/planloom-stats.md) | 05 |
| [planloom](baseline/planloom-inventory.json) | settings · `0:15` | 22（19） | 1440×900、1366×768、1366×1033 | 39、52、54、57 | [planloom-settings](audits/planloom-settings.md) | 06 |
| [planloom](baseline/planloom-inventory.json) | setup · `0:16` | 16（14） | 1440×900、1366×768 | 40、54 | [planloom-setup](audits/planloom-setup.md) | 06 |
| [planloom](baseline/planloom-inventory.json) | snapshot · `0:17` | 4（1） | 1440×900、1366×768、1440×3529 | 07、41 | [planloom-snapshot](audits/planloom-snapshot.md) | 06 |
| [planloom](baseline/planloom-inventory.json) | Internal Only Canvas · `0:18` | 0（0） | 空画布 | OpenPencil 内部空画布 | [planloom-Internal-Only-Canvas](audits/planloom-Internal-Only-Canvas.md) | 03 |
| [snapshot-v3](baseline/snapshot-v3-inventory.json) | Components · `0:3` | 1（0） | 3424×16443 | 41 | [snapshot-v3-Components](audits/snapshot-v3-Components.md) | 06 |
| [snapshot-v3](baseline/snapshot-v3-inventory.json) | snapshot · `0:4` | 3（0） | 1440×900、1366×768、1440×3529 | 41 | [snapshot-v3-snapshot](audits/snapshot-v3-snapshot.md) | 06 |
| [snapshot-v3](baseline/snapshot-v3-inventory.json) | Internal Only Canvas · `0:5` | 0（0） | 空画布 | 41 | [snapshot-v3-Internal-Only-Canvas](audits/snapshot-v3-Internal-Only-Canvas.md) | 06 |
| [snapshot-v4](baseline/snapshot-v4-inventory.json) | Components · `0:3` | 1（0） | 3424×16443 | 41 | [snapshot-v4-Components](audits/snapshot-v4-Components.md) | 06 |
| [snapshot-v4](baseline/snapshot-v4-inventory.json) | snapshot · `0:4` | 4（1） | 1440×900、1366×768、1440×3529 | 41 | [snapshot-v4-snapshot](audits/snapshot-v4-snapshot.md) | 06 |
| [snapshot-v4](baseline/snapshot-v4-inventory.json) | Internal Only Canvas · `0:5` | 0（0） | 空画布 | 41 | [snapshot-v4-Internal-Only-Canvas](audits/snapshot-v4-Internal-Only-Canvas.md) | 06 |

## 最终候选逐页对账

| 原文件 / Page | 改版前正式 → 57 → 本轮画板 | 冗余内容清理 | 默认信息密度 | 依据 |
|---|---:|---|---|---|
| planloom / Components | 1 → 1 → 1 | 通过 | 通过 | [逐区原文](audits/planloom-Components.md) |
| planloom / goal-detail | 34 → 34 → 34 | 通过 | 通过 | [逐区原文](audits/planloom-goal-detail.md) |
| planloom / day-plan | 50 → 50 → 51 | 通过 | 通过 | [逐区原文](audits/planloom-day-plan.md) |
| planloom / day-draft | 23 → 23 → 25 | 通过 | 通过 | [逐区原文](audits/planloom-day-draft.md) |
| planloom / day-review | 35 → 35 → 36 | 通过 | 通过 | [逐区原文](audits/planloom-day-review.md) |
| planloom / day-versions | 8 → 8 → 9 | 通过 | 通过 | [逐区原文](audits/planloom-day-versions.md) |
| planloom / task-detail | 26 → 26 → 29 | 通过 | 通过 | [逐区原文](audits/planloom-task-detail.md) |
| planloom / task-list | 23 → 23 → 23 | 通过 | 通过 | [逐区原文](audits/planloom-task-list.md) |
| planloom / goal-list | 18 → 18 → 18 | 通过 | 通过 | [逐区原文](audits/planloom-goal-list.md) |
| planloom / schedule | 22 → 22 → 26 | 通过 | 通过 | [逐区原文](audits/planloom-schedule.md) |
| planloom / rules | 21 → 21 → 22 | 通过 | 通过 | [逐区原文](audits/planloom-rules.md) |
| planloom / stats | 13 → 13 → 15 | 通过 | 通过 | [逐区原文](audits/planloom-stats.md) |
| planloom / settings | 22 → 95 → 111 | 通过 | 通过 | [逐区原文](audits/planloom-settings.md) |
| planloom / setup | 16 → 16 → 16 | 通过 | 通过 | [逐区原文](audits/planloom-setup.md) |
| planloom / snapshot | 4 → 4 → 4 | 通过 | 通过 | [逐区原文](audits/planloom-snapshot.md) |
| planloom / Internal Only Canvas | 0 → 0 → 0 | 无默认元素 | 无默认元素 | [逐区原文](audits/planloom-Internal-Only-Canvas.md) |
| snapshot-v3 / Components | 1（历史） | 历史原貌保留 | 历史原貌保留 | [逐区原文](audits/snapshot-v3-Components.md) |
| snapshot-v3 / snapshot | 3（历史） | 历史原貌保留 | 历史原貌保留 | [逐区原文](audits/snapshot-v3-snapshot.md) |
| snapshot-v3 / Internal Only Canvas | 0（历史） | 无默认元素 | 无默认元素 | [逐区原文](audits/snapshot-v3-Internal-Only-Canvas.md) |
| snapshot-v4 / Components | 1（历史） | 历史原貌保留 | 历史原貌保留 | [逐区原文](audits/snapshot-v4-Components.md) |
| snapshot-v4 / snapshot | 4（历史） | 历史原貌保留 | 历史原貌保留 | [逐区原文](audits/snapshot-v4-snapshot.md) |
| snapshot-v4 / Internal Only Canvas | 0（历史） | 无默认元素 | 无默认元素 | [逐区原文](audits/snapshot-v4-Internal-Only-Canvas.md) |

候选原图与补充视口均可从[对照评审器](review.html)切换。两个目标按原记录分别验收。实施与替代方案见[裁决记录](decisions.md)，静态能力和门禁结果见[集中验收](acceptance.md)。
