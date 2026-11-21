# 17: 经 MCP 保存决策与显式依赖并在 Web 回看

Status: ready-for-agent
Blocked by: 03, 16

## What to build

规划客户端经 MCP 保存决策的问题、状态、结论、关联对象与显式依赖，换一个会话继续规划时可以找回之前的上下文与受影响的工作。用户在规则页按待处理、已确认、跳过分组只读查看决策。决策依赖复用 01 的图约束做法。决策状态不授权任何重大操作。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：MCP `createDecision` 与 `updateDecision` 保存关联目标、阶段、里程碑、任务或规则的决策及显式依赖；`listDecisions` 按状态读回分组、关联与依赖。依赖自环或成环返回 422 `GRAPH_INVALID`，并且没有部分写入。
- [ ] 真实 HTTP + 打包 JAR：把决策状态改为已确认后，关联对象上的重大操作仍需要各自的预览或待确认变更。
- [ ] 真实 HTTP 渠道矩阵：`createDecision` 与 `updateDecision` 拒绝 Web 凭据，`listDecisions` 双方可用。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：决策依赖校验在同一 `IMMEDIATE` 事务和连接上完成；强制并发交错的两笔写入不能共同成环。
- [ ] Playwright + 打包 JAR：规则页的决策分组只读展示关联与依赖。按画板比对。

## 验收追踪

- 用户故事 33。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1、I2（决策依赖）。
- [S2 spec](../spec.md) 实现决定 5、9 · [OpenAPI](../../../docs/contracts/openapi.yaml) `decision` · [页面字段覆盖](../../planloom-clarify/assets/api-coverage/goal-task-pendingchange-decision.md)。
