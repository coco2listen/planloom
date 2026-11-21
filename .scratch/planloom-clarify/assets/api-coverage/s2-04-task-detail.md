# S2 任务详情、编辑与状态实现覆盖

核对依据包括 [S2 任务 04](../../../planloom-s2-goals-tasks-rules/issues/04-task-detail-edit-and-status.md)、[OpenAPI](../../../../docs/contracts/openapi.yaml)、[业务模型 Q2、Q3、Q8、Q12、Q15](../../issues/05-goal-task-model.md#answer)、[渠道 Q30](../../issues/15-api-draft.md#answer)、[任务契约 Q10、Q11、Q21、Q23](../../issues/49-contract-goal-task.md#answer)、[数据库 §4.3、§4.6、§4.8](../../../../docs/design/database/schema.md)、[任务归属 ADR 0002](../../../../docs/adr/0002-task-goal-attribution.md)、[操作与字段修订 ADR 0011](../../../../docs/adr/0011-operation-record-and-field-revision.md) 及 [task-detail 设计](../../issues/33-task-detail-design.md#answer)。

| 画板或行为 | 正式入口与模型 | 覆盖 |
|---|---|---|
| `0:70353`、`0:70582`、`0:70811` 默认与全高 | `getTaskDetail` · `TaskDetailVO` | 一次只读事务读取页头、属性、直接子任务、归属、依赖和操作能力。主栏自然滚动，右栏复用吸附组件。双视口对照正式画板并留存截图，严格整页像素门禁仍未通过。 |
| 属性与执行详情 `0:71269`、`0:71499`，局部状态 `0:75509` | `updateTaskDetails` · `UpdateTaskDetailsDTO`，`updateTask` · `UpdateTaskDTO` | 属性与执行详情编辑按渠道分 DTO，共用任务版本和审计字段合并。前端关闭浮层后焦点返回，切换属性和执行详情保留各自未保存的输入。完成与取消状态的字段锁定由后端返回。 |
| 已暂停、已取消 `0:71958`、`0:72637` | `pauseTask`、`resumeTask`、`cancelTask`、`restoreTask` · `VersionedActionDTO`、`TaskVO` | 两个渠道复用直接状态机、版本与幂等。子任务状态与过去执行事实保持原样。读取以 `allowedActions` 决定本票入口，以 `blockedActions` 解释业务历史及待确认变更的删除阻断。 |
| 依赖已取消、不可排程、子任务、独立任务 `0:73101`、`0:73340`、`0:73568`、`0:73705` | `getTaskDetail` · `PredecessorVO`、`SuccessorVO`、`TaskAttributionVO`、`SchedulabilityVO` | 归属沿根任务继承，排程资格要求自身待办、祖先未暂停或取消、独立或至少一条完整有效路径。依赖只读直接前置的实际状态，未满足与已取消分别说明。两笔实际 MCP 更新并发闭合跨目标环时只有一笔生效。 |
| 加载 `0:74671`、服务不可用 `0:74683` | `getTaskDetail` · `TaskDetailVO`、`Problem` | 请求期间显示加载，错误时可重新读取。 |
| 从日计划进入 `0:71040`、执行历史 `0:75651`、复习 `0:71728`、`0:72187` | 后续票接入 | 04 实现从任务列表进入和回返，并从现有执行事实派生开始日期和累计耗时。09 补齐日计划跳转及近期执行明细和估计进度，11 接入完成、撤销、归档和复习序列。 |
| 永久删除 `0:74016`、`0:74247`、`0:74329`、`0:75427`，归属更正 `0:74411`、`0:74912`、`0:75170`，变更历史 `0:75883` | 后续票接入 | 04 显示实际删除阻断。当前父任务变更经 MCP 原子更新归属区间，显式清除自身归属时留下父任务与归属修订。14 交付独立的当前归属修改与历史归属更正，S3 联验变更历史，S5 接入永久删除。 |

OpenPencil CLI 已读取原生 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 的 `task-detail` 页及 Components 中的 Badge `0:22`、Button `0:67`、Field/Textarea `0:165`、Dialog/Confirm `0:1493`、Popover/Panel 和菜单。状态标签与 [徽标规范](../../../../docs/design/frontend/status-badge.md) 对照，滚动按 [布局规范](../../../../docs/design/frontend/page-layout.md) 验证。
