# S2 任务创建与列表实现覆盖

核对来源包括 [S2 任务 03](../../../planloom-s2-goals-tasks-rules/issues/03-create-and-list-tasks.md)、[目标与任务模型 Q2、Q3、Q7、Q8、Q15](../../issues/05-goal-task-model.md#answer)、[数据库结构 §4.3](../../../../docs/design/database/schema.md#43-历史目标归属adr-0002)、[ADR 0002](../../../../docs/adr/0002-task-goal-attribution.md)、[task-list 交互设计](../../issues/34-task-list-design.md#answer)、[OpenAPI](../../../../docs/contracts/openapi.yaml) 和原生 [planloom.fig](../../../../docs/design/frontend/planloom.fig)。

| 画板或行为 | 正式入口 | 实现与验证 |
|---|---|---|
| `task-list` 默认 `0:80366`（1440×900）、`0:80651`（1366×768） | `listTasks` | 同一读取事务批量读取根归属、类型、执行事实和待确认标记。平铺并去重，同一行显示各归属及直接父任务。按图录入 14 条任务和执行事实后，由打包 JAR 在两个视口实测页面正文与正式导出，并将横向溢出 `0` 纳入快照。 |
| 目标浮层 `0:81221`、排序 `0:81461`、多条件换行 `0:81752`、包含已归档 `0:82123` | `listTasks`、`listGoals`、`listActivityTags` | 同维度 OR、跨维度 AND，状态缺省与 `ALL` 区分，归档开关独立。条件和排序保存在 URL，返回时恢复视图。 |
| 不可排程 `0:81837`、待确认标记 `0:84830` | `listTasks` | 用完整归属路径和祖先状态判定待办任务可排程性。依赖未满足留给排程冲突。待确认标记读当前任务的提议状态。 |
| 新建 `0:82984`、校验失败 `0:83292`、提交中 `0:83602`、保存失败 `0:83910`、行高亮 `0:84218`、筛选外成功 `0:84522` | `createIndependentTask`、`listTasks` | Web 表单只暴露独立任务字段。请求失败保留表单和相同负载的幂等键，成功后刷新列表，显示行高亮或「查看」通知。 |
| MCP 提交初始规划与后续创建 | `createGoal`、`createTask` | 请求内临时标识按类型解析。既有任务可作父节点或依赖目标。初始关系、继承归属区间及审计同一时刻提交。候选图的校验和关系写入使用正式 MyBatis 递归 CTE 与同一 SQLite `IMMEDIATE` 写事务。 |

OpenPencil CLI 读取实际画板，也核对了 Components 页的 Badge `0:20`、Field/Input `0:140`、Dialog `0:511`、Switch `0:1518`、Menu/Option `0:1539`、Filter/Button `0:1576`、Tooltip `0:1806`、Tag/Category `0:1814` 和 Toast/Action `0:1852`。任务和目标列表复用相同筛选控件。
