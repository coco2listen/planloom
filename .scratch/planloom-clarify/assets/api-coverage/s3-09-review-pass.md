# S3-09 复习达标的设计与契约覆盖

| 来源 | 对账 |
|---|---|
| 业务规则与 ADR | [作息、规则与复习 Q20、Q23、Q24、Q28](../../issues/06-schedule-rules-review.md)要求用户独立确认、按承载业务日期计算、当前轮且顺序有效。按 [ADR 0012](../../../../docs/adr/0012-result-wrapper-and-api-model-naming.md) 和 [ADR 0014](../../../../docs/adr/0014-openapi-as-design-document.md) 手写 `Result<ReviewSequenceVO>` 和 `Problem`。 |
| 数据设计 | [数据库设计](../../../../docs/design/database/schema.md)的 `review_pass` 与有效达标部分唯一索引。承载关联、达标、序列更新、审计及幂等在同一个 SQLite 写事务内完成。 |
| 页面要求与交互 | [S3 spec](../../../planloom-s3-review-stats/spec.md)、[09](../../../planloom-s3-review-stats/issues/09-confirm-review-pass.md)和[复盘状态变体](../../issues/42-day-review-state-variants.md)。确认对话框展示范围和标准，提交中锁定，同轮两块读回达标状态。早于到期日、轮次顺序和已达标原因显示在复习详情。 |
| 正式画板与 Components | OpenPencil CLI 实读 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 的日计划 `0:10736`、`0:11069`，复盘中计划外活动的达标/拒绝 `0:8374`、`0:8705`、`0:9011`、`0:9317`。使用既有对话框、详情及错误提示结构。复盘写入入口归 13。 |
| HTTP | [OpenAPI](../../../../docs/contracts/openapi.yaml) 的 `confirmReviewPass`，仅 Web，成功及同键重放 201。拒绝优先报告已达标轮次。承载日期同时违反顺序和到期时返回更具体的 `REVIEW_ROUND_ORDER`。未来日期无法确认，按承载引用不符合条件返回 `422 REFERENCE_INVALID`。 |

幂等重放通过 `AuditService` 保留原 201 并回读已保存的序列。执行状态和估计进度均没有用于推断达标，确认也不改写执行记录。
