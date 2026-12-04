# 前端页面与规范索引

全站视觉、组件、交互与验收以 [Planloom 设计基线](DESIGN.md) 为共享参考。

页面以 `web/` 中的实现和已确认需求为依据。公共组件见 [ReUI](../../../web/src/components/reui)、[shadcn/ui](../../../web/src/components/ui) 和[主导航布局](../../../web/src/layouts/MainLayout.tsx)。主题值维护在 [theme.css](tokens/theme.css)。

## 首页与主导航

`/` 经 `/day` 打开当前业务日期。规划空间核验通过后可直接打开或刷新业务链接，并通过主导航切换日计划、目标、任务、作息、规则与决策、统计。旧 `/welcome` 书签返回 HTTP 404。见 [ADR 0018](../../adr/0018-remove-first-run-guide.md)。

## Settings

`/settings` 由 [`settings`](../../../web/src/features/settings/pages/SettingsPage.tsx) 提供，AI 集成区块依赖 `integration`。业务日期、AI 集成、本地服务与数据四个区块可通过 `category` 定位，旧值 `data-snapshot` 定位「数据」。数据库降级时可从 `/settings?category=data` 恢复规划空间。见[设置规格](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/settings-redesign/spec.md)。

## Schedule

`/schedule` 由 [`schedule`](../../../web/src/features/schedule/pages/SchedulePage.tsx) 提供，管理基础模板、星期覆盖、活动标签以及时长与偏好。格子编辑完成后自动保存，星期覆盖、拆分、合并和恢复整点各以一次操作提交。空白作息可主动启用。「时长与偏好」可设定每段专注、休息长度以及是否必须准点休息。未完成输入仅留在当前页面，待核实的写入可读回作息和原请求结果。活动标签仍被单日作息引用时，可从引用入口打开对应日期的日计划。见[作息页规格](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/schedule-template-only/spec.md)、[编辑器规格](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/schedule-editor-polish/spec.md)与 [ADR 0017](../../adr/0017-schedule-page-template-only.md)。

## Dayplan

`/day/$date` 由 [`dayplan`](../../../web/src/features/dayplan/pages/DayPlanPage.tsx) 提供。作息未配置时，日计划指向作息配置。通过 Plan Tomorrow 保存后，日计划显示正式计划及版本历史。确认过的延后休息可在计划项详情和历史中读到其时段及晚于通常休息的分钟数。当天的实际执行偏差按执行事实显示，用户可通过现有计划项时段编辑调整剩余安排。「调整当日作息」读取 `schedule` 的活动标签和有效作息，保存后写入该业务日期的作息例外。「每日备注」在日计划与复盘页可补写、修正、读取，尚无正式计划的业务日期同样可记录。已存备注在离开正文输入时自动保存。结果待核实时保留输入，读回后可手动重试。见 [ADR 0017](../../adr/0017-schedule-page-template-only.md)。

## 任务详情

`/tasks/$taskId` 的任务备注可按任务本身或具名内部阶段填写，子任务打开自己的详情页。已存备注在离开正文输入时自动保存。写入响应丢失后，核对所选对象、阶段和用途的当前正文，保留原输入。单次执行备注在对应的执行详情中修改。

## Goals

`/goals` 与 `/goals/$goalId` 由 [`goal`](../../../web/src/features/goal/pages) 提供。详情依赖 `pendingchange` 审核提议、`audit` 查看变更历史和 `task` 展示关联任务。写入待核实时读取原规划空间的状态、事件和版本。新操作从当前状态重新进入，重大操作沿用原有影响预览和确认。首次空列表可打开 `/settings?category=ai` 安装 AI 集成。见[目标规格](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/goal-redesign/spec.md)与[关联任务规格](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/goal-planning-and-goal-detail/spec.md)。

## Tasks

在 `/tasks` 的「筛选」中可加入相关目标，并打开「显示任务范围」对比候选任务。共享交付只显示一行，从各目标详情都能打开同一任务。任务详情的字段编辑框列出修改会反映到哪些目标及其归属路径。 [跨目标共享一项交付 #65](https://github.com/coco2listen/planloom/issues/65)

在 `/tasks/$taskId` 的「条目集合」可新建或关联集合，编辑共享条目，并查询该条目在各任务中的处理记录。处理记录展示实际来源任务、日期和可选结果，「本任务处理」统计当前任务的次数。普通资料仍展示于「资料与执行步骤」。 [跨任务共用条目集合 #64](https://github.com/coco2listen/planloom/issues/64)

同一任务的「复习」显示经 MCP 记下的整项或主题、实际学习业务日期及复习轮次。可以提前、延期、追加或结束序列。复习变更提交后若连接中断，面板读取原序列并说明已读到的轮次、间隔或状态。刷新或在同一浏览器会话返回原规划空间与任务时，仍可看到复习间隔或追加草稿，并由用户明确结束核实或继续编辑。追加后的序列可展开「复习变更历史」，查看间隔的前后值。日计划的复习轮次选项及详情展示关联主题，复习详情可展开实际投入。达标确认弹窗可勾选这次投入还完整覆盖的同任务范围，默认只确认当前轮次。 [学习事实与到期复习 #71](https://github.com/coco2listen/planloom/issues/71)

日计划、执行和日期备注提交后若连接中断，页面保留输入并读取原规划空间的当前事实。计划历史提供同一业务日期的完整版本，计时和记录可按对象核对，复习达标以任务历史以及当前轮次核对覆盖范围。结果待核实时，页面提示再次操作可能重复记录或覆盖后续变更。

## 统计

`/stats` 按业务日、周或月查看投入与预计，并按目标或活动类别筛选。实际时段缺失时显示「—」，已有的零秒时段显示「0 分钟」。确认完成任务数量独立展示。目标分类展示发生时的投入归属及共享差额，任务列表和详情继续展示任务自身的累计投入。

## 共享规范与历史资料

- [页面布局与滚动](page-layout.md)、[状态徽标](status-badge.md)、[执行时段冲突](execution-segment-conflict.md)
- [测试使用的标准画板](exports/)、[浏览器变体夹具](../../../web/tests/fixtures/design/)与[浏览器测试约定](../../adr/0010-test-baseline.md)
- 涉及交互或动效性能对比时，在首个端到端切片试跑采集，再扩展到完整场景。[性能采集与配对试跑](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/site-experience-motion/assets/performance/README.md)
- [历史画板](https://github.com/coco2listen/planloom/tree/d7a55db02ec15d233c67b2f27b854b490614c2c3/docs/design/frontend/exports)
- [旧版全站设计](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/docs/design/frontend/planloom.fig)与[历史页面设计索引](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/README.md)
