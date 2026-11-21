# S5-13 计划外活动永久删除的画板与契约覆盖

- 业务依据为 [执行记录 Q7](../../issues/04-execution-and-review.md)、[执行契约 Q18、Q28、Q31](../../issues/48-contract-dayplan-execution.md)、[快照契约 Q6](../../issues/52-contract-setup-settings.md)及[永久删除矩阵 §4.8](../../../../docs/design/database/schema.md#48-永久删除)。
- 通过 OpenPencil CLI 0.16.0 检查 `planloom.fig` 的 `day-review` 及 `Components`，用项目 OpenPencil 只读脚本展开实例并读取弹窗文案和尺寸。确认与阻断分别采用 520 px 与 440 px 宽的 Dialog/Confirm（`0:1493`），快照结果沿用既有 Alert/Inline（`0:1906`）与 Toast。画板文案与交互核对见[设计缺口 G5 和 G27](../../issues/54-design-gap-fill.md)。

| Operation | OpenPencil 画板 | 实现覆盖 |
|---|---|---|
| `previewUnplannedActivityDeletion` | 「永久删除计划外活动预览」弹窗 `0:58417` | 日计划和复盘共享执行详情。活动已作废后可预览，列出将删除的数据和其他记录中的匹配片段。用当前名与历史名匹配，匹配可能遗漏简称和间接引用。 |
| `previewUnplannedActivityDeletion`、`deleteUnplannedActivity` | 「永久删除计划外活动 被拒绝」弹窗 `0:58737` | 其他窗口恢复作废时，展示阻断原因和单个「知道了」按钮，关闭后刷新详情。预览过期在当前弹窗读取新影响，需再次确认。 |
| `deleteUnplannedActivity`、`getSnapshotStatus` | 「永久删除结果 快照残留」弹窗 `0:59972` | 提交后读回快照状态。留在日计划或复盘页，列表刷新移除已删除活动；快照有残留或读回失败时显示相应结果。 |

- 浏览器基线以隔离打包服务的数据生成，预览片段来自另一条计划外活动。画板样例使用计划项备注。HTML、预览内容和数据库事实的期望分别记录在测试中。
