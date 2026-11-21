# S3 08 · 处置意愿

OpenPencil 核对 `day-plan` 同字段冲突（`0:23352`）、未关联计划外活动（`0:24915`）、`day-review` 同字段冲突（`0:54594`）及 Components 中的 `Status/Save`。执行侧只写处置意愿，业务归属依据 [04 Q3、Q8、Q18、Q24](../../issues/04-execution-and-review.md) 和 [48 Q4](../../issues/48-contract-dayplan-execution.md)。冲突裁决依据 [02 Q3](../../issues/02-confirmation-channels.md)。

| UI 与事实 | Operation | 模型与约束 |
| --- | --- | --- |
| 计划项处置意愿与延期日期 | `updatePlanItemExecution`（Web），`updatePlanItemDisposition`（MCP） | `UpdatePlanItemExecutionDTO` / `UpdateDispositionDTO`，同用执行层版本。正式计划当前项才可写，未来日期、生活计划项视图不可写 |
| 计划外活动处置意愿 | `updateUnplannedActivity`（Web），`updateUnplannedActivityDisposition`（MCP） | `UpdateUnplannedActivityDTO` / `UpdateDispositionDTO`，同用活动版本。活动须有效且已关联任务 |
| 读取当前处置意愿 | `getDayPlan`、`getDayReview` 与 `getTaskDetail` | 共用 `DispositionVO`。清除后当前值缺失，旧记录保留。关联任务生命周期独立于执行反馈 |
| 标记待解决与字段旁二选一 | 写入失败的 `VERSION_CONFLICT` | `FieldValue` 的 `DISPOSITION` 块、双方值、当前版本和 `lastChange`。选当前值不再提交，选拟修改值使用冲突响应中的最新版本再提交 |
| 未关联任务提示与权限 | 现有写入路径、`UnplannedActivityVO.allowedActions` | Web 活动 PATCH 按契约 409 `DISPOSITION_REQUIRES_TASK`。MCP 专属 PATCH 按契约 422 `NOT_LINKED_TO_TASK`。MCP 活动读回只开放有效且已关联任务的 `EDIT_DISPOSITION` |
| 有效处置意愿保护计划项 | `getDayPlan`、`deletePlanItem` | `DISPOSITION` 计入有效执行事实。清除后只依据其余有效事实阻断 |

事务沿用既有 SQLite 及审计入口。写入、清除和重建记录于承载对象 `field_revision(disposition)`，原有 `disposition` 行在清除后保留。处置意愿只经实际更新的字段写入，遇到同字段冲突整次请求回滚，提交其他独立字段的请求仍可按版本合并。日计划共用详情卡的处置意愿独立提交，画板上的「其他修改已保存」对应这些已完成的独立提交。设计与契约无修改。
