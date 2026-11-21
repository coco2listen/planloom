# 14: 变更任务归属并按开始时刻物化执行归属

Status: ready-for-agent
Blocked by: 09

## What to build

用户和规划客户端可以变更根任务的目标归属，也可以调整任务结构。子任务沿用新根任务的归属，变更前的执行投入保留原归属。普通归属变更同步维护整棵子树的有效归属区间。带自身归属的根任务设置父任务时，必须明确传入 `clearOwnAttributions`，关闭旧区间、继承新归属与记入修订原子完成。

本票修改 S1 已有的执行时段写入：新建执行时段或修改其开始时刻时，按开始时刻所属的历史区间物化归属。同一有效目标只物化一次，作废的时段保留恢复所需的归属。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR（E1）：对带归属的根任务设置父任务，不传 `clearOwnAttributions` 时返回 422，传入后原子完成，读回新的继承归属，历史执行归属不变。`updateTaskAttributions` 变更或移动任务后，整棵子树从同一生效时刻切换归属。无法拼接为有效状态的归属路径返回 422 `ATTRIBUTION_INVALID`。
- [ ] 真实 HTTP + 打包 JAR：覆盖以下情形的物化结果——跨日时段、修正开始时刻、归属变更后晚补录早于变更时刻的时段，以及一个时段归属三个目标。读回的物化归属中，同一目标只出现一次。作废再恢复时段后，物化归属不变。
- [ ] 真实 HTTP 渠道矩阵：`updateTaskAttributions` 与调整父任务的入口按契约覆盖认证与渠道。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：带 `clearOwnAttributions` 的变更在中途注入故障时，旧归属、父子关系、版本与修订均保持。用同一测试读库取证 API 无法呈现的物化行。
- [ ] Playwright + 打包 JAR：在任务详情调整归属与父任务，查看继承关系与 `clearOwnAttributions` 的确认提示。按画板比对。

## 验收追踪

- 用户故事 16。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) E1、G2（一个时段三个目标只计一次，S2 部分）、I1（归属维护与物化）。
- [S2 spec](../spec.md) 实现决定 5、6 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task` · [任务归属 ADR 0002](../../../docs/adr/0002-task-goal-attribution.md)。
- 15 在物化之上应用历史更正。最终统计口径交 S3。
