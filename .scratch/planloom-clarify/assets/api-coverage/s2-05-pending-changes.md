# S2 任务 05：待确认变更与重大路线变更

依据为 [S2 工单](../../../planloom-s2-goals-tasks-rules/issues/05-pending-changes-and-route-changes.md)、[确认渠道 Q9–Q16](../../issues/02-confirmation-channels.md#answer)、[目标任务模型 Q4／Q10／Q17／Q19](../../issues/05-goal-task-model.md#answer)、[目标与任务契约 Q3–Q8、Q16–Q18](../../issues/49-contract-goal-task.md#answer)、[数据库设计 4.7](../../../../docs/design/database/schema.md)、[冻结 OpenAPI](../../../../docs/contracts/openapi.yaml) 和 [页面定稿](../../issues/54-design-gap-fill.md#answer)。读取了 `planloom.fig` 的 `goal-detail` 和 `Components` 实际节点，并比对打包服务截图。

| 画板与字段 | 入口 | 证据 |
| --- | --- | --- |
| `goal-detail` 0:4572、0:4706，`Change/Value` 0:1694。来源、AI 说明、日期前后值、关联任务数、路线编辑、阶段批次、直接后继影响 | `getGoalDetail`、`listPendingChanges`、`getPendingChange`、`changeGoalRoute`、`switchPhase`、`updateMilestone` | `pending-change-http.json` 和 `pending-change-browser.json`。审核读取提供版本提示，写入事务重算实际影响。 |
| `goal-detail` 0:8455、0:8475、0:8495、0:8533、0:8555，`Alert` 0:477。校验中、执行中、可能失效、拒绝理由、失败和结果待核实 | `confirmPendingChange`、`rejectPendingChange`、`revalidatePendingChange` | 真实页面提交与回读。加载和错误分支用请求拦截验证。错误画板同时展示两种反馈，按实际错误分支分别比对对应提示。 |
| `goal-detail` 0:6803、0:8168。`APPLIED` 显示成功 Toast，`INVALIDATED` 保留提议预览和原因 | `confirmPendingChange` | D5 HTTP 200 与同键重放，D10 真实浏览器失效卡和成功 Toast，横向溢出快照均为 `0`。 |
| `Shell/TopBar` 0:793、`Nav/Item` 0:669、`Badge` 0:20。按主目标归属计数，零隐藏 | `getAppShell`、`listGoals`、`getGoalDetail` | 目标和里程碑以业务入口验收。任务与规则的计数归类以同一 SQLite 实际表行取证，创建及终态业务入口分别由 15、16 联验。 |

## 执行与边界

- `PendingChangeService.propose` 在调用方写事务内保存提议、处理原提议和登记幂等。`PendingChangeExecutor<P,V>.prepare` 计算依据和原始类型化预览，返回共享事务中的写入入口。确认后的业务操作和原提议经 `viaPendingChange` 关联，拒绝、失效保留各自的审计记录。目标详情的近期历史通过 `proposal` 读回原始提议状态。
- `PhaseSwitchExecutor` 的目标绑定采用最近非生命周期字段版本。目标暂停和恢复仍分别更新自身版本，有关阶段的直接写入版本与前驱事实持续校验。SQL 预置暂停和恢复用于验收 05 自身的 `409 GOAL_STATUS_CONFLICT` 与恢复后的原键确认。06 使用真实业务入口覆盖 D6，12 补充退出条件与成果证明校验。
- 里程碑移动更新与新阶段冲突的显式当前任务归属、任务版本与修订。继承归属随根任务读取，历史目标归属及执行事实保留。现有 `outcome_condition(referenced_milestone_id, phase_id)` 复合外键覆盖已退休条件。移动这类仍有历史引用的里程碑返回 `422 REFERENCE_INVALID`，保留历史验收依据与数据库约束。
- 评审回归将 `getGoalDetail` 阶段的当前 `exitConditions` 和成果证明用于阶段切换审核卡。证明的内容、缺少状态、引用和撤回有效性沿用 `goal-detail` 0:5979 与成果证明区域的组件语义。审核状态由现有 `getPendingChange`、`revalidatePendingChange` 与 `confirmPendingChange` 结果决定。见 `pending-phase-evidence.json`。
