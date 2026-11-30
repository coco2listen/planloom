# 代码质量复核涉及的 API 契约

- F-010。保留全局错误格式和真实状态码的既定约定。请求通过前置过滤后，Spring MVC 拒绝的方法返回 405 和 `Allow`，不支持的请求体媒体类型返回 415 和框架生成的 `Accept` 等协议响应头。响应正文仍为手写 `Problem`。状态和错误码列入 OpenAPI 全局约定，因为请求可能尚未到达已声明的 operation。
- F-029。计划项处置意愿的描述已与执行记录和复盘口径 Q8 对齐。计划项和关联任务的计划外活动各有一个 MCP 专属处置意愿入口。
- F-028、F-036。已有 400 `VALIDATION_FAILED` 响应补充精确的 `fieldErrors`。`WelcomeContractTest` 对照两条列表、历史分页的格式和范围错误，以及 405、415 的状态和响应头。
- F-105。安排搬迁时，源数据库身份无法读取仍返回约定的 422 `PLANNING_SPACE_LOCATION_INVALID`，详情提示检查原位置。Web 已使用 Problem 详情显示文案。`PlanningSpaceStartupTest` 验证拒绝后没有安排搬迁或创建目标目录。

- F-001。普通任务仍归开始业务日。MCP 替换草稿按配置日界两侧的实际时段核对连续容量，固定占用继续拒绝，次日空档或不匹配任务标签仍返回 422。Web 手工填写未安排时段和既有生活时段提示沿用原行为。覆盖见 `DayPlanContractTest.ordinaryTaskAcrossBoundaryNeedsContinuousMatchingCapacity`，业务日期语义见 ADR 0001 和 ADR 0016。
- F-018、F-019、F-073。只读 POST 结果查询可在 HTTP 200 返回已声明的多个 Result 之一，共享 Response 同样验证每个成功分支。`PlanItemWriteResultVOResult.data` 保留可空语义并采用现有的可空 VO 引用格式。正式设计文档、Redocly 正反夹具与 Python 契约变异共同验收。
