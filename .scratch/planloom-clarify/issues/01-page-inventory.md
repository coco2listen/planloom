# 01: 页面清单与页面关系

Type: grilling
Status: resolved
Blocked by: None

## Question

确定 Web 端的全部页面、页面关系与核心页面。待决：候选 P1–P10（见 [requirements-inventory.md](../assets/requirements-inventory.md) §2）是否成立；今日执行与按日期查看日计划能否合并为一个按日期切换的视图（原文 L1234、L2240 禁止另建历史页）；规则/决策是否单独成页（疑点 7）；初始化（F01/F02）是否在 Web 完成；服务停止时用户从哪里看服务状态（疑点 17）；选定 2–3 个代表性核心页面。产出：页面关系图（sitemap）与每页一句话职责。

## Comments

- 第一轮（Q1–Q10）已定：页面、路由、画板与职责见 [sitemap.md](../assets/sitemap.md)；术语写入 `GLOSSARY.md`。待第二轮：主导航结构、默认首页、核心页面选择。
- 第二轮（Q11–Q14）已定：草稿定义去掉「调整草稿」并列入 `_Avoid_`；固定左侧主导航；`/` 按初始化状态进入 `/setup` 或当天 `/day/:date`；核心页面 `day-plan`、`day-draft`、`goal-detail`。详见 [sitemap.md](../assets/sitemap.md)。
- 修订（2026-11-15，用户确认）：[核心页面效果图](16-core-page-visuals.md) 确认的 `goal-detail` 效果图采用顶部居中导航，取代本 ticket 的「固定左侧主导航」；连接状态与「设置」移到顶栏右侧。[sitemap.md](../assets/sitemap.md) 已同步，下方 Answer 中的左侧导航表述以此修订为准。

## Answer

> 部分已被取代（2026-11-21）：与 `/setup`、初始化、初始化接续、接入已有规划空间或 `NOT_INITIALIZED` 有关的结论已由 [ADR 0015](../../../docs/adr/0015-planning-space-auto-provisioning.md) 与 [加减法讨论](../../planloom-trim/issues/01-trim-grilling.md) 需求 1 取代。

页面清单、路由、画板、一句话职责、主导航、默认入口与核心页面见 [sitemap.md](../assets/sitemap.md)；术语（日计划、正式计划、草稿、计划项、执行记录、复盘）见 `GLOSSARY.md`。要点：

- 日计划按日期切换：`/day/:date`（执行与过去日期查询共用，不另建历史页）、`/day/:date/review`、`/day/:date/draft`；正式计划页只显示草稿入口；版本历史与比较为日计划页的侧边抽屉 `day-versions`。
- 其余 Web 页面：`/setup`（全屏，不进主导航）、`/goals`、`/goals/:id`（阶段、里程碑不另建页面）、`/tasks`、`/tasks/:id`、`/schedule`、`/rules`（规则 + 只读决策）、`/stats`、`/settings`。
- HTML 只读快照归为「离线静态产物」，画板 `snapshot`，不是 Spring Boot 路由。
- 不建服务状态页，不建 macOS 原生菜单栏应用；Web 运行期间显示连接状态，断连后停止提交并反馈。
- 固定左侧主导航（参考宽度约 200px）；`/` 按初始化状态进入 `/setup` 或当天 `/day/:date`，不建概览首页。
- 核心页面：`day-plan`、`day-draft`、`goal-detail`；确认后提取统一设计规范，再推进其他页面。`day-review` 在后续页面设计中完整覆盖。
- 本 ticket 新定的设计输入（来源为本 ticket，不是仓库此前已确认）：视觉方向浅色、低饱和、紧凑，优先保证信息层级、对齐和日常操作效率；`day-plan` 在 1440×900 下首屏尽量完整展示 5 个计划项，属优化目标，不得以字号过小、严重压缩内容或损害可读性为代价。仓库当前没有 FIG 文件或设计规范，`docs/design/frontend/planloom.fig` 由「OpenPencil 复现核心页面并提取设计规范」首次创建。

交由其他 ticket 的机制（本 ticket 只定页面归属）：

- 规则在 Web 的可改范围、各确认动作的渠道、初始化的数据安全与确认依据：「用户确认渠道与 MCP 确认依据」「作息、规则与复习」。
- 服务启停、状态检查、快照生成机制与粒度：「HTML 快照与本地服务」。
- 「今天」的日期计算与跨午夜归属：「日计划生命周期」。
- 版本数据、差异计算与追溯机制：数据库设计与 API 草案。
