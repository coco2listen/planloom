# API 设计约定

以 [OpenAPI 契约](openapi.yaml) 为评审入口。新增或修改 operation 时，先核对已确认的业务规则、数据库结构、页面交互及受影响的 Web 和 MCP 代码，记录覆盖和缺口。按 [ADR 0014](../adr/0014-openapi-as-design-document.md) 手写实现并保持构建、运行和测试独立于契约文件。影响已确认业务规则的变更须先取得确认。

## 请求与响应

- 资源路径使用 `/api/` 前缀和复数 kebab-case，不带版本段。契约版本通过 `info.version` 和对应 Git tag 记录。
- 成功用 [ADR 0012](../adr/0012-result-wrapper-and-api-model-naming.md) 的 `Result<T>`。无业务数据时为 `Result<Void>`，`data: null`。`200` 表示操作成功且写入已生效，`201` 表示创建，`202` 表示已生成待确认变更。Web 与 MCP 按 HTTP 状态码、结果码与类型化数据判断结果，`message` 仅用于展示。
- 错误用 `application/problem+json`，保留真实 HTTP 状态码、稳定的 `Problem.code` 和类型化细节。避免泄露堆栈、令牌和本机存储路径。
- JSON 字段为 camelCase，枚举为 UPPER_SNAKE_CASE。雪花 ID 用字符串。绝对时刻用 RFC 3339 UTC 字符串，业务日期用 `YYYY-MM-DD`，本地时刻用 `HH:mm`。实际耗时用整数秒，预计与配置时长用整数分钟。按原始精度计算并统一处理展示取整，统计总量对多目标共享投入去重。未记录耗时用 `null`。
- 按 ID 查不到资源返回 `404`。按业务日期读取尚未建立的正式计划返回 `200` 和空 `data`。业务列表的 `data` 为 `{items, total}`，空时为 `{items: [], total: 0}`。历史列表另有 `nextCursor`，游标按稳定顺序和唯一 ID 计算，对调用者保持不透明。页面聚合中的内部数组直接返回。
- 用类型化字段表达多形态数据。带 `kind` 的变体只承载当前类型对应的字段。可空引用使用 `anyOf: [{$ref}, {type: 'null'}]`，OpenAPI 子集约束见 [ADR 0006](../adr/0006-openapi-contract-and-toolchain.md) 和现行契约。

## 写入与业务状态

- `PATCH` 区分未提交、显式 `null` 和具体值。缺省保持原值，允许清除的字段用 `null` 清除。普通字段以最后一次成功写入为准。受保护操作按各自契约判断版本或字段冲突。规划与执行各有独立版本，见 [ADR 0011](../adr/0011-operation-record-and-field-revision.md)。
- 状态转换用明确的动作 operation，注明适用渠道、前置条件及是否需要 Web 确认。Service 在事务内处理状态转换、冲突和并发。遵守契约声明的基准版本、预览依据和本机设置状态条件。响应不明时先读取业务事实，用户明确授权后才按最新状态发送一笔独立的新操作。
- 页面聚合应一次返回首屏和当前任务所需信息，完整历史按需读取。由后端计算各对象的 `allowedActions`、冲突、影响预览与字段差异来源。危险变更的预览与执行用对应请求数据，执行或确认时重新校验。
- `202` 的业务数据提供类型化待确认变更及受控站内 `webPath`。待确认及最终状态可读。提议与处理操作 ID 用于关联业务历史，是否生效按提议状态和涉及对象的事实核实。
- 从同一规划空间读取当前对象、历史与版本。已提交操作的 ID 可关联计划版本、审批和字段历史。同值只证明当前目的已达成，缺少对象、历史或删除日期证据时保留待核实。按 [写入结果的业务读回](../engineering/write-recovery.md) 处理各业务操作。

## Web 与 MCP

- operation 通过 `x-mcp-tool` 声明 MCP 渠道，`security` 与实际权限一致。无效 MCP 令牌不能回退为 Web 渠道。Web 写请求遵守 CSRF、Host、Origin 和 `Sec-Fetch-Site` 防护；安全读取方法保持只读。
- MCP 工具名按 `operationId` 转为 snake_case，以动词开头。工具 descriptions 使用英文，面向人的 summary 使用中文。Web 与 MCP 可写字段实质不同时使用各自的 operation 与 DTO，由 Service 复用业务逻辑。
- MCP 对调用者呈现类型化业务数据。写入结果区分 `APPLIED` 与 `PENDING_CHANGE`，业务错误保留 `Problem.code` 与类型化详情。V29 写入使用业务结果与历史核实，旧请求键和专用回执已移除。写入传输失败、响应无法解析或服务返回缺少执行证据的错误时，客户端报告 `RESULT_UNVERIFIED`，停止自动重发并按操作读回。当前状态一致只表明目的已达成。读回无结果、无有效响应或单凭 SQLite 繁忙都无法确认原请求未执行。MCP 的明确未执行和业务拒绝分别用 `writeOutcome: NOT_EXECUTED` 与 `writeOutcome: REJECTED`，保留原错误码。未知写入在可读取业务事实时提供 `readBack`，包含实际字段、当前版本和目的是否已达成。浏览器和 MCP 实际协议行为都需要验证。

原决策及后续细化可追溯至 [API 草案与 MCP 工具映射](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/15-api-draft.md#answer)。

## 检查与已发布版本的兼容性

用 `npm --prefix docs/contracts run verify` 校验当前设计。安装 `oasdiff 1.38.0` 后，可用 `bash docs/contracts/check-breaking.sh v0.1.0` 比较工作树与该产品版本的契约。参数也接受其他标签或提交。比较前需要取得相应 Git 引用。省略参数时沿用历史冻结基线 `contract-v1.2.0`，该比较会报告此后已批准的接口退役等变化。发布说明应列出影响旧客户端的差异。
