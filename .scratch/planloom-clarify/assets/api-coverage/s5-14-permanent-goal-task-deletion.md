# S5 工单 14 · 目标与任务永久删除

需求依据为 [S5 spec](../../../planloom-s5-local-release/spec.md)、[目标与任务模型 Q14、Q20](../../issues/05-goal-task-model.md#answer)、[目标与任务契约 Q3、Q23、Q24](../../issues/49-contract-goal-task.md#answer)、[永久删除矩阵 §4.8](../../../../docs/design/database/schema.md#48-永久删除)及 [ADR 0011](../../../../docs/adr/0011-operation-record-and-field-revision.md)。四个 Web 接口按 [冻结 OpenAPI](../../../../docs/contracts/openapi.yaml)实现。页面核对使用 [页面要求](../../issues/16-core-page-visuals.md)、[页面布局](../../../../docs/design/frontend/page-layout.md)和从 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 经 OpenPencil CLI 读取的实际图层。

| 画板与 Components 节点 | 对应入口 | 可观察结果 |
| --- | --- | --- |
| 目标删除阻断 `0:5625`（弹窗 `0:5760`）、空目标删除预览 `0:5801`（弹窗 `0:5842`） | `previewGoalDeletion`、`deleteGoal` | 显示阻断类型及可用的日期、时长，或将删除的结构及成果条件数量。区分转为独立的任务、仍保留其他归属的任务及自动停用的规则。 |
| 任务删除阻断 `0:74016`（弹窗 `0:74246`）、任务删除预览 `0:74247`（弹窗 `0:74328`） | `previewTaskDeletion`、`deleteTask` | 显示阻断类型及可用的任务、日期、时长，或待解除的目标归属。确认弹窗显示名称子串的有限匹配。 |
| 目标删除结果 `0:6961`、`0:8342`，任务删除结果 `0:74410`、`0:75508` | `getSnapshotStatus` | 删除成功后读取快照状态。残留或读取失败时保留弹窗，关闭后返回原对象列表。 |
| 规则历史「目标已永久删除」`0:109098` | `getEntityHistory` | 同一条 `DELETE_GOAL` 操作记录展示适用范围与停用状态，渠道为 `WEB`，`deletion` 为 null，`contentVersion` 为 `CURRENT`。 |
| `Dialog/Confirm` `0:1491`、`Dialog/Parts` `0:511`、`Alert` `0:477` | 两种预览与确认 | 取消为初始焦点，确认期间阻止重复提交，版本或依据变化须重新查看和确认，异常显示在弹窗内。 |

任务详情历史画板 `0:75883` 在删除事实之外还显示「新增子任务『已删除的任务』」。数据库矩阵 §4.8 与 51 Q16 要求删除子任务的所有 `parent` 修订，因此已删任务曾经的创建和移动条目消失，只有最后一位父任务显示匿名删除事实。已与工单 18 同步画板差异。本实现与 HTTP 基线遵循已定的历史清理规则。

应用删除在 SQLite 写事务内重新获取预览依据并核对矩阵。规则、任务、决策和终态提议通过所属 Service 清理，删除及其连带变化共用一次操作记录。清理前的历史名称只供预览匹配使用；只有不含内容的删除元数据留存。快照失效与业务删除同事务，刷新在提交后执行，重放返回原成功。

常规 Playwright 验收以 [语义及溢出快照](../../../../web/tests/expected/permanent-goal-task-browser.json)检查真实页面，并附上两种视口的浏览器截图。严格门禁使用经用户确认且与正式重建逐像素一致的归档导出。参考为空目标「测试」、独立任务「整理电脑文件」与快照状态未确认对话框为参考。弹窗的 OpenPencil 尺寸分别为 `520×235`、`520×284`、`520×232`。同名同状态的浏览器画面与导出按两个视口裁切，门槛保持 7,000 像素，见 [严格期望](../../../../web/tests/expected/permanent-goal-task-formal.json)。正式视觉结果由工单 18 记录。归档来源见 [正式定稿复验](../../../planloom-figma-ia/assets/acceptance.md#正式定稿与复验)。
