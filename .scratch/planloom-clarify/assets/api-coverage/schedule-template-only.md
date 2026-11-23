# 作息页只管模板接口覆盖

## 依据

- 作息页只配置模板，单日调整移到日计划页，模板保存一律从保存时刻生效。见 [ADR 0017](../../../../docs/adr/0017-schedule-page-template-only.md)、[规格](../../../schedule-template-only/spec.md)。
- 作息例外、有效作息与模板版本的业务规则不变。见 [ADR 0016](../../../../docs/adr/0016-schedule-base-template.md)、[ADR 0001](../../../../docs/adr/0001-business-day-boundary.md)。
- 可用操作与可选嵌套对象沿用 [API 业务约定](../../issues/15-api-draft.md#answer)：`allowedActions` 不含的操作不显示；`DayPlanVO` 中当天不存在的嵌套对象省略。
- 设计：`schedule.figcraft` 定稿以「07 行为说明」及各交互画板为准；日计划尚无 `.figcraft`，「调整当日作息」的设计缺口由工单 01 记录在设计索引。

## 字段与交互对照

| 页面 | UI 元素或交互 | 所需数据或操作 | `operationId` | DTO/VO | 覆盖状态 |
| --- | --- | --- | --- | --- | --- |
| `/schedule` | 周矩阵与模板保存 | 最新保存的模板、活动标签。保存后从保存时刻生效，不带今天剩余时间选择。 | `getSchedulePage`、`saveScheduleTemplate` | `SchedulePageVO`、`SaveScheduleTemplateDTO` | 契约 1.3.0 去掉 `date`、`selectedDay`、`nextSevenDays`、`exceptions`、`todayKeepsOld`、`todayHasException`、`allowedActions`、`blockedActions` 与 `todayRemaining`。 |
| `/schedule` | 「时长与偏好」弹窗 | 两组字段分别带 `baseVersion` 提交。 | `updateScheduleSettings`、`updateRepetitionSettings` | `UpdateScheduleSettingsDTO`、`UpdateRepetitionSettingsDTO` | 复用现有契约。 |
| `/schedule` | 标签管理、停用被引用标签 | 最新保存模板中的匹配时段在周矩阵定位，例外日期跳到 `/day/<日期>`。 | 活动标签各操作 | `ProblemActivityTagReferences` | 标签类别仅创建时可选，引用响应提供例外日期和模板计数。 |
| `/schedule` | 配置历史 | 不再提供界面。 | `listScheduleVersions`、`getScheduleVersion` 移除 | `ScheduleTemplateVersionPageVO` 等移除 | 契约 1.3.0。模板版本仍写入，供历史解释。 |
| `/day/<日期>` | 「调整当日作息」入口 | 今天或未来、已配置作息时 `day.allowedActions` 含 `ADJUST_SCHEDULE`；过去日期或未配置不列出。 | `getDayPlan` | `BusinessDayVO`、`DayAction` | 契约 1.3.0 新增枚举值，只在 Web 渠道返回。 |
| `/day/<日期>` | 编辑已有例外、删除恢复模板 | 例外标识、编辑版本与时段。 | `getDayPlan`、`updateScheduleException`、`deleteScheduleException` | `DayPlanVO.scheduleException`（`ScheduleExceptionVO`） | 契约 1.3.0 新增可选字段，只在 Web 渠道返回。 |
| `/day/<日期>` | 新建例外的预填 | 当日有效作息的本地时刻与偏移。 | `getEffectiveSchedule`、`createScheduleException` | `EffectiveScheduleVO`、`CreateScheduleExceptionDTO` | 复用现有契约。 |

## 验证

- `DayPlanContractTest` 验证 MCP 的 `get_day_plan` 输出不含 `scheduleException` 与 `ADJUST_SCHEDULE`。
- `ScheduleContractTest` 验证旧数据中尚未生效的「保持旧作息」模板版本仍按生效时刻切换。
- `check-breaking.sh` 相对 `contract-v1.2.0` 会报告上述移除，属于本次有意的不兼容变更。

- 作息模板写入契约未定义版本前置条件。Web 提交前读回比较模板版本和日界，用来检测已可见的其他改动。
