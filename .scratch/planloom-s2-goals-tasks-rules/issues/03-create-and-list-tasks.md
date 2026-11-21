# 03: 创建任务并在 Web 任务列表中查找

Status: ready-for-agent
Blocked by: 02

## What to build

规划客户端可经 MCP 单独创建任务，也可在 `createGoal` 中嵌套提交任务，一次保留目标、阶段、里程碑与任务的整体结构。用户可在 Web 创建无目标归属的独立任务。在任务列表中，用户可按名称、目标、活动标签、优先级、期限、状态与开始情况组合筛选，共享任务只出现一次，返回列表时恢复视图。

任务父子与任务依赖复用 01 的图约束做法：禁止依赖指向自己、祖先或后代，跨目标依赖同样检查成环，单批变更按完整变更后图校验。子任务继承根任务的目标归属。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：MCP `createGoal` 嵌套提交含父子、依赖与归属的任务，`createTask` 创建挂在已有目标下的任务，Web `createIndependentTask` 创建独立任务，读回 ID 映射、继承归属与版本。依赖指向自身、祖先或后代、跨目标成环与单批共同成环都返回 422 `GRAPH_INVALID`，后续读取证明整批未写入。
- [x] 真实 HTTP + 打包 JAR：`listTasks` 覆盖各筛选维度的组合、`TaskStatusFilter` 缺省与 `ALL`、独立的归档开关，并证明归属多个目标的共享任务只出现一次。尚无执行事实时，开始情况筛选按派生规则返回未开始；09 补充有执行事实的情形。
- [x] 真实 HTTP 渠道矩阵：`createTask`、`createIndependentTask`、`listTasks` 及扩展后的 `createGoal` 按契约覆盖认证与渠道，Web 专属的 `createIndependentTask` 拒绝 MCP 凭据。
- [x] MockMvc + 正式 Flyway + 真实 SQLite：取证任务父子与依赖校验在同一 `IMMEDIATE` 事务和连接上完成；强制并发交错的两笔依赖写入合起来成环时，后提交一方被拒绝。列表关联读取的查询次数不随条目数增长。
- [ ] Playwright + 打包 JAR：在 Web 新建独立任务，组合筛选后进入任务再返回列表，恢复 URL、选中项与滚动位置。任务列表按同状态同数据的画板比对，两个视口各保存横向溢出 `0` 的快照。

## 验收追踪

- 用户故事 1（任务部分）、12、13、14。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（任务图约束）、I2（任务图同事务）。
- [S2 spec](../spec.md) 实现决定 4、5、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task` · [任务归属 ADR 0002](../../../docs/adr/0002-task-goal-attribution.md) · [目标与任务规则](../../planloom-clarify/issues/05-goal-task-model.md#answer) · [页面字段覆盖](../../planloom-clarify/assets/api-coverage/goal-task-pendingchange-decision.md)。
- 04 交付任务详情与状态，14 交付归属变更。

## Comments

- 2026-11-20：合同与画板覆盖见 [任务创建与列表](../../planloom-clarify/assets/api-coverage/s2-task-create-list.md)。打包 JAR 快照验证三个创建入口、临时标识类型、版本和幂等重放。跨目标共享任务及其子任务的初始历史区间与创建时刻相同；HTTP 分别回读父节点、归属、筛选及失败后的空结果。
- 创建接口不能预先引用另一笔创建尚未分配的真实任务 ID。用正式 Spring 容器、Flyway、SQLite 和生产 `TaskGraphService.apply`，对两个已有不同目标归属的任务强制写锁交错。先提交边保留，后提交返回 `GRAPH_INVALID/CYCLE`。`updateTask` 正式 HTTP 并发联验归 04。MockMvc 创建同时观测到图校验、父边写入和依赖写入共用一个 `IMMEDIATE` 连接。3 行与 24 行列表均为 10 次查询、一个 `DEFERRED` 只读连接。
- Web 通过任务行进入 `/tasks/$taskId` 并返回。03 交付任务标题与返回入口，04 接入任务详情与状态动作。浏览器快照核对组合筛选、URL、选中、焦点、滚动及双视口横向溢出 `0`。同状态、同 14 项数据比较正式画板正文，1440 与 1366 分别观测 31,464 和 25,404 像素差，容差分别为 35,000 和 29,000；重复截图差为 0，故意横移 28px 均超容差。画板已有的状态与执行事实用隔离库准备，09 负责执行入口和派生口径联验。
- 2026-11-20：按 OpenPencil 正式画板的 22px 任务名行框、父任务说明间距、活动标签徽标和筛选栏内距校正页面。使用同一 14 项数据、正式 PNG 和原正文区域，恢复 S1 的 7,000 像素容差及 1px 横移校准。打包 JAR 实测 1440×900 为 7,824 像素差，仍超出 824 像素。1366×768 为 6,730 像素差，通过。重复截图两档均为 0，横移后分别为 31,110 和 26,826，均触发门槛。常规任务 HTTP、新建及列表返回、数据状态、校准与横向溢出快照共 3 项通过。严格视觉门禁沿用 S1 的 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1`，两档预期均为通过，本次明确报告 1440×900 未通过。
- 2026-11-20：复跑打包 JAR，常规 3 项通过，严格模式复现 7,824／6,730 像素差与双视口横向溢出 `0`。OpenPencil 和 Chromium 的列坐标、59px 行步距、任务名行框及字重一致。宽屏有 3,458 个差异像素位于任务名区域，分别平移文字区域的诊断中，原始位置差异最小。画板由 CanvasKit 以 2× 绘制后缩至 1×，浏览器按 1× 截图。取消现有的字体抗锯齿设置使宽屏差异增加至 13,560，单独试用 `geometricPrecision` 仍为 7,824。宽屏严格视觉验收仍超出 824 像素，现有差异未找到有画板依据的页面改动可消除。[OpenPencil PNG 导出逻辑](../../../docs/design/frontend/tools/headless.mjs)
- 集成复核恢复未完成状态。Web 新建、查找、返回视图和双视口横向溢出快照通过。1440×900 的正式对照仍以 7,824 像素超过 7,000 上限，1366×768 为 6,730。见 [S2 验收对账](../verification.md#画板和视觉残余)。
