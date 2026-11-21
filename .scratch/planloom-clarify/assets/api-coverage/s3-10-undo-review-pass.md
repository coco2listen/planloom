# S3-10 撤销达标和承载阻断的设计与契约覆盖

| 来源 | 对账 |
|---|---|
| 业务规则与 ADR | [作息、规则与复习 Q21、Q27–Q29](../../issues/06-schedule-rules-review.md)要求只撤销最近有效达标，保留确认和撤销历史。通过业务所属 Service 查询达标；按 [ADR 0012](../../../../docs/adr/0012-result-wrapper-and-api-model-naming.md)、[ADR 0014](../../../../docs/adr/0014-openapi-as-design-document.md)手写接口。 |
| 数据设计 | [数据库设计](../../../../docs/design/database/schema.md)的 `review_pass.revoked_at` 与 `revoked_operation_id` 同一事务更新，重算轮次，不改承载和执行记录。 |
| 页面要求与交互 | [S3 spec](../../../planloom-s3-review-stats/spec.md)与[票 10](../../../planloom-s3-review-stats/issues/10-undo-review-pass-and-blocking.md)。可撤销的有效达标在共用详情提供动作；虚假绕过删除和作废受到服务约束。 |
| 正式画板与 Components | OpenPencil CLI 实读 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 的日计划「本轮已确认达标」`0:11069`、复盘「计划外活动复习已达标」`0:8374` 与共用操作组件。实现右栏撤销和受阻反馈。 |
| HTTP | [OpenAPI](../../../../docs/contracts/openapi.yaml) 的 `undoReviewPass` 仅 Web。作废和改变活动复习关联返回 `ACTIVITY_HAS_REVIEW_PASS`，计划项按 `PLAN_ITEM_HAS_EXECUTION_FACTS` 拒绝。 |

`ExecutionFact` 没有达标枚举。只有达标阻断时用契约已有的 `HAS_EXECUTION_FACTS` 和显式原因，不添加未约定的事实类型。作废序列仍保留未撤销原始达标，在契约允许的范围内保护承载记录。
