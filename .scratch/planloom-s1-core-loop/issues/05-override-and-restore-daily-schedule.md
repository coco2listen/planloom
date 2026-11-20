# 05: 用作息例外覆盖一个业务日期

Status: ready-for-agent
Blocked by: 04

## What to build

用户在作息页选择今天或未来的业务日期，从该日有效作息复制并编辑整日例外。例外保存后立即影响该日的时段和可分配预算。删除例外后，该日恢复周模板。用户可从日计划的「日期操作」编辑当日例外，过去业务日期的例外仍可按原配置查看。

## 验收条件

- [ ] **打包 JAR 与 Playwright**。先保存可区分星期的周模板，再为该模板适用的一个未来业务日期新建例外。打开表单核对复制来源是所选业务日的有效作息。保存后确认该日期的色带、预算和例外状态刷新，相邻日期仍使用自己的周模板。再次打开同日应进入编辑。切到该日的日计划，经「日期操作」打开同一例外；在作息页确认删除后读到周模板的时段和预算。推进业务日期后，已过期例外可见且只读。
- [ ] **MockMvc、真实 SQLite 与正式 Flyway**。用 `createScheduleException`、`updateScheduleException`、`deleteScheduleException` 和 `getEffectiveSchedule` 输出创建、整日替换、删除、同日重建的前后快照。覆盖同日重复创建、过期例外提交、旧版本同字段冲突、同键重放以及同键异载荷。读回例外身份、版本、所选日预算和必要修订，证明失败或重放没有部分写入，重建产生新 ID，删除保留旧 ID 的 `slots` 删除修订。未来查询和作息例外写入均不固化业务日。
- [ ] **MockMvc、真实 SQLite 与正式 Flyway**。用同一种请求形状提交首尾锚定、单时段全天、跨午夜、内部缺口／重叠、首末段失效和显式偏移的用例。合法时段恰好覆盖实际业务日，失败返回契约中对应的覆盖问题或无效本地时间，读回保留旧配置。DST Gap 的输入被拒，Overlap 按规则取较早偏移，显式有效偏移能标识重复时刻。日界和时区配置变更预览的重解析由 09 验收。
- [ ] **真实 HTTP**。用有效 MCP 凭据请求修改例外，观察 `CHANNEL_FORBIDDEN`。本票新增 operation 加入首片鉴权矩阵，渠道证据沿用 01 的入口。

## 验收追踪

- 清单 `G2` 作息例外删后重建的写入侧、`I1` 作息例外、`J6` 锚定与时段校验、`J11` 聚合快照、`J14` 页面刷新。变更历史查询在 S3 以原 ID 和新 ID 联验。06 使用真实例外验证标签的停用阻断，07 使用有效作息判断草稿时段，09 联验日界、时区变更的预览和重解析。
- [S1 spec](../spec.md) · [验收清单](../../planloom-clarify/assets/implementation-acceptance.md) · [冻结契约](../../../docs/contracts/openapi.yaml) · [数据库设计 §4.2](../../../docs/design/database/schema.md#42-作息例外与锚定时段) · [作息业务规则](../../planloom-clarify/issues/06-schedule-rules-review.md#answer) · [作息定稿操作路径](../../planloom-figma-ia/assets/audits/planloom-schedule.md)
