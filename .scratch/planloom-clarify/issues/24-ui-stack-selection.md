# 24: 前端组件库与 UI 相关选型确认

Type: grilling
Status: open
Blocked by: 10

## Question

基于 [前端技术栈检索](10-research-frontend-stack.md) 的结论，只确认直接影响核心页面组件可实现性或交互形态的选择：组件库及其底层原语（检索推荐 shadcn/ui `-b radix`）、样式与主题方案（Tailwind v4，OpenPencil tokens 接入 shadcn 主题）、日计划时间轴自研还是采用现成日历组件（检索未确认 FullCalendar 能否表达超过 24:00 的时段与不拆分的跨天事件）。每项一篇 ADR；npm 版本按官方 registry 复核。路由、请求、表单、日期、图表等不影响效果图的配套库仍由 [技术选型确认](13-tech-selection.md) 决定。本 ticket 从「技术选型确认」拆出，使 [核心页面效果图](16-core-page-visuals.md) 不必等待 MCP 传输探针。
