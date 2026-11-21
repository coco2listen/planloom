# S3 19：达标、归属更正、作息例外与永久删除历史

| 业务与画板 | API 对账 | 验证 |
| --- | --- | --- |
| `task-detail` 侧栏的 `Change history`（0:10324）及画板 `变更历史 子任务已永久删除`（0:10102） | `getTaskDetail.recentHistory` 取 `listEntityHistory(TASK)` 前两条。复习达标的主体是发生时的复习序列。Web 与 MCP 共用读取，写入渠道取真实操作。根据票 51 Q16，子任务永久删除后只允许保留最后所属父任务的删除条目。实际子任务快照删除由 S5 交付。 | `history-business-sources.spec.ts` 从任务详情打开历史，读取确认和撤销。使用阶段永久删除验证任务历史的引用占位。正式画板基线取 1440×900 和 1366×768 版本。 |
| 复习达标与撤销 | `listEntityHistory(REVIEW_SEQUENCE)` 以 `review_pass.operation_id` 和 `revoked_operation_id` 关联 `operation_record`。`REVIEW_PASS` 在确认时置于 `newValue`，在撤销时置于 `oldValue`，包含轮次、业务日期和带类型承载引用。同一操作的合法状态修订与事实合并。 | 历史分页、总数、来源与任务近期记录对账。确认、撤销、再次确认各有唯一操作。 |
| [任务详情交互需求](../../issues/33-task-detail-design.md) 中的历史归属更正 | 以 `attribution_correction` 中确认时的原、新归属查任务和两个目标。`ATTRIBUTION_CORRECTION` 的 `newValue` 包含任务、日期区间、原归属和可空的新归属。经 MCP 提议、Web 确认时保留原提议来源与实际执行关联。 | 真实 HTTP 在任务和两个相关目标读取同一操作，未涉目标无条目。 |
| 作息例外删除并重建 | `deleteScheduleException` 普通删除有 `SLOTS` 消失修订且 `deletion` 为空。重建有新 ID，按旧 ID 与新 ID 各读独立历史。 | 对同一业务日期创建、删除、重建后分别读回两个 ID。 |
| `goal-detail` 历史浮层（0:5843、0:5978）的下级删除与历史引用 | `HistoryEntityType` 只允许从目标历史读取阶段、里程碑删除元数据。所属删除操作的主体返回 `deleted: true`、`name: null`，可保留 ID 和类型；删除条目不返回修订内容。业务对象端点返回 410 `RESOURCE_DELETED`。 | 经真实 HTTP 删除阶段与里程碑。目标操作元数据只出现一次。任务旧归属中的阶段引用变为占位，原名称和结构化内容均未返回。 |

契约依据为 [OpenAPI](../../../../docs/contracts/openapi.yaml) 的 `listEntityHistory`、`HistoryEntryVO`、`ReviewPassValue`、`AttributionCorrectionValue` 与 [票 51](../../issues/51-contract-stats-audit.md) Q15–Q21。
