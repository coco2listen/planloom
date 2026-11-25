# 作息时段活动标签接口覆盖

依据 [作息格子编辑精修规格](../../../schedule-editor-polish/spec.md)「删除『名称』（契约变更）」、[ADR 0016](../../../../docs/adr/0016-schedule-base-template.md)、[ADR 0017](../../../../docs/adr/0017-schedule-page-template-only.md) 和 [数据库设计](../../../../docs/design/database/schema.md)。OpenAPI 1.4.0 移除作息时段的 `activityName`。有效作息继续按作息例外、星期覆盖、基础模板读取。

| 页面 | UI 元素或交互 | `operationId` | DTO/VO | 覆盖情况 |
| --- | --- | --- | --- | --- |
| `/schedule` | 编辑基础模板与星期覆盖的活动标签、固定占用 | `getSchedulePage`、`saveScheduleTemplate` | `ScheduleTemplateSlotDTO`、`ScheduleTemplateSlotVO` | 模板提交保存活动标签 ID，读取返回标签详情。提交旧字段返回 `400 VALIDATION_FAILED`。 |
| `/day/<日期>` | 「调整当日作息」的有效作息预填、已有例外、新建及更新 | `getEffectiveSchedule`、`getDayPlan`、`createScheduleException`、`updateScheduleException` | `ExceptionSlotDTO`、`EffectiveSlotVO`、`ScheduleExceptionVO` | 时段栏显示活动标签名。新建与更新提交旧字段均返回 `400 VALIDATION_FAILED`。 |
| `/day/<日期>` | 时间轴、时间轴跨日说明、占用冲突列表与提示 | `getDayPlan`、日计划和草稿写入操作 | `ScheduleTrackSegmentVO`、`OccupationConflictDetailVO` | 显示 `activityTag.name`。生活计划项新建时固化标签名，既有计划项与计划外活动保留已存名称。 |
| MCP | `get_effective_schedule` 和 `get_day_plan` 读取 | `getEffectiveSchedule`、`getDayPlan` | `EffectiveSlotVO`、`ScheduleTrackSegmentVO` | 本地 MCP 的响应解码更新；操作、输入与渠道权限沿用现有契约。 |

[日计划设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/dayplan.figcraft)的 D1 画板对应时间轴和排程冲突，D2 画板对应「调整当日作息」弹窗。作息编辑弹层画板见 [前端设计索引](../../../../docs/design/frontend/README.md)。

后端由 `ScheduleContractTest` 与 `DayPlanContractTest` 对比 HTTP 响应快照；临时 SQLite 规划空间在测试启动时通过 Flyway 执行 V6。Chromium 覆盖作息编辑弹层、日计划的作息例外编辑、时间轴和固定占用冲突，并检查水平溢出。
