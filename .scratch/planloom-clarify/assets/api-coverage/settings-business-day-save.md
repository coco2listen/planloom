# 设置改版：业务日期保存接口对账

依据[设置改版规格](../../../settings-redesign/spec.md)「业务日期接口」「各区块的交互 · 业务日期」、[工单 05](../../../settings-redesign/issues/05-business-day-save-validation.md)、[日界 ADR](../../../../docs/adr/0001-business-day-boundary.md)、[作息 ADR](../../../../docs/adr/0016-schedule-base-template.md)和[数据库设计 §4.1–4.2](../../../../docs/design/database/schema.md)。对应[设置设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/settings.figcraft)的业务日期区块和 B1、B2、B5–B8、B11、B12。

| 画板与交互 | Operation | 接口行为 |
| --- | --- | --- |
| 卡片和 B1 就地编辑 | `getBusinessDaySettings`、`listTimeZones` | 卡片读取 `current` 和 `currentBusinessDay`。编辑使用 `lastSaved` 与 `version`，从列表选时区与整点日界。保留 `nextBusinessDay` 供 MCP 确定业务日期。MCP 无 `CHANGE` 权限。 |
| B8 延后、B11 立即生效、B12 取消 | `updateBusinessDaySettings` | Web 通过 `baseVersion` 和 `Idempotency-Key` 保存。返回 `BusinessDaySettingsOutcomeVO` 的 `IMMEDIATE`、`SCHEDULED` 或 `CANCELLED` 及对应日期。原请求重放仍得到原结果和日期。 |
| B2 作息例外、B5 区间非法 | `updateBusinessDaySettings` | 409 `Problem`。返回 `SCHEDULE_EXCEPTION_INVALID` 与去重、升序的 `affectedDates`，或返回 `INVALID_INTERVAL`。无待生效配置且值未变时返回 409 `NO_CHANGE`。 |
| B6 版本冲突、B7 保存结果不确定 | `updateBusinessDaySettings`、`getBusinessDaySettings` | 过时版本返回 409 `VERSION_CONFLICT` 与 `currentVersion`。用户可读回服务器当前配置。响应不确定由客户端识别。 |

设计未覆盖待生效配置已被次日草稿引用的组合。此时保留已固化区间、时区与对应配置，替换和取消返回 `INVALID_INTERVAL`。历史非整点的当前日界仅在写回原日界和原时区以取消待生效配置时允许提交，数据库不新增非整点配置。现有待生效的整点配置用新键再次提交时保留原日期和版本，返回 `SCHEDULED`。

[ScheduleContractTest](../../../../server/src/test/java/com/planloom/schedule/ScheduleContractTest.java) 的 HTTP 快照覆盖三种结果、替换、三个业务阻止原因、例外阻止后重试、旧非整点、固化、跨激活的版本冲突与稳定幂等重放。[DayPlanContractTest](../../../../server/src/test/java/com/planloom/dayplan/DayPlanContractTest.java) 验证已有次日正式计划时的生效日期。

打包验证使用隔离规划空间。由 V7 服务安排的待生效配置在 V8 升级后仍可读回，并可使用新版版本取消。实际 MCP stdio 读取验证了配置字段和相邻业务日。

[Chromium 流程快照](../../../../web/tests/business-day-settings.spec.ts)验证从编辑到保存、取消、弹窗和读回恢复。统计日视图及计时显示从现有 `getDayPlan` 读取业务日的时区，按当日时区解释历史时段。
