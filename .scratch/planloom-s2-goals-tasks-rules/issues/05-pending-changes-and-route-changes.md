# 05: 审核待确认变更并执行重大路线变更

Status: ready-for-agent
Blocked by: 02

## What to build

规划客户端只在确需变更既有路线时提交重大路线变更、阶段切换或里程碑延期，结果为类型化的 `PENDING_CHANGE`。用户在目标详情就地看到待确认变更、AI 说明与实际影响，确认、拒绝或重新校验后读到实际结果与有关对象的新状态。阶段切换按直接前驱执行；已取消的前驱只有经路线变更明确确认跳过后才解除阻断；阶段批量变化整体提交。

本票交付待确认变更的完整生命周期，后续票复用：每个主目标对象最多一条 `PENDING`，取代时旧变更转为 `SUPERSEDED` 并与新建原子提交。预览只读，执行时重算影响范围与阻断条件。预览依据失效返回 200 并同事务保存 `INVALIDATED` 与原因，可恢复的业务阻断返回 409 并保留 `PENDING`，只有 `APPLIED` 表示已执行。终态保留原始提议、理由与执行结果。导航与顶栏按主目标归属显示真实数量，数量为零时隐藏徽标。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：MCP 调用 `changeGoalRoute`、`switchPhase` 与延期的 `updateMilestone` 返回 202 `PENDING_CHANGE_CREATED`。Web 经 `listPendingChanges`、`getPendingChange` 读取后确认，读回 `APPLIED`、新路线与留痕；拒绝时读回 `REJECTED` 与理由，原对象不变。已取消的前驱未经明确跳过时，阶段切换仍被阻断。
- [ ] 真实 HTTP + 打包 JAR（D5）：确认前改变预览依据，确认返回 200 `INVALIDATED`，状态、原因、审计与幂等记录一并提交；同键重放返回同一结果且无新写入。`revalidatePendingChange` 在可能失效时返回服务器结果。
- [ ] 真实 HTTP + 打包 JAR（D7）：延期与改名同次提交返回 422 `POSTPONE_NOT_COMBINABLE`，名称不变且不生成提议。同一主目标对象再次提交时，按契约取代或返回 409 `PENDING_CHANGE_EXISTS`；处理已结束的提议返回 409 `PENDING_CHANGE_RESOLVED`。
- [ ] 真实 HTTP + 打包 JAR：`getAppShell` 的 `pendingGoalChangeCount`、`pendingTaskChangeCount`、`pendingRuleChangeCount` 随提议的新建、取代与终态正确增减。
- [ ] 真实 HTTP 渠道矩阵：`confirmPendingChange`、`rejectPendingChange`、`revalidatePendingChange` 只接受 Web 凭据，读取双方可用。MCP 传 `previewBasis` 返回 400 `VALIDATION_FAILED`。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：在确认执行中途注入故障，提议状态、路线与修订一并回滚。强制并发交错的同对象提交只留一条 `PENDING`，取代与新建原子提交。
- [ ] Playwright + 打包 JAR（D10）：在目标详情就地审核待确认变更；结果为 `INVALIDATED` 时按 `PendingChangeVO.status` 显示失效，不提示确认成功。导航徽标在数量为零时隐藏。待确认变更的可达状态按画板比对，并保存横向溢出 `0` 的快照。

## 验收追踪

- 用户故事 6、27、29、34。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) D5、D7、D10，E4（待确认变更确认回滚的进程内证据），I1（待确认变更）。
- [S2 spec](../spec.md) 实现决定 3、7 · [OpenAPI](../../../docs/contracts/openapi.yaml) `pendingchange`、`goal` · [确认渠道](../../planloom-clarify/issues/02-confirmation-channels.md#answer) · [目标任务契约决定](../../planloom-clarify/issues/49-contract-goal-task.md#answer)。
- 06 用暂停目标验证 D6，12 为 `switchPhase` 补充退出条件与成果证明校验，15、16 复用待确认变更。
