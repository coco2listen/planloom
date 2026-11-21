# 15: 预览并更正任务的历史归属

Status: ready-for-agent
Blocked by: 05, 14

## What to build

用户在任务详情指定业务日期区间、原目标，以及新的有效目标或「不归属任何目标」，确认前看到区间、原目标、新目标与预计投入变化，只调整指定的历史投入。规划客户端经 MCP 提交同类更正，成为待确认变更。更正在同一事务中重校验并留痕，持续适用于以后补录的匹配事实，保留其他目标的归属、原始执行时段与已冻结的计划版本。物化时，先按开始时刻确定所属区间，再按确认时序应用覆盖该业务日期且匹配原目标的更正。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：Web `previewTaskAttributionCorrection` 读回预计投入变化，`correctTaskAttributionHistory` 后读回更正后的有效归属；MCP 提交返回 202 `TASK_ATTRIBUTION_CORRECTION`，Web 确认后得到一致的有效历史归属。
- [x] 真实 HTTP + 打包 JAR：覆盖多目标时段只改其中一个目标、按顺序应用的两次更正、更正到已归属的目标、更正为不归属任何目标、更正后补录的匹配时段，以及已冻结的计划版本不变。
- [x] 真实 HTTP + 打包 JAR：预览后新增落入区间的时段，确认按契约返回 409 `PREVIEW_OUTDATED` 或 200 `INVALIDATED`。
- [x] 真实 HTTP 渠道矩阵：预览与 Web 直接更正只接受 Web 凭据，MCP 只能提交待确认变更。
- [ ] Playwright + 打包 JAR：在任务详情选择区间与目标、查看预计投入变化后确认。按画板比对。

## 验收追踪

- 用户故事 21。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（历史归属更正）。
- [S2 spec](../spec.md) 实现决定 6、7 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task` · [历史归属预览契约修订](../../planloom-clarify/issues/55-contract-change-from-gap-fill.md#answer) · [任务归属 ADR 0002](../../../docs/adr/0002-task-goal-attribution.md)。
- 归属统计与历史读取在 S3 联验。


## Comments

- 2026-11-20：按 OpenAPI，`correctTaskAttributionHistory` 是 Web 和 MCP 共用的路由。Web 提交 `previewBasis` 后执行，MCP 创建 `TASK_ATTRIBUTION_CORRECTION` 提议，经 Web 审核。Web 预览限 Web。更正结果不包含逐时段目标 ID，经真实 HTTP 写入后用同一隔离 SQLite 最小只读查询核对物化结果。
- 真实 JAR 已验证同一确认时刻按雪花标识稳定排序、新目标去重、清除指定目标、以后补录、冻结计划保留，以及写入故障后更正、物化和待确认状态同时回滚。预览后的重叠补录分别产生 Web `409 PREVIEW_OUTDATED` 和待确认变更 `200 INVALIDATED`。
- Playwright 已验证任务详情的更正流程、影响摘要、提议失效显示及双视口横向溢出为 0。正式画板整页像素验收未通过，保留 7,000 像素门槛及原验收项。以任务 14 打包 JAR 对照，既有任务详情的整页基线也超过门槛。具体数据见 [API 覆盖记录](../../planloom-clarify/assets/api-coverage/s2-15-attribution-correction.md)。
