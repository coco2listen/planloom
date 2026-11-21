# 15: 预览并更正任务的历史归属

Status: ready-for-agent
Blocked by: 05, 14

## What to build

用户在任务详情指定业务日期区间、原目标，以及新的有效目标或「不归属任何目标」，确认前看到区间、原目标、新目标与预计投入变化，只调整指定的历史投入。规划客户端经 MCP 提交同类更正，成为待确认变更。更正在同一事务中重校验并留痕，持续适用于以后补录的匹配事实，保留其他目标的归属、原始执行时段与已冻结的计划版本。物化时，先按开始时刻确定所属区间，再按确认时序应用覆盖该业务日期且匹配原目标的更正。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：Web `previewTaskAttributionCorrection` 读回预计投入变化，`correctTaskAttributionHistory` 后读回更正后的有效归属；MCP 提交返回 202 `TASK_ATTRIBUTION_CORRECTION`，Web 确认后得到一致的有效历史归属。
- [ ] 真实 HTTP + 打包 JAR：覆盖多目标时段只改其中一个目标、按顺序应用的两次更正、更正到已归属的目标、更正为不归属任何目标、更正后补录的匹配时段，以及已冻结的计划版本不变。
- [ ] 真实 HTTP + 打包 JAR：预览后新增落入区间的时段，确认按契约返回 409 `PREVIEW_OUTDATED` 或 200 `INVALIDATED`。
- [ ] 真实 HTTP 渠道矩阵：预览与 Web 直接更正只接受 Web 凭据，MCP 只能提交待确认变更。
- [ ] Playwright + 打包 JAR：在任务详情选择区间与目标、查看预计投入变化后确认。按画板比对。

## 验收追踪

- 用户故事 21。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（历史归属更正）。
- [S2 spec](../spec.md) 实现决定 6、7 · [OpenAPI](../../../docs/contracts/openapi.yaml) `task` · [历史归属预览契约修订](../../planloom-clarify/issues/55-contract-change-from-gap-fill.md#answer) · [任务归属 ADR 0002](../../../docs/adr/0002-task-goal-attribution.md)。
- 归属统计与历史读取在 S3 联验。
