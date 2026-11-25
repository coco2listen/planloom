# 01: 归档引导页设计并更新设计文档

**What to build:** 引导页的定稿设计和它的约束进入项目的正式设计文档，后来的开发者或智能体能从设计索引找到 welcome 的设计文件、路由、依赖的功能页，并知道优化作息页、业务日期或 AI 集成时必须回头复核引导页。见 [spec](../spec.md)「文档与设计资产」。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 通过 FigCraft MCP 将「21 A3 · 定稿」、它用到的本地组件（含 `Welcome palette` 变量）和行为说明另存为正式设计。归档只包含上述内容。定稿原件、A1、A2 与 lo-fi 比较稿可在提交 `a35bf7c4` 中查阅。用 FigCraft 重新打开归档并截图，确认画板、组件实例与 logo 正常渲染。见[首次引导设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/welcome.figcraft)
- [x] 新建 `docs/design/frontend/README.md`：welcome 条目链接设计文件，写明路由 `/welcome`、代码模块 `setup`、依赖的功能页（`/schedule`、`/settings?category=business-day`、`/settings?category=ai`）与复核约束（状态推导、行内值、焦点卡、返回引导条）
- [x] AGENTS.md「Frontend design」把功能设计文件格式由 `.fig` 改为 `.figcraft`，并同步索引说法；保持全英文
- [x] `GLOSSARY.md`「首次引导」改为单页引导页的定义
- [x] `docs/design/frontend/page-layout.md` 的 `setup` 一行按 spec 修订。五步向导的布局草案已作废，历史记录见提交 `a35bf7c4`
- [x] 不修改代码；不保存或覆盖任何 `.fig`

## Comments

- 使用 FigCraft MCP 另存后关闭并重新打开。归档包含「21 A3 · 定稿」「10 Components (local)」「30 Behavior notes」，打开后显示 A3。A3 的 1440 × 900 截图和图层树与原稿逐字节一致，组件实例、透明 logo 和 16 个 `Welcome palette` 变量均已核对。已移除包含比较稿的旧自动保存版本。
- 设计索引与布局文档的链接可解析，`git diff --check` 通过。已用 SHA-256 核对原始设计稿与 `planloom.fig`。
- `npm run verify` 在 Chromium 回归中有 159 项通过、1 项跳过、1 项失败。失败的既有快照用例 `permanent-execution-deletion.spec.ts:207` 报 `apiRequestContext.fetch: Timeout 10000ms exceeded.`，同一打包 JAR 单 worker 复跑通过。验证脚本末尾的隔离 launchd 和工作区启动恢复检查已分别补跑通过。
