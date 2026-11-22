# S5 11 快照备注与反馈设置

依据 [Web 设置定稿](../../issues/39-settings-design.md)、[离线快照定稿](../../issues/41-snapshot-design.md)、[快照规则 Q11.9](../../issues/07-snapshot-and-service.md)、[快照契约 Q7](../../issues/52-contract-setup-settings.md)、[数据库状态与触发清单](../../../../docs/design/database/schema.md#snapshot_state)及 [OpenAPI](../../../../docs/contracts/openapi.yaml)。以 OpenPencil 0.16.0 在正式 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 中读取实际画板与组件实例。

| 画板或组件 | 行为 | 契约与验收 |
| --- | --- | --- |
| `settings / 数据与快照`，Components `Switch`（0:1520，32×18 轨道） | 显示已保存的开关值，键盘可切换。写入结果待核实时暂停写入，读回后恢复。 | `getSnapshotStatus` 提供 `includeNotes`、`version`，`updateSnapshotSettings` 带 `baseVersion` 和幂等键，写入后回读。见[丢响应回读](../../../../web/tests/expected/snapshot-notes-readback.json)。 |
| `settings / 变体 / 备注关闭 已更新`（0:124153），`snapshot / 变体 / 不包含备注与反馈`（0:134933） | 文件更新，原有备注及反馈消失，保留任务、目标及离线隐私提示。 | `SnapshotStatusVO.fileState=CURRENT`。见[实际文件与 HTTP](../../../../web/tests/expected/snapshot-notes-setting.json)及[并发发布](../../../../web/tests/expected/snapshot-notes-publication.json)。 |
| `settings / 变体 / 备注关闭 旧文件已移除`（0:124255）、`文件状态待核实`（0:124373）、`备注关闭与永久删除 旧文件残留`（0:124489） | 根据文件状态显示移除结果、待核实或残留。残留可复制文件路径、重试清理。 | `SnapshotStatusVO.fileState`、`staleCauses`、`lastFailure`、`residue`。`generateSnapshot` 用于重试。见[实际文件失败结果](../../../../web/tests/expected/snapshot-notes-failed.json)和[暂未替换时的 STALE](../../../../web/tests/expected/snapshot-notes-publication.json)。 |

关闭备注已更新的独立参考图对应正式 Figma 节点 `0:124153`（1440×900）和 `0:124204`（1366×768）。采用 [1440×900 导出](../../../planloom-figma-ia/assets/review/candidate/settings_变体_备注关闭_已更新.png)与 [1366×768 导出](../../../planloom-figma-ia/assets/review/candidate/settings_变体_备注关闭_已更新_1366×768.png)。`candidate/` 保留用户已确认版本的 PNG。正式重建与该版本的 420 张画板逐像素一致，见 [正式定稿复验](../../../planloom-figma-ia/assets/acceptance.md#正式定稿与复验)。

Playwright 使用同视口的快照卡区域（y=330–666）及 [视觉期望](../../../../web/tests/expected/snapshot-notes-off-board.json)。实际文件内容、HTTP 及横向溢出仍使用 [行为期望](../../../../web/tests/expected/snapshot-notes-setting.json)独立核对。正式图与浏览器的视觉差异及校准数据见 [工单 11](../../../planloom-s5-local-release/issues/11-snapshot-notes-setting.md#comments)。
