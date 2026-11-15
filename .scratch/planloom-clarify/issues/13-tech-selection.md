# 13: 技术选型确认

Type: grilling
Status: open
Blocked by: 01, 08, 09, 10, 11, 12, 23, 24

## Question

基于五张检索 ticket 的结论，逐项确认后端、数据库、迁移、契约工具链、前端配套库（路由、请求、表单、日期、图表）、MCP 语言与传输、测试与本地运行方案，每项一篇 ADR。组件库、样式与主题方案、日计划时间轴方案已拆到 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md)，本 ticket 在其结论基础上确认配套库的兼容性。

## Comments

- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q14：业务日期与时间区间由服务端按 `java.time` 规则计算，前端只显示结果；前端日期库的选型与用法须与此一致，见 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md)。
