# 06: 管理活动标签的停用与恢复

Status: ready-for-agent
Blocked by: 05

## What to build

用户在作息页的「管理标签」维护自定义活动标签及其颜色，查看阻断停用的具体作息引用，调整引用后停用，再按需恢复。历史计划和执行记录继续引用原标签，恢复时沿用原 ID、名称和类别。同名冲突在对应行提示并保留原状态。

## 验收条件

- [ ] **打包 JAR 与 Playwright**。新建带自定义颜色的活动标签，在某日有效作息引用它后，从「管理标签」尝试停用。界面显示被阻断及相应作息入口。处理引用后停用，标签从新增安排的可选项移出，仍可在维护视图读取。用行内「恢复启用」让同一标签重新可选。再建同名启用标签并尝试行内恢复原标签，观察 409 `ACTIVITY_TAG_NAME_TAKEN`，读回原标签仍停用、同名标签仍启用，两条记录均保留原名称和 ID。
- [ ] **MockMvc、真实 SQLite 与正式 Flyway**。分别以当前周模板、待生效周模板、当天例外和未来例外引用建立状态，调用 `disableActivityTag`。每个分支返回 409 `ACTIVITY_TAG_IN_USE` 及相应类型化引用，标签继续启用。以符合正式 schema 的隔离历史计划准备仅历史引用，停用后读回历史引用和稳定 ID；有效安排使用更新后的标签集合。
- [ ] **MockMvc、真实 SQLite 与正式 Flyway**。经 `createActivityTag`、`updateActivityTag`、`enableActivityTag` 及 `listActivityTags` 核对创建、改名改色、停用默认隐藏和管理视图可读。同名恢复走上方 Playwright 主入口。核对内置标签的名称与颜色限制、类别固定、纳入计划字段仅用于生活类标签，以及版本冲突和幂等重放后的读回。04 已交付生活类标签的纳入开关，本票复用该入口。
- [ ] **真实 HTTP**。扩充首片矩阵，确认 Web 与有效 MCP 可读标签列表，标签维护写入由 Web 渠道执行。使用两渠道各自的合法凭据核对允许与拒绝结果，观察生成契约的响应。

## 验收追踪

- 清单 `F5` 的历史计划和待生效模板两分支、`I1` 与 `J5` 的标签约束、`J20` 的行内恢复及同名失败、`A1`／`A2`／`A5` 的本票渠道场景。S3 联验停用标签的历史查询与统计归并。计划项定名固化见 07、10。
- [S1 spec](../spec.md) · [验收清单](../../planloom-clarify/assets/implementation-acceptance.md) · [冻结契约](../../../docs/contracts/openapi.yaml) · [作息与标签定稿](../../planloom-clarify/issues/50-contract-schedule-rule.md#answer) · [作息定稿操作路径](../../planloom-figma-ia/assets/audits/planloom-schedule.md)
