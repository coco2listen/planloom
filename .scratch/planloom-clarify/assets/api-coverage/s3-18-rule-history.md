# S3 18 规则内容版本与提议来源

- [业务规则与决定](../../issues/51-contract-stats-audit.md) Q11、Q12、Q18 和 Q20。只以已公开正文、适用范围的字段修订判断生效版本。排序使用操作发生时间与操作 ID。单纯启停、未执行提议不属于内容版本。恢复且重新选定目标时，范围修订成为当前版本。
- [OpenAPI](../../../../docs/contracts/openapi.yaml) 的 `HistoryContentVersion`、`HistoryProposalVO` 和 `HistoryViaPendingChangeVO` 继续沿用。原始提议和实际执行各按真实操作时间显示一次。实际执行条目把操作记录、相关字段修订和提议来源合并在一起。提议项没有可公开的字段变化，页面只显示提议名称、状态和处理时间。
- [数据库设计](../../../../docs/design/database/schema.md) 提供 `field_revision`、`operation_record` 和 `pending_change`。按索引读取当前内容操作，在同一只读事务内组装。恢复取 S2 已确认的清空目标范围状态，目标永久删除的真正写入在 S5 联验。
- [规则页交互](../../issues/37-rules-design.md) 与 [OpenPencil 正式画板](../../../../docs/design/frontend/planloom.fig)。CLI 核对 `rules` 历史变体 `0:8757` / 浮层 `0:9087`，以及删除引用变体 `0:10966` / 浮层 `0:11348`。保留「当前」标记、适用范围变化、提议状态和真实来源。规则恢复时，旧空范围显示「目标范围已清空」。第二个变体的永久删除引用联验由 19 和 S5 继续。
