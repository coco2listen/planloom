# 55: 冻结契约变更：设计缺口补画提出的修订

Type: task
Status: resolved
Blocked by: 54

## Question

HITL：把 [设计缺口补画](54-design-gap-fill.md) 中用户已批准的契约变更提议，按正式契约变更流程写入已冻结的 `docs/contracts/openapi.yaml`。具体包括：修改契约、递增 `info.version`、通过 `docs/contracts/` 的 `npm run verify`、打新的契约 tag。同步更新受影响的覆盖记录与画板，结果交用户确认。ticket 54 各批次批准的提议都追加到本 ticket 的 Comments，在 ticket 54 结束后一次处理。

## Comments

- 提议 1（ticket 54 批次 3，2026-11-19 用户批准）：给 `AttributionCorrectionPreviewVO` 增加 `dateFrom`、`dateTo`、`fromGoal`、`toGoal`，其中目标字段可空，表示「不归属任何目标」。原因：待确认的 `TASK_ATTRIBUTION_CORRECTION` 存储预览目前只有 `segmentCount`、`dayCount`、`totalSeconds`、`deltas`、`globalTotalUnchanged`、`futureBackfillApplies`，用户审核时看不到要更正的日期区间；新目标为「不归属任何目标」时，也无法从 `deltas` 判断。日期区间与目标目前只在请求 `CorrectTaskAttributionDTO` 和确认后的 `AttributionCorrectionVO` 中。契约改完后，task-detail「待确认变更 历史归属更正」与「待确认变更 确认后已失效」的卡片补一行日期区间与原目标、新目标。
- 2026-11-19 用户确认 [待确认变更 历史归属更正](../assets/design-review-55/attribution-correction-pending.png) 与 [待确认变更 确认后已失效](../assets/design-review-55/attribution-correction-invalidated.png) 两张评审图，并同意全量回查通过后打本地 `contract-v1.1.0`。

## Answer

2026-11-19，[`openapi.yaml`](../../../docs/contracts/openapi.yaml) 冻结为 `1.1.0`，本地 annotated tag `contract-v1.1.0` 指向契约提交 `894ae8d`。这次为现有响应增加审核信息，operation、请求和 MCP 工具映射沿用 `1.0.0`。

- `AttributionCorrectionPreviewVO` 增加四个必填字段。`dateFrom`、`dateTo` 是首尾业务日期，`fromGoal` 是 `PreviewRefVO`，`toGoal` 是可空的 `PreviewRefVO`。`toGoal: null` 表示执行更正时移除所选历史目标归属，无新目标。已永久删除的目标仍通过带 `deleted: true`、`name: null` 的引用显示为「已删除的目标」。原目标必填与 [目标与任务模型及可改字段](05-goal-task-model.md) Q16、现行请求及数据库约束一致。
- Web 直接预览和待确认变更共用此结构。两张 `task-detail` 画板均在影响明细首行显示「更正范围」，确认后失效时保留原提议的日期和目标。已更新 [`planloom.fig`](../../../docs/design/frontend/planloom.fig) 与 [模块覆盖对照](../assets/api-coverage/goal-task-pendingchange-decision.md#task-detail21-张)。
- 契约验证通过。`npm run verify` 的 Redocly lint、反向夹具、契约检查与注入快照均通过，共 167 个 operation、51 个 MCP 工具。锁定版 OpenAPI Generator 7.27.0 生成的 500 个 Java 文件编译通过，Orval 8.48.0 生成的 1,235 个 TypeScript 文件通过 `tsc`。Jackson 3 明确输出 `toGoal: null`，新版响应校验接受该值并拒绝缺字段。旧版 Orval/Zod 可解析新版响应，Java 严格响应校验器须与契约同步升级。
- 设计回查通过。用 OpenPencil 0.16.0 完整重建并检查 316 张画板，文字缺失 0。两张改动画板与确认的评审图逐像素一致，其余 314 张与「设计缺口补画」定稿基线逐像素一致，28 张默认导出逐字节一致。目标画板无新增重叠类别。全文件 lint 的 95 条既有错误逐项相同，两处「更正范围」行各增加一条层级信息提示。
- 实际业务服务的响应仍待实现阶段验证；本次用生成代码与临时探针验证序列化和响应校验。
