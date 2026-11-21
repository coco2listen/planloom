# S3-03 草稿复习计划项的设计与契约覆盖

| 来源 | 对账 |
|---|---|
| 业务规则与 ADR | [作息、规则与复习 Q19、Q22、Q23](../../issues/06-schedule-rules-review.md)要求当前到期、同日可拆块、不拼接多日的部分内容。按 [ADR 0012](../../../../docs/adr/0012-result-wrapper-and-api-model-naming.md)、[ADR 0014](../../../../docs/adr/0014-openapi-as-design-document.md)维护返回类型、状态码与手写接口。 |
| 数据设计 | [数据库设计](../../../../docs/design/database/schema.md)中的草稿修订快照保存 `task_id`、`review_sequence_id` 和 `review_round`，复合外键保护归属。计划快照复制保留相同关联。 |
| 页面要求与交互 | [S3 spec](../../../planloom-s3-review-stats/spec.md)和[票 03](../../../planloom-s3-review-stats/issues/03-review-plan-items-in-drafts.md)要求 Web 选择到期轮次，新建多个同日时段，并把最新失效状态反馈到条目和冲突面板。 |
| 正式画板与 Components | OpenPencil CLI 实读 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 的 `day-draft` 默认双视口 `0:4572`、`0:4811`、不可排程变体 `0:7126` 与新增计划项表单 `0:7740`，以及 `Components`。计划项沿用时间轴、标题行、活动标签和轮次提示，失效用现有冲突卡。表单复用新增计划项样式提供到期轮次选择。 |
| HTTP | [OpenAPI](../../../../docs/contracts/openapi.yaml) 的 `replaceDraft`、`createDraftItem`、`updateDraftItem`、`getDraft` 与 `listDraftRevisions`。返回的 `ReviewRefVO` 关联轮次和到期日。非法关联返回 `422 REFERENCE_INVALID`。Web 可以保留有排程冲突的草稿。MCP 整份替换仍禁止带冲突。 |

`REVIEW` 的原任务取自序列。请求同时提交 `taskId` 时校验两者一致。每个复习时段须全部落在草稿的业务日内。其他业务日期的完整重试沿用业务规则。当前轮次的复习资格可随序列和归属变化，草稿读回后呈现相应阻断。
