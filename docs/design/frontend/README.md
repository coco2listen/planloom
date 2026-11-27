# 前端页面与规范索引

页面以 `web/` 中的实现和已确认需求为依据。公共组件见 [ReUI](../../../web/src/components/reui)、[shadcn/ui](../../../web/src/components/ui) 和[主导航布局](../../../web/src/layouts/MainLayout.tsx)。主题值维护在 [theme.css](tokens/theme.css)。

## Welcome

`/welcome` 由 [`setup`](../../../web/src/features/setup/pages/WelcomePage.tsx) 提供。引导按「设置 → 作息」排列，分别进入 `/settings` 和 `/schedule`。修改这些入口时，核对引导状态推导、任务行内值、焦点卡与返回路径。见[首次引导规格](../../../.scratch/welcome-hub/spec.md)。

## Settings

`/settings` 由 [`settings`](../../../web/src/features/settings/pages/SettingsPage.tsx) 提供，AI 集成区块依赖 `integration`。业务日期、AI 集成、本地服务与数据四个区块可通过 `category` 定位，旧值 `data-snapshot` 定位「数据」。设置页也承接首次引导及数据库降级时的规划空间恢复。见[设置规格](../../../.scratch/settings-redesign/spec.md)。

## Schedule

`/schedule` 由 [`schedule`](../../../web/src/features/schedule/pages/SchedulePage.tsx) 提供，管理基础模板、星期覆盖、活动标签以及时长与偏好。首次引导可经标题旁胶囊返回 `/welcome`。活动标签仍被单日作息引用时，可从引用入口打开对应日期的日计划。见[作息页规格](../../../.scratch/schedule-template-only/spec.md)、[编辑器规格](../../../.scratch/schedule-editor-polish/spec.md)与 [ADR 0017](../../adr/0017-schedule-page-template-only.md)。

## Dayplan

`/day/$date` 由 [`dayplan`](../../../web/src/features/dayplan/pages/DayPlanPage.tsx) 提供。「调整当日作息」读取 `schedule` 的活动标签和有效作息，保存后写入该业务日期的作息例外。见 [ADR 0017](../../adr/0017-schedule-page-template-only.md)。

## Goals

`/goals` 与 `/goals/$goalId` 由 [`goal`](../../../web/src/features/goal/pages) 提供。详情依赖 `pendingchange` 审核提议、`audit` 查看变更历史和 `task` 展示关联任务。首次空列表可打开 `/settings?category=ai` 安装 AI 集成。见[目标规格](../../../.scratch/goal-redesign/spec.md)与[关联任务规格](../../../.scratch/goal-planning-and-goal-detail/spec.md)。

## 共享规范与历史资料

- [页面布局与滚动](page-layout.md)、[状态徽标](status-badge.md)、[执行时段冲突](execution-segment-conflict.md)
- [PNG 视觉测试基线](exports/)与[浏览器测试约定](../../adr/0010-test-baseline.md)
- 涉及交互或动效性能对比时，在首个端到端切片试跑采集，再扩展到完整场景。[性能采集与配对试跑](../../../.scratch/site-experience-motion/assets/performance/README.md)
- [旧版全站设计](planloom.fig)与[历史页面设计索引](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/README.md)
