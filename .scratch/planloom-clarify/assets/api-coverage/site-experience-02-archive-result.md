# 02 目标归档结果核实

关联行 GO06、GO01、SH05。沿用归档与取消归档的现行条件、原请求基础版本和 Web 渠道。两个读取操作定义在 [OpenAPI](../../../../docs/contracts/openapi.yaml)，业务要求沿用[目标任务权限](../../issues/05-goal-task-model.md)和 [ADR 0011](../../../../docs/adr/0011-operation-record-and-field-revision.md)。

| Operation | 行为 | 实测 |
| --- | --- | --- |
| `getArchiveGoalResult` | 使用原目标、`Idempotency-Key` 和 `VersionedActionDTO` 核对已提交的归档 | 归档成功后丢回执，根据原操作收敛到当前目标和逆操作，不增加版本 |
| `getUnarchiveGoalResult` | 使用同样的原请求身份核对取消归档，适用于归档的逆操作 | 取消归档成功后丢回执，只读核实，不重做写入 |
| 两者共用 | `audit.replay` 匹配渠道、业务范围及原请求指纹。有记录返回当前版本的 `GoalHeaderVO`，无记录返回 `Result` 的空数据。只读 POST 使用原 JSON 请求体 | 真实 HTTP 覆盖有无回执、错目标及错版本返回 422、MCP 通道返回 403；较新等值状态不能让前端生成旧撤销 |

[打包 Chromium 与 HTTP 用例](../../../../web/tests/goal-archive-browser.spec.ts)同时覆盖缺失回执、首次读回失败后重新核实、必要时原键原体重试、另端更新导致旧撤销失效。通用保护和错误由既有渠道和请求保护测试覆盖，新端点未逐一复制各错误组合。
