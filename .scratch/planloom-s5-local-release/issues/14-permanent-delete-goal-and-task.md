# 14: 永久删除（三）：目标与任务

Status: resolved
Blocked by: 12

## What to build

用户确认预览后可以永久删除目标或任务。`previewGoalDeletion`、`deleteGoal`、`previewTaskDeletion`、`deleteTask` 都在执行时同事务重新校验。删除目标时保留其下任务并解除归属，失去全部目标的规则自动停用，这些变化只产生一条操作记录。规则历史中的 `DELETE_GOAL` 使用真实渠道，`deletion` 为 null，`contentVersion` 为 `CURRENT`。阶段和里程碑的永久删除不在本票范围（属于 S2）。

## 验收条件

- [x] 目标删除解除归属，规则自动停用，只有一条操作记录。`DELETE_GOAL` 的渠道、`deletion` 和 `contentVersion` 有快照。
- [x] 预览与重校验、删除矩阵、自由文本匹配，以及历史引用与字段修订的清除。
- [x] 版本冲突、幂等重放和 410，沿用 12 票的真实 HTTP 入口。
- [x] 跨模块事务回滚的 MockMvc 用例。
- [x] 打包服务加载所有业务模块后成功启动，作为 Bean 初始化的证据。
- [x] Web 预览和确认的页面快照。

## 验收追踪

- 用户故事 21。
- [S5 spec](../spec.md)「永久删除与残留」 · [S2 spec](../../planloom-s2-goals-tasks-rules/spec.md)。

## Comments

- 实现决定 · 目标删除在同一个 SQLite 写事务内解除任务当前归属、清除该目标的历史归属区间并保留任务。规则在丢失最后一个目标后停用。决策的同一次 `links` 变更只有一次修订。删除结构与终态提议只保留无内容元数据。任务删除清除自身所有修订，子任务只在最后一位父任务的历史中保留匿名删除事实。
- Verified · 隔离打包服务按 Web HTTP 入口核对两种删除的版本冲突、过期预览、同键重放、普通写入和重放 410。目标删除只写一条操作，规则历史显示 `DELETE_GOAL`、`WEB`、`deletion: null`、`CURRENT`。同一用例核对共享任务仍保有其他归属，单目标任务变为独立任务，旧名称的自由文本能匹配，终态提议、受影响的决策链接、历史归属区间及已删实体修订被清理。见 [HTTP 期望](../../../web/tests/expected/permanent-goal-task.json)。
- Verified · 删除矩阵的真实 HTTP 测试覆盖作废执行、待确认提议、完成和阶段切换历史、撤回的成果证明、草稿未安排原因、依赖、复习序列及子任务。正式删除重算后返回相同阻断项。见 [阻断矩阵期望](../../../web/tests/expected/permanent-goal-task-blockers.json)和 [HTTP 期望](../../../web/tests/expected/permanent-goal-task.json)。
- Verified · `GoalTransactionTest` 用 MockMvc 和真实 SQLite 覆盖两条跨模块路径。在写入快照失效序号时注入故障，目标删除的 Task 和 Rule 状态回滚，任务删除的 Decision 关联回滚。同键重试成功。Java 25 `mvn verify` 的 40 条用例通过。PMD 仍打印既有 p3c 解析诊断，构建成功。
- Verified · 隔离打包服务启动所有业务模块后，Playwright 从详情进入确认和阻断对话框，覆盖删除成功、快照状态未确认及返回任务列表。目标预览、任务预览及任务快照状态未确认分别保存 1440×900 与 1366×768 的浏览器截图证据，横向溢出均为 0。见 [浏览器期望](../../../web/tests/expected/permanent-goal-task-browser.json)和 [OpenPencil 覆盖](../../planloom-clarify/assets/api-coverage/s5-14-permanent-goal-task-deletion.md)。
- 已与工单 18 同步任务历史画板 `0:75883` 的差异。画板仍显示已删除子任务的新增条目，数据库矩阵要求随子任务修订一起清除。实现和验收按已定的历史清理规则。
- Failed · 合入共用删除结果弹窗后，以获批正式导出复验同对象、同空状态。1440×900／1366×768 的目标预览差 13,400／13,407 像素，任务预览差 20,745／16,015 像素，任务清理未确认均差 7,390 像素，均超过 7,000 像素门槛。三个浏览器弹窗高度分别为 268、268、270 像素，画板分别为 235、284、232 像素。常规 Playwright 3 条通过，横向溢出均为 0。严格证据见 `/tmp/planloom-s5/evidence/permanent-goal-task-strict-approved/`，结果计入工单 18 的视觉门禁。
- 2026-11-21 · 全量回归核实原有目标详情样例符合新删除条件。Web `allowedActions` 增加 `DELETE`，MCP 原期望不变。复查前后实际 HTTP 只有这个字段的改动后，更新 `goals-http.json`。
- 2026-11-21 · 评审发现目标和任务都要按顺序核对幂等、版本与预览。保留在各自 Service，因为两者锁定及清理的业务对象不同。复用审计及异常类型，按工程规范保留独立的模块事务。
