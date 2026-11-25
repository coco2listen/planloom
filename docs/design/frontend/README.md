# 前端设计索引

## Welcome

[首次引导设计](features/welcome.figcraft)包含 A3 定稿、本地组件（含 `Onboarding/TaskRow` 和 `Onboarding/FocusSlot`）、`Welcome palette` 与行为说明。路由为 `/welcome`，代码模块为 `setup`。

必做任务按「设置 → 作息」排列，分别进入 `/settings` 和 `/schedule`。设置页的标题胶囊显示四项进度，齐备后点击完成按钮，依据作息基础模板是否已保存进入 `/goals` 或返回 `/welcome`。作息页通过标题胶囊返回 `/welcome`。设置页的引导进度和数据库降级恢复入口见 Settings 的 P2、K1 与 D6。

优化上述页面或功能时，必须复核引导页的状态推导、任务行内值、焦点卡内容和各页的返回入口。

## 公共组件

[公共组件库](components.figcraft)放设计令牌（颜色、尺寸、文字与阴影样式）、基础组件、反馈与浮层组件、全站主导航 `Shell / 主导航`，以及全站公共状态：加载中、首次读取失败、服务断连、空状态与轻提示、离开或危险操作确认。业务页面直接引用这些状态，不各自重画。功能文件在「90 本地组件 · 库副本」页放所需组件的本地副本，并标注来源与同步方式。

## Settings

[设置设计](features/settings.figcraft)对应 `/settings` 和 `settings` 模块，AI 集成区块来自 `integration` 模块。设置页是单页长滚动，依次为「业务日期」「AI 集成」「本地服务」「数据」四个区块，左侧是锚点目录。查询参数 `category` 可取 `business-day`、`ai`、`local-service`、`data`，用于区块锚点定位。旧值 `data-snapshot` 定位「数据」。

「01 设置页」包含 P1 默认态、P2 引导模式、P1@1366 密度检查和 K1 引导完成标题行。「02 区块状态」按区块分组放裁切画板：业务日期 B1、B2、B5–B8、B11、B12，AI 集成 A1–A10，本地服务 L1–L8，数据 D1、D3–D6。「03 弹窗」包含更换规划空间位置（R1、R2）、恢复启动配置（R3）、立即重启确认（R4）、等待服务恢复（R5）、已安排更换（R6）、重启失败（R7）和数据库降级时的新建入口（R8）。「07 行为说明与旧画板对照」记录交互规则，以及[全站设计板](planloom.fig) `settings` 页 111 张画板和截图包状态到新画板的映射。规则见 `.scratch/settings-redesign/spec.md`。

设置页依赖[公共组件库](components.figcraft)的 `FieldRow`、`DetailList`、`Segmented`、`StatusPill`（含 `Interactive=true`）、`Button`、`Input`、`Checkbox`、`IconButton / 关闭`、`Tooltip`、`Breadcrumb / 胶囊`、`Dialog`、`AlertDialog`（含报错和警告变体）、`Overlay`、`Toast`、`Banner` 和 `Shell / 主导航`，本地副本在「90 本地组件 · 库副本」页。加载中、首次读取失败和服务断连直接引用公共组件库「全站公共状态」的 S1–S3。

首次引导的「设置」任务进入引导模式（P2、K1），来自[首次引导设计](features/welcome.figcraft)。数据库降级时「数据」保留规划空间恢复操作。

## Schedule

[作息设计](features/schedule.figcraft)对应 `/schedule` 和 `schedule` 模块，依赖[公共组件库](components.figcraft)的 `Button`、`EntryPill`、`Popover` 与 `Shell / 主导航`。基础模板和星期列都显示实际时段、活动标签与固定占用图标。标题行右侧的「恢复整点网格」「活动标签」「时长与偏好」打开各自的弹窗。周矩阵布局见[页面布局与滚动规范](page-layout.md#侧栏吸附)。

「02 网格交互」的「G8 合并」展示操作换行及业务日首尾边界，「G9 滚轮选择时间」展示时间滚轮和小时、分钟分段光标。「03 星期单独设置」的 W1 展示从继承列直接开始编辑，W2、W3 展示移除和撤销。「05 时长与偏好」和「06 保存与冲突」展示相应的弹窗与保存状态。「07 行为说明」记录交互规则和旧画板对照。规则见 `.scratch/schedule-editor-polish/spec.md` 与 `.scratch/schedule-template-only/spec.md`「修订：单页网格改版」。

作息页与公共组件库采用暖白底、浅青与深青配色，与[首次引导设计](features/welcome.figcraft)一致；其他页面仍是旧风格，两者暂不一致。主导航采用页面底色。

`welcome` 的作息任务进入 `/schedule`，引导未完成时在作息页标题旁显示面包屑胶囊「首次引导 › 作息」，点击回到 `/welcome`。

按 ADR 0017，活动标签弹窗中的作息例外引用可以打开对应日期的日计划。入口和依赖见下方 Dayplan。

## Dayplan

[日计划设计](features/dayplan.figcraft)对应 `/day/<业务日期>` 和 `dayplan` 模块。D1 展示「调整当日作息」入口，以及时间轴和排程冲突中的生活类活动标签。D2 展示「调整当日作息」弹窗，编辑内容写入该业务日期的作息例外。弹窗读取 `schedule` 模块的活动标签与有效作息，导航使用[公共组件库](components.figcraft)的本地副本。

执行详情、草稿、复盘和版本的其他画板见[全站设计板](planloom.fig)中的 `day-plan`、`day-draft`、`day-review` 和 `day-versions` 页。

## Goals

[目标设计](features/goals.figcraft)对应 `/goals`、`/goals/$goalId` 和 `goal` 模块。画板 L 展示列表、搜索、筛选、排序和返回位置，D 展示详情、阶段面板、提议与历史，E 展示编辑、证明和写入恢复，S 展示达成、生命周期、归档及完成，X 展示永久删除及其影响，P 展示阶段切换、路线调整和生命周期提议。「07 行为与画板索引」可按截图组查找画板。

目标列表的待确认入口在详情中定位提议。只有一条时直接展开，多条时由用户从摘要中选择。阶段切换、路线调整和生命周期提议来自 AI/MCP，经目标详情核对。首次空列表通过 `/settings?category=ai` 安装 AI 集成，已安装时可复制规划指令。变更历史使用 `audit`，提议审核使用 `pendingchange`，证明可引用已完成任务。

目标详情的关联任务位于路线和里程碑下方。D1 展示混合归属，D13 展示无路线的任务，D21 展示空状态，D31–D32 展示加载和失败重试。D33 展示窄屏下的多项前置任务，D34–D35 展示存在阻塞与前置任务完成后刷新，[D34 PNG](exports/goal-detail-D34-1440.png)用于 Chromium 像素对照。任务明细使用 `task` 模块，名称进入 `/tasks/$taskId`，空状态可进入按当前目标筛选的 `/tasks`。

目标设计沿用[作息设计](features/schedule.figcraft)的配色、排版和浮层。依赖[公共组件库](components.figcraft)的主导航、按钮、输入控件、反馈及公共状态。「90–94」保存库副本，「95 本地组件 · 目标」保存目标操作菜单、冲突处理、条件行、提议摘要、影响清单和结果反馈的组件。

## 旧版全站设计

尚未归档的功能可查阅[全站设计板](planloom.fig)，该文件作为只读参考。
