# S2 任务当前归属与执行归属物化覆盖

依据包括 [任务 14](../../../planloom-s2-goals-tasks-rules/issues/14-task-attribution-changes-and-materialization.md)、[任务模型 Q2、Q9、Q12.2、Q15](../../issues/05-goal-task-model.md#answer)、[任务契约 Q21](../../issues/49-contract-goal-task.md#answer)、[渠道与错误约定](../../issues/15-api-draft.md#answer)、[ADR 0002](../../../../docs/adr/0002-task-goal-attribution.md)、[数据库 §4.3](../../../../docs/design/database/schema.md)、[任务详情设计](../../issues/33-task-detail-design.md#answer)及 [OpenAPI](../../../../docs/contracts/openapi.yaml)。

| 实际画板或动作 | 正式入口 | 覆盖 |
|---|---|---|
| `task-detail` 任务属性展开 `0:71269`、子任务 `0:73568` | `updateTaskAttributions`、`updateTask`、`getTaskDetail` | 按 Q12.2 和契约，MCP 替换根任务归属和调整父任务。Web 任务详情在「子任务与依赖」显示只读父任务链接，并在目标归属卡显示继承结果。带归属的根任务移动时，MCP 必须提交 `clearOwnAttributions: true`。画板父任务徽标需要父任务状态，当前聚合契约返回父任务引用。 |
| `task-detail` 不可排程 `0:73340` | `updateTaskAttributions`、`getTaskDetail` | 写入校验重复目标或不一致的目标、阶段、里程碑引用并返回 `422 ATTRIBUTION_INVALID`。结构合法、当前没有有效路径时按 Q15 读回 `NO_ACTIVE_ATTRIBUTION_PATH`。 |
| `day-plan` 计时与计划外活动 `0:16205`、`0:22041`、`0:26676` | 执行时段新建、计时启动、开始时刻修订、作废及恢复 | 共享写入点在同一事务中按 `started_at` 物化。计划项用正式快照的任务引用，已移出当前版本的计划项用最后一次包含它的快照；计划外活动用关联任务。停止计时、只改结束时刻、活动换关联任务、作废及恢复时段保留物化归属。 |
| `task-detail` 更正历史归属 `0:74411` | 历史归属更正，任务 15 | 更正按业务日期与确认顺序应用。任务 14 提供 `TaskExecutionAttributionService.materialize`，其入参包括已有时段、任务、时段所属业务日和开始时间戳，供任务 15 在同一个事务内应用更正。 |

已用 OpenPencil CLI 查看原生 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 上述画板及 Components 的 Badge `0:20`、Alert `0:477`、Dialog/Confirm `0:1491` 和 Change/Value `0:1694`。任务 14 的 Web 编辑与确认提示验收项按已定 MCP 渠道调整为真实 HTTP 写入、Web 拒绝普通关系写入以及双视口读回父任务和继承关系。`ExecutionSegmentVO` 只公开时段本身。物化结果通过正式 HTTP 触发后，以只读查询核对同一隔离库中的 `execution_segment_goal`。

## 验收证据

- 打包 JAR 与真实 HTTP 覆盖认证、渠道、确认标志、有效与无效引用、移动后整棵子树的共同生效时刻，以及移动前的执行归属保留。见 [task-current-attribution.json](../../../../web/tests/expected/task-current-attribution.json)。
- 打包 JAR 与真实 HTTP 覆盖三目标去重、跨业务日界、晚补录、从最新正式计划移出后修改开始时刻、精确切换时刻、仅改结束时间、作废与恢复。见 [task-historical-attribution.json](../../../../web/tests/expected/task-historical-attribution.json)。
- MockMvc、正式 Flyway 和真实 SQLite 在归属、父子、版本和两类修订写完后注入故障。写入用一个 `IMMEDIATE` 连接，返回 HTTP 500，提交后的连接只读取到原父子关系、归属及区间，版本保持 0，无移动修订。见 [TaskTransactionTest](../../../../server/src/test/java/com/planloom/task/TaskTransactionTest.java)。
- 全局投入跨目标只计一次的统计在 S3 联验。
