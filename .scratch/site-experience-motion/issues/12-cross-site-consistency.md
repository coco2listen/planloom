# 12 跨页状态、焦点、文案与动效一致性

Status: resolved
Blocked by: 05, 06, 07, 08, 09, 10, 11

集成收口。[共用规格](../spec.md) · [依赖与覆盖](../delivery.md)

## 交付结果

把已验证的旅程串联，核对适用状态、现有组件、反馈及动效连续性。

覆盖责任为 SH05。关联验收覆盖 全部、Web、行。

## 验收条件

- [x] 按逐行矩阵及六类动效检查所有适用入口的按下、悬停、焦点、数值、内容替换、进入退出、手势及恢复。对照现有 ReUI、shadcn/ui 和浅色令牌，记录系统深色造成的局部差异，修复影响可读性的状态。
- [x] 在写入忙、局部读取、明确失败、结果待核实和撤销混合场景检查文案与屏幕阅读器语义。先用 Chromium 可访问树与焦点快照核实；报告只出现一次的状态事件，活区稳定，输入控件位置不跳动。
- [x] 默认和减少动态分别完成全部代表性交互，输入或退出不等待动画；缩短或去除无目的的自有动效，现有组件行为和生效边界保持。关闭旧面板不会遮挡新内容点击。

- [x] 复核两个自有 thumb「包含已归档」「标记为复习」及作息保存 spinner，分别观察正在发生的状态、减动态静态反馈和中断后恢复。[B08](../assets/spec-chromium/reduced-states.json)

## 证据

[状态变化规格](../spec.md#状态变化与动效)、[两轮顾问发现](../advisor-findings.md)。

## Comments

依赖工单联验时，用 `9e6e22f6` 的实际打包 JAR 重跑 B08 原观察。作息保存 spinner 在默认偏好仍旋转，reduce 下已变为 `animation-name: none` 和 `0s`。两个自有 thumb 在 reduce 下仍分别使用 `0.12s` 和 `0.15s` 的移动，待 12 修复并检查按下、状态切换、静态忙态和中断恢复。原 B08 基线保持。[集成中间观察](../assets/implementation/12/b08-interim.json)。

01–11 已合入，于 `814dc748` 分派最后一个独立 worktree。跨页状态的原始证据按各工单链接复用，12 核对共用体验和动效。全套集成回归及 07 两视口严格画板在代码合入后复跑。

12 的 `c7b9127a` 合入 `c4649612`。复盘确认提交中使用可聚焦的不可用状态，按 Enter 和 Escape 保持单次请求与焦点。作息主状态区按真实进度播报，reduce 下两个自有 thumb 即时切换，自有忙态图标保留静态提示。首轮全量有一条作息旧快照遗漏了「已保存」播报。对比发现实际结果是相同原键、相同请求体、相同计划版本和单条状态后，`f6508b53` 同步了快照，相关 4 项已通过。[覆盖表](../assets/implementation/12/coverage.md) · [原差异](../assets/implementation/12/schedule-uncertain-save-before-baseline-update.json) · [专项复跑](../assets/implementation/12/planloom-final-schedule-announcement.log)。

## Answer

01–12 已在 `coco8talk/site-experience-motion@f6508b53` 验收。12 的直接证明覆盖 B08 两种动效偏好、复盘忙态焦点、单次状态播报、计时文本、原 B10 的中断与重开、系统深色模拟下的浅色令牌和视口切换。56 个 Web 行及 6 个本地行与交付索引逐条对账。

最终 `npm run verify` 退出 0。打包 Chromium 307 项通过，默认跳过的 07 严格用例另强制通过两视口，各 0 像素差异。JUnit 73 项、Web 单测 1 项、本地 34 项、正式 profile 时钟及隔离 launchd 启动和启动恢复通过。最终 JAR 的 Inspector 投影与 11 一致。首次全量的唯一差异是保存状态旧快照，已归档差异及复跑。真实触点、VoiceOver、正式 after 性能与真实安装留 13。[逐项覆盖与结果](../assets/implementation/12/coverage.md) · [完整最终日志](../assets/implementation/12/planloom-step3-final-rerun.log) · [原始性能前态](../assets/performance/README.md)。
