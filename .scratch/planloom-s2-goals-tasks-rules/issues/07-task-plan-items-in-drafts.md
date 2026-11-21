# 07: 在草稿中安排 TASK 计划项并显示排程判定

Status: ready-for-agent
Blocked by: 04, 06

## What to build

本票修改 S1 已有的 `dayplan` 草稿模块。规划客户端与用户可以把任务作为 `TASK` 计划项放进草稿。是否可排程由后端计算，要求任务待办、没有已暂停或已取消的祖先，且为独立任务或具有完整有效的单条归属路径。依赖只看直接前置的实际完成状态：前置已取消时单独标明，先排前置再排后续仍报依赖不满足。草稿沿用 S1 的排程冲突规则：Web 可以保存并明示冲突，MCP 拒绝有冲突的写入。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：MCP `replaceDraft` 写入可排程的 `TASK` 计划项，返回 201 或 200；`getDraft` 读回关联任务与可排程状态。对已暂停、已取消、已完成的任务，祖先暂停或取消的任务，以及目标已暂停导致无有效归属路径的任务，分别得到相应的 `NotSchedulableReason`，MCP 写入返回 422 `TASK_NOT_SCHEDULABLE`。
- [ ] 真实 HTTP + 打包 JAR：同一草稿先排前置再排后续，仍读回 `DEPENDENCY_UNMET`；前置已取消时有专门标记，只有前置实际完成后才解除。Web `createDraftItem` 与 `updateDraftItem` 可以保存带冲突的 `TASK` 项并读回冲突，同样的 MCP 写入被拒绝。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：草稿聚合读取在同一只读快照与业务时刻内批量读取关联任务，`TASK` 项数量增长时查询次数不变。
- [ ] Playwright + 打包 JAR：在 Web 草稿中加入任务，查看不可排程原因与依赖不满足的提示。含 `TASK` 的草稿画板（包括 S1 留下的作息未配置完整画板）按同状态同数据比对，并保存横向溢出 `0` 的快照。

## 验收追踪

- 用户故事 17。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（`TASK` 排程）。
- [S2 spec](../spec.md) 实现决定 5、8 · [OpenAPI](../../../docs/contracts/openapi.yaml) `dayplan` · [S1 草稿票](../../planloom-s1-core-loop/issues/07-edit-life-draft.md) · [任务归属 ADR 0002](../../../docs/adr/0002-task-goal-attribution.md)。
- 08 交付发布重校验、正式计划与页面跳转。
