# 前端设计索引

## Welcome

[首次引导设计](features/welcome.figcraft)包含 A3 定稿、本地组件（含 `Onboarding/TaskRow` 的 `Trailing` 摘要变体与 `Onboarding/ClientMark`）、`Welcome palette` 与行为说明。路由为 `/welcome`，代码模块为 `setup`。

首次引导链接至作息 `/schedule`、业务日期 `/settings?category=business-day` 和 AI 集成 `/settings?category=ai`。引导未完成时，作息页通过标题旁的「首次引导 › 作息」面包屑胶囊返回 `/welcome`，业务日期和 AI 集成继续使用顶部的返回引导条。

优化上述页面或功能时，必须复核引导页的状态推导、任务行内值、焦点卡内容和各页的返回入口。

## 公共组件

[公共组件库](components.figcraft)放设计令牌（颜色、尺寸、文字与阴影样式）、基础组件、反馈与浮层组件、全站主导航 `Shell / 主导航`，以及全站公共状态：加载中、首次读取失败、服务断连、空状态与轻提示、离开或危险操作确认。业务页面直接引用这些状态，不各自重画。功能文件在「90 本地组件 · 库副本」页放所需组件的本地副本，并标注来源与同步方式。

## Schedule

[作息设计](features/schedule.figcraft)对应 `/schedule` 和 `schedule` 模块，依赖[公共组件库](components.figcraft)的 `Button`、`EntryPill`、`Popover` 与 `Shell / 主导航`。基础模板和星期列都显示实际时段、活动标签与固定占用图标。标题行右侧的「恢复整点网格」「活动标签」「时长与偏好」打开各自的弹窗。周矩阵布局见[页面布局与滚动规范](page-layout.md#侧栏吸附)。

「02 网格交互」的「G8 合并」展示操作换行及业务日首尾边界，「G9 滚轮选择时间」展示时间滚轮和小时、分钟分段光标。「03 星期单独设置」的 W1 展示从继承列直接开始编辑，W2、W3 展示移除和撤销。「05 时长与偏好」和「06 保存与冲突」展示相应的弹窗与保存状态。「07 行为说明」记录交互规则和旧画板对照。规则见 `.scratch/schedule-editor-polish/spec.md` 与 `.scratch/schedule-template-only/spec.md`「修订：单页网格改版」。

作息页与公共组件库采用暖白底、浅青与深青配色，与[首次引导设计](features/welcome.figcraft)一致；其他页面仍是旧风格，两者暂不一致。主导航采用页面底色。

`welcome` 的作息任务进入 `/schedule`，引导未完成时在作息页标题旁显示面包屑胶囊「首次引导 › 作息」，点击回到 `/welcome`。首次引导设计里的返回引导条在作息页已被替换。

按 ADR 0017，活动标签弹窗中的作息例外引用可以打开对应日期的日计划。入口和依赖见下方 Dayplan。

## Dayplan

[日计划设计](features/dayplan.figcraft)对应 `/day/<业务日期>` 和 `dayplan` 模块。D1 展示「调整当日作息」入口，以及时间轴和排程冲突中的生活类活动标签。D2 展示「调整当日作息」弹窗，编辑内容写入该业务日期的作息例外。弹窗读取 `schedule` 模块的活动标签与有效作息，导航使用[公共组件库](components.figcraft)的本地副本。

执行详情、草稿、复盘和版本的其他画板见[全站设计板](planloom.fig)中的 `day-plan`、`day-draft`、`day-review` 和 `day-versions` 页。

## 旧版全站设计

尚未归档的功能可查阅[全站设计板](planloom.fig)，该文件作为只读参考。
