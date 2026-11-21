# 04: 在任务详情查看、编辑任务并切换状态

Status: ready-for-agent
Blocked by: 03

## What to build

用户在任务详情查看完成标准、执行范围、资料与步骤，看到父子关系、前置依赖与未满足原因，按后端给出的 `allowedActions` 和 `blockedActions` 操作。用户和规划客户端可修改任务允许的属性与执行详情，并按状态机暂停、恢复、取消任务，或把已取消任务恢复为待办。非法的状态转换返回明确的业务错误。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`getTaskDetail` 读回子任务与计数、前驱与后继、继承自根任务的归属、可排程状态、`allowedActions` 与 `blockedActions`。前置未完成与前置已取消分别标明。
- [x] 真实 HTTP + 打包 JAR：经 MCP `updateTask` 与 Web `updateTaskDetails` 修改各自允许的字段，复用 02 的字段级合并与同字段冲突。`pauseTask`、`resumeTask`、`cancelTask`、`restoreTask` 覆盖状态机中的合法转换；已取消可恢复为待办；非法转换返回 409 `INVALID_STATUS_TRANSITION`，后续读取证明状态未变。
- [x] 真实 HTTP 渠道矩阵：本票新增的各 operation 按契约覆盖认证与渠道。`updateTaskDetails` 拒绝 MCP 凭据，独立 DTO 收到越权字段时返回 400 `VALIDATION_FAILED`。
- [x] MockMvc + 正式 Flyway + 真实 SQLite：任务详情聚合读取在同一只读事务和业务时刻内完成，子任务与依赖数量增长时查询次数不变。
- [ ] Playwright + 打包 JAR：从任务列表进入详情，编辑执行详情后关闭浮层，焦点归还；未保存时切换不丢失表单；按 `blockedActions` 显示不可用原因。任务详情按同状态同数据的画板比对，两个视口各保存横向溢出 `0` 的快照，按布局规范记录侧栏滚动。

## 验收追踪

- 用户故事 15、19，以及 28 在任务上的复用。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（任务状态转换）。
- [S2 spec](../spec.md) 实现决定 4、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task` · [目标与任务规则](../../planloom-clarify/issues/05-goal-task-model.md#answer) · [状态徽标规范](../../../docs/design/frontend/status-badge.md)。
- 09 补充近期投入与开始情况，11 交付完成与撤销，14 交付归属变更。

## Comments

- 打包 JAR 验证 `getTaskDetail` 的子任务、计数、双向依赖、根继承、任务排程资格和操作权限。前置从待办切到已取消后，后续任务仍报告未满足并单独标记已取消，记录原因与时间保持一致。真实 HTTP 两笔相反方向的 MCP `updateTask` 并发请求落在不同目标的任务上，结果为 200 与 422 `GRAPH_INVALID/TASK_DEPENDENCY/CYCLE`，回读只出现胜出的边和一次版本更新。该用例补齐 03 的正式渠道并发联验。
- Web 与 MCP 分入口修改同一任务。用旧版本更新不相交的字段成功，同字段返回 409 `VERSION_CONFLICT`。显式 null 可以清空执行详情，越权字段返回 400 `VALIDATION_FAILED`。四个状态动作分别以两种渠道执行，非法转换返回 409 `INVALID_STATUS_TRANSITION`，回读状态与版本未变。渠道矩阵同时覆盖错误令牌、缺少 CSRF、错误来源与渠道禁止。
- MockMvc、正式 Flyway、真实 SQLite 观察到小聚合 1 个子任务、1 个前置、1 个后续，扩大到 25 个子任务、1 个前置、25 个后续仍为 11 次查询、一个 `DEFERRED` 只读事务连接。
- 打包 JAR 的浏览器用例通过从带筛选的任务列表进出、编辑、Esc 和保存后焦点归还、切换表单保留草稿及展示实际删除阻断。1440×900 与 1366×768 的主栏分别为 912 和 838px，右栏为 440px，横向溢出各为 0。以 100px 滚轮步长记录短侧栏吸顶、区内边界及无栏内滚动。
- 严格画板验收暂未通过。用默认画板的任务、关系、完成状态、开始日和耗时驱动页面，以 7,000 像素门槛比较距顶部 56px 以下区域，1440×900 和 1366×768 分别差 74,772 和 67,043 像素。界面仍缺画板中的逐日记录、估计进度、完成及历史归属入口、复习间隔和变更历史，已交付的正文间距也存在差异。画板展示的执行事实由隔离库录入，画板中的三条计划项以等量投入准备，尚未按逐日明细复现。严格视觉门禁使用 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1`。
- 覆盖对照见 [任务详情、编辑与状态实现覆盖](../../planloom-clarify/assets/api-coverage/s2-04-task-detail.md)。09 可经 `TaskQueryService.scheduling` 读取同一对象的排程资格、归属及真实直接前置，07 可沿用按 `goalIds` 筛选的批量 `listTasks`，14 可复用 `updateTask` 已实现的子树有效归属区间更新。
- 集成复核保留任务详情视觉验收项未通过。双视口横向溢出快照及编辑交互通过，严格任务详情画板仍超过阈值。见 [S2 验收对账](../verification.md#画板和视觉残余)。
