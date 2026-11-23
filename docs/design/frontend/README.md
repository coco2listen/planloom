# 前端设计索引

## Welcome

[首次引导设计](features/welcome.figcraft)包含 A3 定稿、本地组件（含 `Onboarding/TaskRow` 的 `Trailing` 摘要变体与 `Onboarding/ClientMark`）、`Welcome palette` 与行为说明。路由为 `/welcome`，代码模块为 `setup`。

首次引导链接至作息 `/schedule`、业务日期 `/settings?category=business-day` 和 AI 集成 `/settings?category=ai`。引导未完成时，作息页通过标题旁的「首次引导 › 作息」面包屑胶囊返回 `/welcome`，业务日期和 AI 集成继续使用顶部的返回引导条。

优化上述页面或功能时，必须复核引导页的状态推导、任务行内值、焦点卡内容和各页的返回入口。

## 公共组件

[公共组件库](components.figcraft)放设计令牌（颜色、尺寸、文字与阴影样式）、基础组件、反馈与浮层组件、全站主导航 `Shell / 主导航`，以及全站公共状态：加载中、首次读取失败、服务断连、空状态与轻提示、离开或危险操作确认。业务页面直接引用这些状态，不各自重画。功能文件在「90 本地组件 · 库副本」页放所需组件的本地副本，并标注来源与同步方式。

## Schedule

[作息设计](features/schedule.figcraft)对应 `/schedule` 和 `schedule` 模块，依赖[公共组件库](components.figcraft)。作息页是单页周矩阵：基础加周一到周日共 8 列，按时间比例绘制，页面纵向滚动；块内只显示活动标签。标题行右侧是「恢复整点网格」和「活动标签」「时长与偏好」两个胶囊入口，各自打开弹窗。文件分为作息页、网格交互、星期单独设置、活动标签、时长与偏好、保存与冲突、行为说明，以及本地组件两页；「07 行为说明」含交互规则和旧画板对照。规则见 `.scratch/schedule-template-only/spec.md`「修订：单页网格改版」与 `.scratch/schedule-template-only/issues/08-visual-redesign.md`。

作息页与公共组件库采用暖白底、浅青与深青配色，与[首次引导设计](features/welcome.figcraft)一致；其他页面仍是旧风格，两者暂不一致。主导航采用页面底色。

`welcome` 的作息任务进入 `/schedule`，引导未完成时在作息页标题旁显示面包屑胶囊「首次引导 › 作息」，点击回到 `/welcome`。首次引导设计里的返回引导条在作息页已被替换。

按 ADR 0017，活动标签中的例外日期将链接到 `/day/<业务日期>`，`dayplan` 模块将在当日页面提供「调整当日作息」入口。日计划尚无 `.figcraft` 设计文件，「调整当日作息」缺少设计稿。周矩阵布局见[页面布局与滚动规范](page-layout.md#侧栏吸附)。

## 旧版全站设计

尚未归档的功能可查阅[全站设计板](planloom.fig)，该文件作为只读参考。
