# 04: 在任务详情查看、编辑任务并切换状态

Status: ready-for-agent
Blocked by: 03

## What to build

用户在任务详情查看完成标准、执行范围、资料与步骤，看到父子关系、前置依赖与未满足原因，按后端给出的 `allowedActions` 和 `blockedActions` 操作。用户和规划客户端可修改任务允许的属性与执行详情，并按状态机暂停、恢复、取消任务，或把已取消任务恢复为待办。非法的状态转换返回明确的业务错误。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`getTaskDetail` 读回子任务与计数、前驱与后继、继承自根任务的归属、可排程状态、`allowedActions` 与 `blockedActions`。前置未完成与前置已取消分别标明。
- [ ] 真实 HTTP + 打包 JAR：经 MCP `updateTask` 与 Web `updateTaskDetails` 修改各自允许的字段，复用 02 的字段级合并与同字段冲突。`pauseTask`、`resumeTask`、`cancelTask`、`restoreTask` 覆盖状态机中的合法转换；已取消可恢复为待办；非法转换返回 409 `INVALID_STATUS_TRANSITION`，后续读取证明状态未变。
- [ ] 真实 HTTP 渠道矩阵：本票新增的各 operation 按契约覆盖认证与渠道。`updateTaskDetails` 拒绝 MCP 凭据，独立 DTO 收到越权字段时返回 400 `VALIDATION_FAILED`。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：任务详情聚合读取在同一只读事务和业务时刻内完成，子任务与依赖数量增长时查询次数不变。
- [ ] Playwright + 打包 JAR：从任务列表进入详情，编辑执行详情后关闭浮层，焦点归还；未保存时切换不丢失表单；按 `blockedActions` 显示不可用原因。任务详情按同状态同数据的画板比对，两个视口各保存横向溢出 `0` 的快照，按布局规范记录侧栏滚动。

## 验收追踪

- 用户故事 15、19，以及 28 在任务上的复用。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（任务状态转换）。
- [S2 spec](../spec.md) 实现决定 4、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task` · [目标与任务规则](../../planloom-clarify/issues/05-goal-task-model.md#answer) · [状态徽标规范](../../../docs/design/frontend/status-badge.md)。
- 09 补充近期投入与开始情况，11 交付完成与撤销，14 交付归属变更。
