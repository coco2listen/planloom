# 01: 经 MCP 提交目标路线并在 Web 浏览目标

Status: resolved
Blocked by: None (can start immediately)

## What to build

规划客户端经 MCP 一次提交目标及其并行阶段、里程碑与成果条件，保留对话中已谈定的路线结构。用户在 Web 目标列表按名称、状态、优先级和截止日期搜索、筛选与排序，刷新或返回后恢复视图、选中项和滚动位置。在目标详情只读查看阶段的前驱、后继与退出条件，以及里程碑、已达成里程碑与已完成任务的计数。本票只交付 `createGoal` 的阶段与里程碑部分，嵌套 `tasks` 由 03 扩展。

阶段先后关系是本片第一类图约束：本票落地递归 CTE 经 MyBatis XML 在同一 Spring `IMMEDIATE` 事务、同一连接上完成校验与写入的做法，按完整变更后图检查批量成环。任务父子、任务依赖与决策依赖复用这一做法。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：用有效 MCP Bearer 调用 `createGoal`，提交含并行阶段、阶段先后、归入阶段与直接属于目标的里程碑及成果条件的路线，返回 201 及临时 ID 到正式 ID 的映射。随后 `getGoalDetail` 与 `listGoals` 读回同一结构、版本与计数。提交阶段自环或批内成环返回 422 `GRAPH_INVALID`，后续读取证明没有部分写入。
- [x] 真实 HTTP + 打包 JAR：`listGoals` 覆盖名称搜索、状态缺省与 `ALL` 的区别、独立的归档开关、优先级与截止日期排序。期望快照包含响应顺序与筛选回显。
- [x] 真实 HTTP 渠道矩阵：`createGoal`、`listGoals`、`getGoalDetail` 按契约覆盖无效令牌 401 `MCP_TOKEN_INVALID` 与 `WWW-Authenticate`、Web 凭据调用 MCP 专属入口 403 `CHANNEL_FORBIDDEN`、共用读取双方可用，MCP 读取不暴露 Web 专属动作。
- [x] MockMvc + 正式 Flyway + 真实 SQLite：用 `SqlObservation` 取证阶段图校验与写入在同一 `IMMEDIATE` 事务和连接上完成且无重复 `BEGIN`。强制并发交错的两笔阶段写入合起来成环时，后提交一方被拒绝。目标详情聚合读取在同一只读事务和业务时刻内完成，阶段与里程碑数量增长时查询次数不变。
- [x] Playwright + 打包 JAR：在目标列表组合筛选、排序后进入详情再返回，恢复 URL、选中项与滚动位置。目标列表与目标详情按同状态同数据的 OpenPencil 画板比对，在两个验收视口分别保存横向溢出 `0` 的快照，按布局规范记录侧栏滚动。

## 验收追踪

- 用户故事 1（阶段与里程碑部分）、2、3、5。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（阶段图约束）、I2（递归 CTE 经 MyBatis XML 同事务的首个证据）。
- [S2 spec](../spec.md) 实现决定 3、5、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `goal` · [目标与任务规则](../../planloom-clarify/issues/05-goal-task-model.md#answer) · [目标任务契约决定](../../planloom-clarify/issues/49-contract-goal-task.md#answer) · [页面字段覆盖](../../planloom-clarify/assets/api-coverage/goal-task-pendingchange-decision.md) · [页面布局与滚动](../../../docs/design/frontend/page-layout.md)。
- 03 扩展 `createGoal.tasks`，02 交付普通编辑，05 交付重大路线变更。

## Comments

- 创建、读回与回滚通过。打包 JAR 的 `goals-http.json` 记录 201、五个有类型的 ID 映射、同键重放、双分支、前向引用、两种里程碑归属和两类成果条件。自环与三阶段环均返回 422 `GRAPH_INVALID`，按名称重新读取均为零项。
- 筛选、排序与渠道通过。真实 SQLite 预置已完成和已归档对象，因为生命周期操作由后续票交付。快照记录请求筛选和返回顺序、总数、进度计数。OpenAPI 的 `GoalListVO` 只有 `items` 和 `total`，且列表项无版本字段，筛选值由测试记录在每组请求旁，版本从创建和详情读回核对。三条路由用无效 Bearer 均返回 401 `MCP_TOKEN_INVALID` 及 `WWW-Authenticate: Bearer`，合法 Web 写入请求返回 403 `CHANNEL_FORBIDDEN`，两个读取接口支持双方，MCP 详情不返回 Web 专属完成动作。
- `GoalTransactionTest` 通过。阶段图递归 CTE 和关系写入使用同一个 SQL 连接，SQLite 处于 `IMMEDIATE`，没有额外 `BEGIN`。SQLite 的 BusyHandler 确认后写实际遇到锁，先写提交后后写因成环被拒绝，读回只保留第一条边。详情从 2 个阶段和 1 个里程碑增加到各 24 个，读取次数均为 15，同一只读事务、同一连接。读取中跨过日界仍保留原日期的截止提示，下一请求才显示今天到期。
- Playwright 交互通过。列表组合筛选和排序后进入详情，返回和刷新均恢复 URL、所选行焦点和滚动位置，滚动差为 0。阶段浮层读回前驱、后继、退出条件和对应里程碑，Esc 恢复触发按钮焦点。两页在 1440×900 与 1366×768 的横向溢出均为 0，`goals-visual.json` 记录双视口侧栏高度、短侧栏吸顶、长侧栏反向滚动和工作区约束。侧栏位置使用 Playwright 的程序化滚动采样。
- 目标列表视觉分项通过。以最终确认的 OpenPencil「没有任何目标」画板为准，1440×900 改用 `review/candidate` 的正式定稿对应图，1366×768 使用 `review/narrow-candidate`。打包 JAR 的列表内容区修复前分别相差 12,608 和 7,314 像素，修复后均相差 3,556 像素，低于原有 7,000 像素阈值。两个视口重复截图差异均为 0，向右平移 8 像素后差异均为 7,763，触发门槛。像素和校准证据见 `goals-visual.spec.ts` 的 Playwright 附件。
- 目标详情视觉分项通过。用 OpenPencil 核对正式 `planloom.fig` 的 `goal-detail / 变体 / 空目标`（`0:5761`）及最终评审的双视口 PNG。最新打包 JAR 的空目标内容区由两个视口均相差 14,164 像素降到均相差 6,529 像素，低于 7,000 像素阈值。比较区域仍为顶部导航 56 px 以下，DPR 仍为 1。重复截图差异均为 0，向右平移 8 px 后相差 13,906 像素，触发门槛。画板中的投入示例为「0 小时」，接口按冻结口径返回 null，页面和快照保留「未记录耗时」。画板的「更多」入口对应 S5 的目标永久删除。此处提供暂停、取消、完成确认与属性编辑操作。
