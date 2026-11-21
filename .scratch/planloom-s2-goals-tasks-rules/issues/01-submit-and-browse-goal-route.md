# 01: 经 MCP 提交目标路线并在 Web 浏览目标

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

规划客户端经 MCP 一次提交目标及其并行阶段、里程碑与成果条件，保留对话中已谈定的路线结构。用户在 Web 目标列表按名称、状态、优先级和截止日期搜索、筛选与排序，刷新或返回后恢复视图、选中项和滚动位置。在目标详情只读查看阶段的前驱、后继与退出条件，以及里程碑、已达成里程碑与已完成任务的计数。本票只交付 `createGoal` 的阶段与里程碑部分，嵌套 `tasks` 由 03 扩展。

阶段先后关系是本片第一类图约束：本票落地递归 CTE 经 MyBatis XML 在同一 Spring `IMMEDIATE` 事务、同一连接上完成校验与写入的做法，按完整变更后图检查批量成环。任务父子、任务依赖与决策依赖复用这一做法。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：用有效 MCP Bearer 调用 `createGoal`，提交含并行阶段、阶段先后、归入阶段与直接属于目标的里程碑及成果条件的路线，返回 201 及临时 ID 到正式 ID 的映射。随后 `getGoalDetail` 与 `listGoals` 读回同一结构、版本与计数。提交阶段自环或批内成环返回 422 `GRAPH_INVALID`，后续读取证明没有部分写入。
- [ ] 真实 HTTP + 打包 JAR：`listGoals` 覆盖名称搜索、状态缺省与 `ALL` 的区别、独立的归档开关、优先级与截止日期排序。期望快照包含响应顺序与筛选回显。
- [ ] 真实 HTTP 渠道矩阵：`createGoal`、`listGoals`、`getGoalDetail` 按契约覆盖无效令牌 401 `MCP_TOKEN_INVALID` 与 `WWW-Authenticate`、Web 凭据调用 MCP 专属入口 403 `CHANNEL_FORBIDDEN`、共用读取双方可用，MCP 读取不暴露 Web 专属动作。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：用 `SqlObservation` 取证阶段图校验与写入在同一 `IMMEDIATE` 事务和连接上完成且无重复 `BEGIN`。强制并发交错的两笔阶段写入合起来成环时，后提交一方被拒绝。目标详情聚合读取在同一只读事务和业务时刻内完成，阶段与里程碑数量增长时查询次数不变。
- [ ] Playwright + 打包 JAR：在目标列表组合筛选、排序后进入详情再返回，恢复 URL、选中项与滚动位置。目标列表与目标详情按同状态同数据的 OpenPencil 画板比对，在两个验收视口分别保存横向溢出 `0` 的快照，按布局规范记录侧栏滚动。

## 验收追踪

- 用户故事 1（阶段与里程碑部分）、2、3、5。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（阶段图约束）、I2（递归 CTE 经 MyBatis XML 同事务的首个证据）。
- [S2 spec](../spec.md) 实现决定 3、5、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `goal` · [目标与任务规则](../../planloom-clarify/issues/05-goal-task-model.md#answer) · [目标任务契约决定](../../planloom-clarify/issues/49-contract-goal-task.md#answer) · [页面字段覆盖](../../planloom-clarify/assets/api-coverage/goal-task-pendingchange-decision.md) · [页面布局与滚动](../../../docs/design/frontend/page-layout.md)。
- 03 扩展 `createGoal.tasks`，02 交付普通编辑，05 交付重大路线变更。
