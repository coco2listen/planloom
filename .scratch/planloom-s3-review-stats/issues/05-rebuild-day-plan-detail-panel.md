# 05: 按画板重建日计划详情右栏并抽成共用挂载

Status: resolved
Blocked by: None (can start immediately)

## What to build

这是一张前置重构票。日计划右栏的计划项详情和计划外活动详情会被 S3 的多张票修改：复习关联、处置意愿、确认达标，以及复盘页复用。这一票先把右栏按正式画板重建，并抽成日计划和复盘页都能挂载的组件，后续各票直接在这个组件上增加字段。

2026-11-21 用当前 `main` 打包重跑 S2 严格视觉，「含任务的未来日正式计划」差 63,787 / 60,245 像素。除缺少 `REVIEW` 项外，右栏结构与画板 `day-plan` 0:20158 一带不同：

- 执行状态用原生下拉，画板是状态胶囊。
- 快捷反馈用复选框，画板是标签按钮。
- 缺少未来日期只能填写备注的提示。
- 缺少「实际耗时 / 估计进度」两栏。
- 缺少折叠的「位置、问题与处置意愿」。
- 备注是「编辑备注」链接，画板是行内文本框。
- 计划时段的修改和删除是顶部链接，画板放在「计划安排」中，带编辑图标，并在原位说明不能删除的原因。
- 缺少「AI 安排理由」。

计划项行尾的状态展示也与画板不同。这一票只改展示与交互结构，不改任何接口与业务行为。各状态的具体呈现以 OpenPencil 中 `day-plan` 与 `day-review` 的状态画板为准。

## 验收条件

- [x] Playwright + 打包 JAR：S1、S2 已有的日计划执行、计时、补录、快捷反馈、备注、任务完成等普通快照全部保持通过，期望不变。如需更新期望，先审阅差异，并说明哪些是结构调整带来的变化。
- [x] Playwright + 打包 JAR：用画板数据比对日计划右栏区域，覆盖当天和未来日期，沿用 S1 标定的环境与门槛。两个视口各保存横向溢出为 `0` 的快照。整页画板比对留给 04。
- [x] 右栏抽成可同时挂载在日计划和复盘页的组件，并符合 `docs/engineering/code-structure.md` 的模块布局。
- [x] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- [S3 spec](../spec.md) 实现决策「复盘」（日计划与复盘共享计划外活动详情与执行冲突反馈） · [复盘状态与跨页交互](../../planloom-clarify/issues/42-day-review-state-variants.md) · [日计划状态变体](../../planloom-clarify/issues/28-day-plan-state-variants.md) · [正式画板](../../../docs/design/frontend/planloom.fig)。
- [验收清单](../../planloom-clarify/assets/implementation-acceptance.md) J17（含 `REVIEW` 的画板的前置）。


## Comments

- **Verified** · 普通回归 25/25。JDK 25.0.4.1 下先在 `web` 执行 `npm run build`，再在 `server` 执行 `./mvnw package`。后端打包通过，29 个测试全部通过。Playwright 经 `PLANLOOM_TEST_JAR=../server/target/planloom-0.0.1.jar` 运行 `core-loop`、`dayplan-visual`、`draft-task`、`task-execution`、`unplanned-activity`、`s2-journey`，覆盖发布、计时、补录、重叠冲突后修正重试、快捷反馈、备注作废与恢复、任务完成确认及返回原选中行。状态控件与快捷反馈使用新控件的可访问角色。审阅既有快照差异后，仅更新 `task-execution-browser.json` 内活动任务链接移到独立列所去掉的一个前导空格。
- **Verified** · OpenPencil 核对 `day-plan` 正式画板 `0:16205`、`0:16511`、未来变体 `0:17970`、任务完成变体 `0:20158`、活动详情变体 `0:24915` 与 `day-review` 默认画板 `0:49543`、`0:49848`。真实 HTTP 写入画板对应的计划、时段、状态、反馈与备注后，由 Chromium 截图。比较范围为画板右栏，1440×900 与 1366×768 两个视口的横向溢出均为 0，记录在 `formal-task-details.json`。
- **Verified** · `execution/components/ExecutionDetails.tsx` 统一承载计划项与计划外活动详情，调用方提供对象、区域、命令入口和刷新方法。计划安排写入通过可选的回调挂载，日计划保留返回选中项及滚动位置。复盘由 12 接入。状态胶囊、行内备注和快捷反馈沿用现有写接口与冲突处理。考虑画板已显示「处置意愿」，本票先交付折叠结构，字段写入和冲突画板按 S3 分工由 08 交付。未来日期提示与执行权限由页面关系与服务端动作共同决定。
- **Verified** · 严格视觉使用 macOS 27.2.1、Playwright 1.65.1、Chromium 159.0.8154.6、DPR 1，运行 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1 npx playwright test draft-task.spec.ts -g '日计划详情右栏'`，2/2 通过。1440×900 与 1366×768 的差异像素依次为当天 **6,419 / 5,744**、未来 **6,540 / 4,235**，均低于原有 **7,000** 门槛。对比附有画板、浏览器、差异图及像素计数。带开关的生活计划项详情头部及任务完成确认回归另 2/2 通过，双视口分别为 **861 / 861**（门槛 1,600）与 **4,343 / 4,343**（门槛 7,000）。本票无视觉放行项，整页比对归 04。
