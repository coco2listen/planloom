# 前端设计索引

## Welcome

[首次引导设计](features/welcome.figcraft)包含 A3 定稿、本地组件（含 `Onboarding/TaskRow` 的 `Trailing` 摘要变体与 `Onboarding/ClientMark`）、`Welcome palette` 与行为说明。路由为 `/welcome`，代码模块为 `setup`。

首次引导链接至作息 `/schedule`、业务日期 `/settings?category=business-day` 和 AI 集成 `/settings?category=ai`。引导未完成时，这些页面通过顶部的返回引导条链接回 `/welcome`。

优化上述页面或功能时，必须复核引导页的状态推导、任务行内值、焦点卡内容和返回引导条。

## Schedule

[作息设计](features/schedule.figcraft)包含主视图、日期面板、统一作息编辑态、合并的规划偏好弹窗、标签管理、配置历史、两种确认、本地组件和行为说明。路由为 `/schedule`，代码模块为 `schedule`。

`dayplan` 通过 `/schedule?date=…&editException=true` 直接打开今天或未来业务日的例外编辑态，通过 `/schedule?date=…` 查看过去的有效作息。`welcome` 的作息任务进入 `/schedule`，引导未完成时通过页面顶部的「返回引导」回到 `/welcome`。返回条沿用 [首次引导设计](features/welcome.figcraft)的组件样式，所需组件已收录在作息设计中。

## 旧版全站设计

尚未归档的功能可查阅[全站设计板](planloom.fig)，该文件作为只读参考。
