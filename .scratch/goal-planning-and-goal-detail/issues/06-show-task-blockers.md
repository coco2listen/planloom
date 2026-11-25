# 06: 仅在被阻塞的任务行上提示前置任务

**What to build:** 目标详情平铺列表继续显示 A 和 B，用户在 B 的任务行上看到它正在等待哪个前置任务。

**Blocked by:** 03 · 目标详情平铺全部关联任务

**Status:** resolved

- [x] 真实 Chromium 中，A 未完成时 A、B 两行都正常显示，只有 B 显示「被 A 阻塞」。A 完成并刷新后两行仍正常显示，B 的阻塞提示消失。
- [x] 多个未完成的直接前置任务均可查看。已完成的前置任务不再显示为阻塞，已取消的前置任务仍显示为未满足依赖。
- [x] 跨目标前置任务可在阻塞提示中引用。目标任务列表仅按当前归属取数，阶段与里程碑归属本身不产生依赖。
- [x] 阻塞提示和任务状态均以服务端当前事实为准，沿用既有日计划依赖规则。

原始需求 11。 [规格](../spec.md)

## Comments

2026-11-25 验收使用隔离规划空间、打包服务和真实 Chromium。修复前 API 正常返回两项当前归属的任务，任务详情也返回正确的依赖。目标详情两行均可见，缺少 B 的提示。经评审，现有列表通过 `includeUnmetPredecessors=true` 在同一个读事务中多读一次批量直接依赖，使用日计划的满足判断。普通列表读取仍省略扩展字段。[契约覆盖](../../planloom-clarify/assets/api-coverage/goal-planning-06-unmet-predecessors.md)

1. 通过。两行同时出现时只有「验证订单接口」显示「被 实现订单接口 阻塞」。正式任务完成 API 写入后刷新，A 的状态变为已完成，A、B 两行仍在，B 的阻塞提示消失。
2. 通过。B 同时列出两个未满足的直接前置名称，含已取消且归档的前置。已完成的 A 与间接前置均没有出现在提示里。
3. 通过。跨目标名称仅出现在阻塞文字中。当前目标列表保持三条任务行和三个任务入口。同在「核对」阶段与里程碑中的「并行核对用例」无阻塞，尽管该阶段有前序阶段。
4. 通过。Chromium 使用扩展请求的响应对照所显示的状态与前置名称，普通请求回读省略扩展字段，前置满足情况与任务详情一致。扩展结果意外缺失时显示可重试的失败状态，恢复真实读取后用户能再次看到任务列表。两条日计划依赖回归均通过。

[Chromium 用例](../../../web/tests/goal-tasks-browser.spec.ts) [期望快照](../../../web/tests/expected/goal-tasks-blockers.json) [日计划回归](../../../web/tests/draft-task.spec.ts)

ReUI 方案沿用操作型记录详情的平铺分区和紧凑密度。每行保持任务名、归属与右侧状态，在左侧归属下补充可换行的阻塞文字。数据区延续加载骨架、带入口的空状态、失败与重试，不新增动效。

1. 组件沿用现有安装。 [状态 Badge 预览](https://reui.io/components/badge?ref=mcp)
2. 未添加动效。
3. 加载、空状态、失败重试、未阻塞、单项阻塞和多项阻塞均验证通过。
4. ReUI 审计清单和 C1–C4 无需修复。FigCraft D33–D35 与 Chromium 截图已核对，390 px 视口横向溢出为 0 px。Web 构建、类型检查和 Vitest 通过。仓库没有 Web lint 配置。后端 `mvn verify` 72 项通过，PMD 仍输出基线已有的工具告警。 [设计索引](../../../docs/design/frontend/README.md#goals)
5. 无设计偏差。

### 评审复验（2026-11-25）

首轮阻塞用例采用 D34 画板上的任务名称与直接依赖方向，同时保留同阶段、同里程碑而无依赖、跨目标、多项直接前置和窄屏覆盖。目标任务区的 Chromium 截图与 FigCraft MCP 直接导出的 D34 PNG 做 `pixelmatch` 比对。在 98,880 个像素中，正常差异 1,182 px，向右偏移任务行 8 px 的差异为 2,699 px，容差定为 1,600 px。同一测试记录窄屏 `documentElement.scrollWidth - documentElement.clientWidth` 为 0 px。恢复失败的任务读取前，由另一渠道完成并行任务。旧包重试时任务行已更新、目标进度仍是 1 / 3，修复包同页重试后读到任务完成状态和 2 / 3 进度。

[D34 正式导出](../../../docs/design/frontend/exports/goal-detail-D34-1440.png) · [像素容差快照](../../../web/tests/expected/goal-tasks-D34-pixels.json) · [重试快照](../../../web/tests/expected/goal-tasks-retry.json)
