# 前端设计索引

## Welcome

[首次引导设计](features/welcome.figcraft)包含 A3 定稿、本地组件（含 `Onboarding/TaskRow` 的 `Trailing` 摘要变体与 `Onboarding/ClientMark`）、`Welcome palette` 与行为说明。路由为 `/welcome`，代码模块为 `setup`。

首次引导链接至作息 `/schedule`、业务日期 `/settings?category=business-day` 和 AI 集成 `/settings?category=ai`。引导未完成时，这些页面通过顶部的返回引导条链接回 `/welcome`。

优化上述页面或功能时，必须复核引导页的状态推导、任务行内值、焦点卡内容和返回引导条。

## Schedule

[作息设计](features/schedule.figcraft)对应 `/schedule` 和 `schedule` 模块。作息页是单页，始终可编辑：左栏的模板卡片包含 24 小时总览条、专注与休息时长、星期切换，以及以日界点为基准的每小时网格；右栏吸附在视口内，放活动标签折叠区和规划偏好入口。格子浮层、多选、拆分、恢复整点网格、星期覆盖、未配置时的建议虚影、规划偏好弹窗、未保存栏与离开确认、共享连接与保存恢复都在这一页内完成。设计还包括首次引导返回、本地组件和行为说明。规则见 `.scratch/schedule-template-only/spec.md`「修订：单页网格改版」。

作息页按[首次引导设计](features/welcome.figcraft)的风格重画（暖白底、浅色大圆角卡片、深青主按钮），其他页面仍是旧风格，两者暂不一致。

`welcome` 的作息任务进入 `/schedule`，引导未完成时通过页面顶部的「返回引导」回到 `/welcome`。返回条沿用首次引导设计的组件样式，作息设计已收录所需组件。

按 ADR 0017，活动标签中的例外日期将链接到 `/day/<业务日期>`，`dayplan` 模块将在当日页面提供「调整当日作息」入口。日计划尚无 `.figcraft` 设计文件，「调整当日作息」缺少设计稿。当前实现的日期面板布局记录在[页面布局与滚动规范](page-layout.md#侧栏吸附)。

## 旧版全站设计

尚未归档的功能可查阅[全站设计板](planloom.fig)，该文件作为只读参考。
