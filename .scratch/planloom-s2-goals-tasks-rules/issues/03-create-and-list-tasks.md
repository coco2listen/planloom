# 03: 创建任务并在 Web 任务列表中查找

Status: ready-for-agent
Blocked by: 02

## What to build

规划客户端可经 MCP 单独创建任务，也可在 `createGoal` 中嵌套提交任务，一次保留目标、阶段、里程碑与任务的整体结构。用户可在 Web 创建无目标归属的独立任务。在任务列表中，用户可按名称、目标、活动标签、优先级、期限、状态与开始情况组合筛选，共享任务只出现一次，返回列表时恢复视图。

任务父子与任务依赖复用 01 的图约束做法：禁止依赖指向自己、祖先或后代，跨目标依赖同样检查成环，单批变更按完整变更后图校验。子任务继承根任务的目标归属。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：MCP `createGoal` 嵌套提交含父子、依赖与归属的任务，`createTask` 创建挂在已有目标下的任务，Web `createIndependentTask` 创建独立任务，读回 ID 映射、继承归属与版本。依赖指向自身、祖先或后代、跨目标成环与单批共同成环都返回 422 `GRAPH_INVALID`，后续读取证明整批未写入。
- [ ] 真实 HTTP + 打包 JAR：`listTasks` 覆盖各筛选维度的组合、`TaskStatusFilter` 缺省与 `ALL`、独立的归档开关，并证明归属多个目标的共享任务只出现一次。尚无执行事实时，开始情况筛选按派生规则返回未开始；09 补充有执行事实的情形。
- [ ] 真实 HTTP 渠道矩阵：`createTask`、`createIndependentTask`、`listTasks` 及扩展后的 `createGoal` 按契约覆盖认证与渠道，Web 专属的 `createIndependentTask` 拒绝 MCP 凭据。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：取证任务父子与依赖校验在同一 `IMMEDIATE` 事务和连接上完成；强制并发交错的两笔依赖写入合起来成环时，后提交一方被拒绝。列表关联读取的查询次数不随条目数增长。
- [ ] Playwright + 打包 JAR：在 Web 新建独立任务，组合筛选后进入任务再返回列表，恢复 URL、选中项与滚动位置。任务列表按同状态同数据的画板比对，两个视口各保存横向溢出 `0` 的快照。

## 验收追踪

- 用户故事 1（任务部分）、12、13、14。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（任务图约束）、I2（任务图同事务）。
- [S2 spec](../spec.md) 实现决定 4、5、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task` · [任务归属 ADR 0002](../../../docs/adr/0002-task-goal-attribution.md) · [目标与任务规则](../../planloom-clarify/issues/05-goal-task-model.md#answer) · [页面字段覆盖](../../planloom-clarify/assets/api-coverage/goal-task-pendingchange-decision.md)。
- 04 交付任务详情与状态，14 交付归属变更。
