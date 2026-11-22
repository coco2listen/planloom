# 01: 归档引导页设计并更新设计文档

**What to build:** 引导页的定稿设计和它的约束进入项目的正式设计文档，后来的开发者或智能体能从设计索引找到 welcome 的设计文件、路由、依赖的功能页，并知道优化作息页、业务日期或 AI 集成时必须回头复核引导页。见 [spec](../spec.md)「文档与设计资产」。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 通过 FigCraft MCP 把 `.scratch/welcome-redesign/planloom-welcome-v3.figcraft` 中「21 A3 · 定稿」、它用到的本地组件（含 `Welcome palette` 变量）与行为说明另存为 `docs/design/frontend/features/welcome.figcraft`；不含 A1、A2 比较稿与 lo-fi 页；用 FigCraft 重新打开新文件并截图，确认画板、组件实例与 logo 正常渲染
- [ ] 新建 `docs/design/frontend/README.md`：welcome 条目链接设计文件，写明路由 `/welcome`、代码模块 `setup`、依赖的功能页（`/schedule`、`/settings?category=business-day`、`/settings?category=ai`）与复核约束（状态推导、行内值、焦点卡、返回引导条）
- [ ] AGENTS.md「Frontend design」把功能设计文件格式由 `.fig` 改为 `.figcraft`，并同步索引说法；保持全英文
- [ ] `GLOSSARY.md`「首次引导」改为单页引导页的定义
- [ ] `docs/design/frontend/page-layout.md` 的 `setup` 一行按 spec 修订；不并入 `.scratch/welcome-redesign/page-layout-revision.md`
- [ ] 不修改代码；不保存或覆盖任何 `.fig`
