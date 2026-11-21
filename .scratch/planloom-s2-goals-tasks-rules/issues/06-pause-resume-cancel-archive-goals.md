# 06: 预览并暂停、恢复、取消与归档目标和里程碑

Status: ready-for-agent
Blocked by: 05

## What to build

用户在 Web 先预览暂停、恢复与取消目标或里程碑的影响，了解后果后再执行。规划客户端经 MCP 提交的同类操作成为待确认变更，与 Web 直接执行共用业务校验。已取消的目标与里程碑是终止状态。取消目标或里程碑时，其名下的待确认变更同事务失效，数量相应减少。已完成或已取消的目标可以归档与取消归档。

本票交付 Web 直接重大操作的 `previewBasis` 机制：预览只读，并对直接写入的对象绑定版本、对间接对象绑定相关事实；执行时在同一写事务中重算并比较。13 的目标完成和后续预览复用这一机制。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：Web 依次调用 `previewGoalPause`、`pauseGoal`、`previewGoalResume`、`resumeGoal`、`previewGoalCancel`、`cancelGoal`，以及 `previewMilestonePause`、`pauseMilestone`、`previewMilestoneResume`、`resumeMilestone`、`previewMilestoneCancel`、`cancelMilestone`，读回新状态、影响范围与留痕。预览后直接写入对象的版本发生变化时，执行返回 409 `PREVIEW_OUTDATED`。只读预览不产生业务写入或修订。MCP 调用同类 operation 返回 202 待确认变更。
- [x] 真实 HTTP + 打包 JAR（D6）：经 05 提交阶段切换并保持 `PENDING`，暂停目标后确认返回 409 `GOAL_STATUS_CONFLICT`，提议仍为 `PENDING` 且无部分写入；恢复目标后可确认。
- [x] 真实 HTTP + 打包 JAR（D8）：目标名下有 `PENDING` 延期提议，取消目标后读回提议为 `INVALIDATED` 且有原因，`pendingGoalChangeCount` 相应减少。已取消的目标和里程碑拒绝再恢复。`archiveGoal` 与 `unarchiveGoal` 只对已完成或已取消的目标生效，并影响 `listGoals` 的归档开关结果。
- [x] 真实 HTTP 渠道矩阵：本票新增的各 operation 按契约覆盖认证与渠道。Web 直接执行缺少 `previewBasis` 时拒绝，MCP 传 `previewBasis` 返回 400 `VALIDATION_FAILED`。
- [x] MockMvc + 正式 Flyway + 真实 SQLite：取消目标与名下提议失效之间注入故障，目标状态、提议状态与计数一并回滚。
- [ ] Playwright + 打包 JAR：在目标详情查看暂停与取消预览后确认，读回状态徽标与导航计数；预览过期时提示重新预览。在列表切换归档开关。

## 验收追踪

- 用户故事 9、10。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) D6、D8（目标永久删除预览的解除部分交 S5）、I1（状态转换）。
- [S2 spec](../spec.md) 实现决定 2、4、7 · [OpenAPI](../../../docs/contracts/openapi.yaml) `goal` · [确认渠道](../../planloom-clarify/issues/02-confirmation-channels.md#answer) · [目标与任务规则](../../planloom-clarify/issues/05-goal-task-model.md#answer)。
- 07 依据目标已暂停判断归属路径失效，13 复用 `previewBasis` 验证 D1–D4。


## Comments

- 打包 JAR 的 D6 使用真实目标暂停和恢复。暂停期间阶段切换确认返回 `409 GOAL_STATUS_CONFLICT`，仍为 `PENDING`，阶段状态保持 `NOT_STARTED`。恢复后使用原确认键执行，提议为 `APPLIED`，阶段为 `IN_PROGRESS`。
- D8 验证 Web 取消目标与里程碑分别使有关提议以业务原因失效，导航计数随之降低。MCP 的六种提议均经 Web 确认为 `APPLIED`。目标取消提议确认时，关联里程碑的延期提议失效，当前取消提议正常执行。独立初始状态下验证已取消的目标与里程碑不可恢复。已完成目标的归档状态通过隔离库准备，归档与取消归档均走正式 HTTP，目标完成操作由 13 交付。
- 14 个 API 的认证或渠道矩阵通过。Web 直接执行必须提供预览依据。MCP 携带 `previewBasis` 或 Web 携带提议专用字段都会返回 `400 VALIDATION_FAILED`，显式 null 同样拒绝。Web 预览无需幂等键。只读预览不产生审计写入，直接对象版本或相关间接事实变化会返回 `409 PREVIEW_OUTDATED`，普通任务预计耗时变化不影响确认。
- MockMvc、正式 Flyway、真实 SQLite 在失效写入处注入故障，目标、修订、待确认提议及导航计数回滚，成功使用原幂等键重试。
- 浏览器操作通过暂停、回焦、过期预览就地刷新再确认、恢复、取消、徽标及导航回读与归档列表切换。1440×900、1366×768 的页面和弹窗横向溢出均为 0。整页严格比对仍超出 7,000 像素门槛，这一项保留未勾选。暂停预览在两个视口分别相差 71,828 与 64,326 像素，过期预览相差 76,101 与 65,268 像素，取消预览相差 83,174 与 107,943 像素。严格门禁使用 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1`。生命周期按钮沿用标题与编辑栏的高度，原目标列表返回、侧栏滚动与待确认卡片的快照无需更新。
- [画板和契约覆盖记录](../../planloom-clarify/assets/api-coverage/s2-06-goal-lifecycle.md)。07 可以直接调用 `TaskQueryService.scheduling(long)`，其中目标状态、阶段、里程碑与祖先状态按完整路径计算。13 可复用 `GoalLifecyclePreviewService.goalFacts`、`basis` 与 `verify`，以及 `GoalLifecycleCore.requireVersion` 与状态写入。归档已完成目标若撤销完成，SQLite 要求在同一事务内满足目标归档约束。
- 集成复核保留正式生命周期画板验收项未通过。真实 HTTP 生命周期、回滚与 Web 交互快照通过，双视口像素残余见 [S2 验收对账](../verification.md#画板和视觉残余)。
