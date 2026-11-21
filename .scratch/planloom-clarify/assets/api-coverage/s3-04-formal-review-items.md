# S3-04 正式计划复习项的设计与契约覆盖

| 来源 | 对账 |
|---|---|
| 业务规则与 ADR | [作息、规则与复习 Q19、Q22、Q23](../../issues/06-schedule-rules-review.md)要求发布时以最新状态校验，同一业务日允许拆块，正式计划保持原计划项并显示警告。遵循 [ADR 0012](../../../../docs/adr/0012-result-wrapper-and-api-model-naming.md) 和 [ADR 0014](../../../../docs/adr/0014-openapi-as-design-document.md)。 |
| 数据设计 | [数据库设计](../../../../docs/design/database/schema.md)的 `plan_version_item` 引用任务、复习序列和轮次。增、移、删各生成一个新版本，计时和补录保存在独立的执行层。 |
| 页面要求与交互 | [S3 spec](../../../planloom-s3-review-stats/spec.md)、[票 04](../../../planloom-s3-review-stats/issues/04-publish-and-formal-review-plan-items.md)与[核心页面视觉约定](../../issues/16-core-page-visuals.md)。`REVIEW` 可查看锁定范围、执行及修改计划，只在有效正式计划中操作。 |
| 正式画板与 Components | OpenPencil CLI 实读 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 中 `day-plan` 的混合计划、复习范围与按轮确认 `0:10736`、本轮达标 `0:11069`、`day-draft` 双视口及 `Components`。计划条目标记复习轮次，共用详情折叠锁定范围和完成标准。达标动作由 09、10 实现。 |
| HTTP | [OpenAPI](../../../../docs/contracts/openapi.yaml) 中 `publishDraft`、`getDayPlan`、`createPlanItem`、`updatePlanItem`、`deletePlanItem`、`listPlanVersions`、执行计时与补录。正式计划投影用 `ReviewRoundVO`；版本快照用 `ReviewRefVO`。发布资格失效返回 `409 SCHEDULING_CONFLICTS_UNRESOLVED`。 |

完成达标及冻结后无需继续以排程资格提示干预同一业务日期已完成或历史的复习记录。空白锁定范围、完成标准在要求此字段为字符串的投影中用空字符串表示，页面显示「未填写」。
