# Planloom 页面清单与 sitemap

> 部分已被取代（2026-11-21）：`/setup` 页与「`/` 按初始化状态进入 `/setup`」已由 [ADR 0015](../../../docs/adr/0015-planning-space-auto-provisioning.md) 取代；服务启动时自动建库，`/setup` 重定向到 `/settings`。

> 来源：[页面清单与页面关系](../issues/01-page-inventory.md)。本文件只确定页面是否存在、路由归属、设计画板与一句话职责；底层机制以各「交由」列指向的 ticket 为准。当前视觉和操作层级见[全站设计定稿](../../planloom-figma-ia/assets/decisions.md)。画板 slug 用于 `docs/design/frontend/prompts/<slug>.md`、`docs/design/frontend/reference/<slug>-vN.png` 与 `docs/design/frontend/exports/<slug>-<宽度>.png`。

## Web 页面（需 Spring Boot 运行）

| 页面 | 路由 | 画板 | 一句话职责 | 交由 |
|---|---|---|---|---|
| 初始化引导 | `/setup` | `setup` | 全屏引导，不进主导航：首次初始化、识别并接续既有数据、初始化中断后继续；提供默认数据路径并允许修改。未初始化时只开放初始化所需资源和接口。单栏居中 720：名称、位置（可编辑文本，默认 `~/Planloom`）、业务时区与日界可改，确认创建后整页显示四步初始化进度，失败可重试（[setup 设计](../issues/40-setup-design.md)） | 初始化的数据安全、授权与确认依据：[用户确认渠道与 MCP 确认依据](../issues/02-confirmation-channels.md) |
| 日计划 | `/day/:date` | `day-plan` | 按日期查看正式计划及执行记录；当天执行、过去日期查询共用此页，不另建历史页；存在草稿时只显示入口；合法微调按自动保存规则直接保存 | 生命周期：[日计划生命周期](../issues/03-daily-plan-lifecycle.md)；执行口径：[执行记录与复盘口径](../issues/04-execution-and-review.md) |
| 复盘 | `/day/:date/review` | `day-review` | 对该日期执行事实核对、修正并「确认今日复盘」 | [执行记录与复盘口径](../issues/04-execution-and-review.md) |
| 草稿 | `/day/:date/draft` | `day-draft` | 审阅草稿、局部调整并自动暂存、查看冲突报告、发布或拒绝；与正式计划隔离 | [日计划生命周期](../issues/03-daily-plan-lifecycle.md) |
| 目标列表 | `/goals` | `goal-list` | 按名称搜索与状态、优先级、截止筛选与排序，搜索与筛选叠加、筛选不改目标状态；默认「进行中、已暂停」、归档默认隐藏，筛选与排序写入 URL；整行进入 `goal-detail`；进度用里程碑分段加计数、不显示整体百分比；存在待确认提议的目标加 Warning Soft 标记（[goal-list 设计](../issues/35-goal-list-design.md)） | [目标与任务模型及可改字段](../issues/05-goal-task-model.md)、[goal-list 设计](../issues/35-goal-list-design.md) |
| 目标详情 | `/goals/:id` | `goal-detail` | 目标属性、阶段路线、里程碑与完成条件、进度、变更历史；阶段与里程碑不另建页面 | [目标与任务模型及可改字段](../issues/05-goal-task-model.md) |
| 任务列表 | `/tasks` | `task-list` | 按名称搜索与目标、类型、优先级、期限、状态、开始情况筛选与排序，搜索与筛选叠加、筛选不改任务状态；默认「待办、已暂停」、归档默认隐藏，筛选与排序写入 URL；整行进入 `task-detail`；可新建独立任务（[task-list 设计](../issues/34-task-list-design.md)、[设计审查优化](../issues/46-design-review-optimization.md)） | [目标与任务模型及可改字段](../issues/05-goal-task-model.md) |
| 任务详情 | `/tasks/:id` | `task-detail` | F21/F78：资料、步骤、完成标准、子任务、多日执行历史、复习序列；日计划、复盘、草稿详情中的任务名称可点击，整页进入，面包屑显示来源日期，返回时恢复选中项（[task-detail 设计](../issues/33-task-detail-design.md)） | [目标与任务模型及可改字段](../issues/05-goal-task-model.md)、复习序列：[作息、规则与复习](../issues/06-schedule-rules-review.md) |
| 作息 | `/schedule` | `schedule` | 周模板、作息例外、活动标签、专注与休息、复习默认间隔、研究建议开关；跨午夜作息归属 F04；两栏 912/440，选择星期后查看有效作息带、覆盖和预算，进入「编辑周模板」查看完整时段表，显式保存与生效预览，自定义标签颜色持久化（[schedule 设计](../issues/36-schedule-design.md)） | [作息、规则与复习](../issues/06-schedule-rules-review.md)、[schedule 设计](../issues/36-schedule-design.md) |
| 规则与决策 | `/rules` | `rules` | 单栏，规则分区与只读决策分区；规则卡片显示正文、目标集合 × 日期区间、派生的「已过期」与启停状态，默认隐藏已停用，待确认的适用范围提议就地审核；决策按待处理、已确认、跳过分组；数据来自已有业务数据，不维护另一套事实（[rules 设计](../issues/37-rules-design.md)） | Web 可改范围与确认机制：[用户确认渠道与 MCP 确认依据](../issues/02-confirmation-channels.md)、[作息、规则与复习](../issues/06-schedule-rules-review.md)、[rules 设计](../issues/37-rules-design.md) |
| 统计 | `/stats` | `stats` | 单栏分析页：日/周/月与目标或活动类别、四项口径、实际与预计、环形分类、跨周期趋势；不完整周期与未结束计时提示（[stats 设计](../issues/38-stats-design.md)） | [stats 设计](../issues/38-stats-design.md) |
| 设置 | `/settings` | `settings` | 左侧四类导航，右侧显示当前分类。默认「业务日期」可预览并确认日界或时区变更；「本地服务」查看运行状态与启动方式；「数据与快照」独立读取可复制的规划空间路径和快照状态；「AI 集成」显示两个客户端及分项安装结果，冲突可处理、Claude Code 兼容性未验证（[settings 设计](../issues/39-settings-design.md)） | [HTML 快照与本地服务](../issues/07-snapshot-and-service.md)、AI 集成：[技术选型确认](../issues/13-tech-selection.md)、[settings 设计](../issues/39-settings-design.md) |

## 覆盖层

| 覆盖层 | 宿主 | 画板 | 职责 |
|---|---|---|---|
| 版本历史与比较 | 日计划 | `day-versions` | 侧边浮层（Popover/Panel）列出计划版本，每个版本与上一版本比较变更内容、时间与来源，可展开查看该版本完整内容；不另建版本页，不用更宽的覆盖层（[day-versions 设计](../issues/32-day-versions-design.md)）。版本数据、差异计算与追溯机制交由技术 ticket |

## 离线静态产物（不需服务运行）

| 产物 | 画板 | 职责 | 交由 |
|---|---|---|---|
| HTML 只读快照 | `snapshot` | 服务停止时查看已持久化数据；单个只读 HTML 文档，960 宽纸张居中，无主导航、连接状态与操作入口；页头含生成时间、业务日期、过期提示与隐私提示；日期索引每个窗口日期一个等宽锚点，定稿示例为 8 个；日期分区含计划项、计划外记录、发布与复盘状态；只用系统 PingFang SC、自包含（[snapshot 设计](../issues/41-snapshot-design.md)） | 生成机制与粒度：[HTML 快照与本地服务](../issues/07-snapshot-and-service.md) |

## 全局元素

- 连接状态：Web 运行期间显示连接状态；断连后停止提交修改并给出反馈。不建服务状态页，不建 macOS 原生菜单栏应用。服务启停与状态检查机制交由 [HTML 快照与本地服务](../issues/07-snapshot-and-service.md)。

## 主导航与默认入口

- 顶部居中胶囊导航（[核心页面效果图](../issues/16-core-page-visuals.md) 确认，取代原「固定左侧主导航」）：左侧品牌「Planloom」；居中依次为日计划、目标、任务、作息、规则与决策、统计，「目标」「任务」「规则与决策」分别显示自己的待确认数，数量为 0 时隐藏，未创建规则的新规则提议计入规则数；右侧为连接状态与「设置」。
- 复盘、草稿不进入主导航，只从日计划进入；`/setup` 不显示主导航。
- `/`：未初始化进入 `/setup`，否则进入当天的 `/day/:date`；不建概览首页。「今天」指当前业务日期，按日界与业务时区划分，见 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md) 与 [日计划生命周期](../issues/03-daily-plan-lifecycle.md)。
- 1366px 宽度下内容区须可正常使用；间距、交互与响应式细节在页面设计阶段确定。

## 核心页面

| 画板 | 代表的布局类型 |
|---|---|
| `day-plan` | 时间轴、计划项、执行状态、自动保存 |
| `day-draft` | 草稿审核、差异与冲突展示、发布 |
| `goal-detail` | 目标层级、阶段、里程碑、进度、变更历史 |

先以 `goal-detail` 的效果图复现建立设计规范（Components 页与令牌），再在 OpenPencil 中直接设计 `day-plan`、`day-draft` 并扩充规范，之后推进其他页面。`day-review` 不是核心页面，但后续页面设计须完整覆盖已确认的复盘功能与交互状态。
