<!-- project-index:begin -->
<!-- 本区域由 project-index 根据实际文件生成；区域外的内容不会被改动。 -->
# 架构决策记录

> 目录：`docs/adr/` · 上级：[项目文档导航](../INDEX.md)

- [以可配置日界划分业务日期](0001-business-day-boundary.md)：决定以业务时区与可配置日界（默认 04:00）划分业务日期，含配置修改的生效规则与夏令时处理规则。
- [任务可由多个目标共享，投入按发生时的归属统计](0002-task-goal-attribution.md)：决定任务与目标多对多、子任务继承根任务归属、投入按执行发生时的归属统计，以及历史归属更正的确认与审计边界。
- [组件层采用 shadcn/ui（Radix）+ Tailwind v4，OpenPencil token 是唯一主题来源](0003-ui-component-layer-and-token-chain.md)：决定前端组件层采用 shadcn/ui（Radix）+ Tailwind v4，以 OpenPencil 导出的 token 为唯一主题来源，只做浅色主题并以 PingFang SC 为唯一字体族。
- [日计划缩略时间轴自研，不引入日历库](0004-self-built-mini-timeline.md)：决定 day-plan 的比例缩略时间轴自研、按业务日实际时长定位且不引入 FullCalendar 等日历库。
<!-- project-index:end -->
