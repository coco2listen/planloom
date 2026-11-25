# Goals 复审 09 永久删除覆盖

依据为 [复审规格](../../../goal-redesign/spec.md)、[工单 09](../../../goal-redesign/issues/09-permanent-deletion.md)、[Goals 画板索引](../../../../docs/design/frontend/README.md#goals)、[目标与任务模型 Q14、Q20](../../issues/05-goal-task-model.md#answer)、[数据库设计 §4.8](../../../../docs/design/database/schema.md#48-永久删除)、[最终交互 G10、G21](../../issues/54-design-gap-fill.md#answer)、[API 草案 Q27](../../issues/15-api-draft.md#answer)和[目标与任务契约](../../issues/49-contract-goal-task.md#answer)。

| 画板与行为 | 契约覆盖 |
| --- | --- |
| X1、X4、X6 删除阻断，X2、X5、X8 可删除范围 | 沿用三个对象的现有预览接口、验证事务、阻断清单和关联结构。阶段和里程碑的预览、执行及响应保持原状。 |
| X7、X14 保留的共享任务及文字匹配 | `GoalDeletionPreviewVO` 新增可选的 `sharedTaskAttributions`，使用本次预览事务内已计算的任务及归属路径。每行返回任务引用及删除后仍归属的目标引用，按任务及目标标识排序。沿用 `tasksKeepingOtherGoals` 和 `tasksBecomingIndependent`。归属路径已参与 `previewBasis`，目标名称为展示标签，保持既有依据计算。 |
| X10、X11 预览过期与写入失败，X14、X15 文字展开 | 沿用 `baseVersion`、`previewBasis` 和 `Idempotency-Key`，过期后要求刷新并再次确认。结果待核实后读回对象状态，以原参数和原键重放，区分本次删除已成功和对象被其他请求删除。名称匹配沿用 `residue.matches` 及其有限匹配说明。 |
| X3、X13 详情原位反馈，X9、X12 返回目标列表 | 既有删除接口确认成功后重新读取。阶段和里程碑历史使用删除后的占位名称。成功提示仅报告结果。 |

三个预览及执行继续只允许 Web 访问。变更为目标预览响应的加法扩展，无需数据库迁移。

OpenAPI 差异于 2026-11-24 由主代理复审通过，先于各端实现。

## 验证

真实 SQLite HTTP 查看共享任务在删除目标后保留的两个目标名称。增加一项任务归属后，旧依据返回 `409 PREVIEW_OUTDATED`。重新预览并确认后，共享任务的剩余归属和独立任务按现有事务保留。渠道矩阵分别覆盖三个预览和执行接口的 Web、MCP 及来源防护。浏览器独立核对归属展示、成功回到原查询、下级对象删除后留在详情和结果待核实后的原请求重放。[HTTP 快照](../../../../web/tests/expected/permanent-goal-task.json) [浏览器快照](../../../../web/tests/expected/goal-deletion-recovery-browser.json)
