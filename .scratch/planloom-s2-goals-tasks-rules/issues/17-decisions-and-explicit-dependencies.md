# 17: 经 MCP 保存决策与显式依赖并在 Web 回看

Status: resolved
Blocked by: 03, 16

## What to build

规划客户端经 MCP 保存决策的问题、状态、结论、关联对象与显式依赖，换一个会话继续规划时可以找回之前的上下文与受影响的工作。用户在规则页按待处理、已确认、跳过分组只读查看决策。决策依赖复用 01 的图约束做法。决策状态不授权任何重大操作。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：MCP `createDecision` 与 `updateDecision` 保存关联目标、阶段、里程碑、任务或规则的决策及显式依赖；`listDecisions` 按状态读回分组、关联与依赖。依赖自环或成环返回 422 `GRAPH_INVALID`，并且没有部分写入。
- [x] 真实 HTTP + 打包 JAR：把决策状态改为已确认后，关联对象上的重大操作仍需要各自的预览或待确认变更。
- [x] 真实 HTTP 渠道矩阵：`createDecision` 与 `updateDecision` 拒绝 Web 凭据，`listDecisions` 双方可用。
- [x] MockMvc + 正式 Flyway + 真实 SQLite：决策依赖校验在同一 `IMMEDIATE` 事务和连接上完成；强制并发交错的两笔写入不能共同成环。
- [x] Playwright + 打包 JAR：规则页的决策分组只读展示关联与依赖。按画板比对。

## 验收追踪

- 用户故事 33。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1、I2（决策依赖）。
- [S2 spec](../spec.md) 实现决定 5、9 · [OpenAPI](../../../docs/contracts/openapi.yaml) `decision` · [页面字段覆盖](../../planloom-clarify/assets/api-coverage/goal-task-pendingchange-decision.md)。

## Comments

- 决策版控沿用 `FieldEdits`。不相交的过期修改可合并。同一逻辑字段的冲突返回当前版本、双方值和变更来源。已确认需要非空白结论，切回待处理后可显式清空。列表计数与筛选后的条目对应。
- `DecisionMapper.xml` 在 Spring 的 `IMMEDIATE` 写事务中以新依赖集合为起点检查可达性。MockMvc 强制两笔实际 PATCH 交错，观察到 CTE、决策更新和依赖替换均在一个写连接中执行，第二笔返回 `422 GRAPH_INVALID`。正式 HTTP 另验证自环、多跳成环及回滚，已确认的关联决策不会使规则停用绕过 Web 预览或 MCP 待确认提议。
- 关联目标与任务可跳转到现有详情页，依赖决策可在本页定位。阶段、里程碑、规则按契约展示当前名称或正文，阶段和里程碑的引用模型不含所属目标标识。
- [实施与画板覆盖](../../planloom-clarify/assets/api-coverage/decision-s2-implementation.md)。打包 JAR 的正式决策区双视口分别比较了 1376×981 与 1302×981 像素，差异均为 6,779，低于 S1 的 7,000 像素验收门槛。两视口横向溢出快照均为 `0`。
- `decision` 模块持有决策关联。18 按目标类型和标识清理关联时扩展该模块，决策问题和结论由其提供自由文本残留查询。
