# S3-02 到期复习轮次的设计与契约覆盖

| 来源 | 对账 |
|---|---|
| 业务规则与 ADR | [作息、规则与复习 Q19](../../issues/06-schedule-rules-review.md)规定原任务、祖先、序列与完整归属路径的准入。按 [ADR 0012](../../../../docs/adr/0012-result-wrapper-and-api-model-naming.md) 返回 `Result<DueReviewRoundListVO>` 及 `Problem`，按 [ADR 0014](../../../../docs/adr/0014-openapi-as-design-document.md) 手写接口。 |
| 数据设计 | [数据库设计](../../../../docs/design/database/schema.md)的 `review_sequence`、有效 `review_pass` 与任务继承归属。使用请求的业务日期计算逾期，整个读取使用同一快照。 |
| 页面要求与交互 | [S3 spec](../../../planloom-s3-review-stats/spec.md)和[票 02](../../../planloom-s3-review-stats/issues/02-due-review-rounds-and-schedulability.md)要求在草稿显示当日到期轮次及不可排程原因。 |
| 正式画板与 Components | 用 OpenPencil CLI 读取 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 中 `day-draft` 双视口 `0:4572`、`0:4811`、不可排程冲突 `0:7126`、未安排任务展开 `0:10034` 和 `Components`。草稿右栏的排程冲突和 AI 取舍理由提供卡片布局先例。画板中的「08:00 复习」是作息时段，尚无草稿到期轮次列表状态。 |
| HTTP | [OpenAPI](../../../../docs/contracts/openapi.yaml) 的 `GET /api/review-rounds/due?date=`、`DueReviewRoundListVO` 和 `SchedulabilityVO`。Web 与 `list_due_review_rounds` 共用读取。必填日期绑定失败返回 `400 VALIDATION_FAILED`，无效 Bearer 返回 `401 MCP_TOKEN_INVALID`。 |

草稿有待审核记录时在右栏显示非空到期列表。对于原任务未完成的异常关联，契约没有单列原因，使用 `REVIEW_NOT_SCHEDULABLE`。对祖先和路径阻断沿用已有具体原因。到期日相同的记录按序列 ID 保持稳定顺序。
