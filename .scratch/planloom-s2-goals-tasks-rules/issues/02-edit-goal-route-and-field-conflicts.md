# 02: 普通编辑目标、阶段与里程碑，并合并字段级冲突

Status: ready-for-agent
Blocked by: 01

## What to build

用户和规划客户端可对目标、阶段与里程碑做普通修改：在已有目标下新增未开始且保留既有关系的阶段、新增里程碑，修改目标属性、阶段信息与里程碑信息。修改截止日期、优先级或完成标准时，用户能看到受影响的对象。普通修改一旦越过重大路线变更的边界，就整体拒绝并返回 `ROUTE_CHANGE_REQUIRED`。里程碑延期或清空预计时间不能混在普通修改中提交。

本票交付字段级版本合并：同一对象的并发修改合并互不相涉的字段，冲突字段返回双方值与修订来源，前端保留二选一入口并找回未保存的修改。拆分的 Web/MCP 修改入口共享同一对象版本与冲突判定。后续票的普通编辑复用这一机制。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：经 MCP 与 Web 分别调用 `updateGoal`、`createPhase`、`updatePhase`、`updatePhaseInfo`、`createMilestone`、`updateMilestone`、`updateMilestoneInfo`，读回新版本、字段修订、操作来源与审计。改变阶段关系或状态、改变进行中路线的成果条件的普通写入返回 422 `ROUTE_CHANGE_REQUIRED`，后续读取证明整体未写入。
- [ ] 真实 HTTP + 打包 JAR：两个客户端基于同一版本修改不同字段时合并成功；修改同一字段时返回 409 `VERSION_CONFLICT`，含双方值与最后一次修订来源；同键重放返回原结果且不重建。
- [ ] 真实 HTTP 渠道矩阵：本票新增的各 operation 按契约覆盖认证与渠道。Web 传 `aiNote` 或 `supersedesPendingChangeId` 返回 400 `VALIDATION_FAILED`，独立 DTO 收到越权字段或不允许的显式空值时拒绝。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：强制并发交错的 `createPhase` 与 `updatePhase` 不能绕过 01 的阶段图同事务校验。
- [ ] Playwright + 打包 JAR：在目标详情编辑目标与里程碑信息，查看修改截止日期时的受影响对象；人为制造同字段冲突后，二选一入口保留本地未保存的值。覆盖 Esc 关闭浮层后焦点归还与提交中防重，已由真实 HTTP 覆盖的行为不重复验证。

## 验收追踪

- 用户故事 4、28，以及 6 的普通写入边界。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（同字段冲突、幂等、业务错误映射）。
- [S2 spec](../spec.md) 实现决定 2、3、11 · [OpenAPI](../../../docs/contracts/openapi.yaml) `goal` · [目标任务契约决定](../../planloom-clarify/issues/49-contract-goal-task.md#answer) · [修订历史 ADR 0011](../../../docs/adr/0011-operation-record-and-field-revision.md)。
- 05 交付 `ROUTE_CHANGE_REQUIRED` 所指向的重大路线变更与里程碑延期，04 复用字段级冲突。
