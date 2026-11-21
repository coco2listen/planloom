# 14: 变更任务归属并按开始时刻物化执行归属

Status: resolved
Blocked by: 09

## What to build

用户和规划客户端可以变更根任务的目标归属，也可以调整任务结构。子任务沿用新根任务的归属，变更前的执行投入保留原归属。普通归属变更同步维护整棵子树的有效归属区间。带自身归属的根任务设置父任务时，必须明确传入 `clearOwnAttributions`，关闭旧区间、继承新归属与记入修订原子完成。

本票修改 S1 已有的执行时段写入：新建执行时段或修改其开始时刻时，按开始时刻所属的历史区间物化归属。同一有效目标只物化一次，作废的时段保留恢复所需的归属。

## 验收条件

- [x] 真实 HTTP + 打包 JAR（E1）：对带归属的根任务设置父任务，不传 `clearOwnAttributions` 时返回 422，传入后原子完成，读回新的继承归属，历史执行归属不变。`updateTaskAttributions` 变更或移动任务后，整棵子树从同一生效时刻切换归属。目标、阶段、里程碑引用不能组成合法归属时返回 422 `ATTRIBUTION_INVALID`。结构合法但尚无可排程路径时读回不可排程原因。
- [x] 真实 HTTP + 打包 JAR：覆盖以下情形的物化结果——跨日时段、修正开始时刻、归属变更后晚补录早于变更时刻的时段，以及一个时段归属三个目标。读取同一隔离 SQLite 规划空间的物化归属，同一目标只出现一次。作废再恢复时段后，物化归属不变。
- [x] 真实 HTTP 渠道矩阵：`updateTaskAttributions` 与调整父任务的入口按契约覆盖认证与渠道。
- [x] MockMvc + 正式 Flyway + 真实 SQLite：带 `clearOwnAttributions` 的变更在中途注入故障时，旧归属、父子关系、版本与修订均保持。用同一测试读库取证 API 无法呈现的物化行。
- [x] Playwright + 打包 JAR：由 MCP 调整归属与父任务，任务详情按子任务画板读回父任务链接与继承归属。MCP 请求核对 `clearOwnAttributions`，Web 关系只读。

## 验收追踪

- 用户故事 16。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) E1、G2（一个时段三个目标只计一次，S2 部分）、I1（归属维护与物化）。
- [S2 spec](../spec.md) 实现决定 5、6 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task` · [任务归属 ADR 0002](../../../docs/adr/0002-task-goal-attribution.md)。
- 15 在物化之上应用历史更正。最终统计口径交 S3。


## Comments

- 2026-11-20：按 [任务模型 Q12.2](../../planloom-clarify/issues/05-goal-task-model.md#answer)、[任务契约 Q21](../../planloom-clarify/issues/49-contract-goal-task.md#answer)和 `updateTask`、`updateTaskAttributions` 契约，普通归属与父任务写入为 MCP 专属。子任务画板的父任务与归属是 Web 只读。原验收文字提到 Web 普通编辑和确认提示，与定稿渠道冲突，改用真实 HTTP 验证确认标志，并由 Playwright 验证实际子任务画板的父任务、继承归属和双视口布局。任务 15 提供历史归属更正的 Web 入口。
- 配置不合法与当前不能排程使用不同业务结果。引用错配返回 `422 ATTRIBUTION_INVALID`；结构合法、状态不满足 Q15 时，任务详情读回 `NO_ACTIVE_ATTRIBUTION_PATH`。时段的目标归属由正式 HTTP 触发，同一隔离 SQLite 读回。
- 详细依据、测试入口和任务 15 的物化接点见 [API 覆盖记录](../../planloom-clarify/assets/api-coverage/s2-14-task-attribution.md)。跨目标全局投入统计在 S3 联验。
