# 04: 写入结果适配与结果待核实

Status: resolved
Blocked by: 01, 02

## What to build

AI 通过 MCP 写入时，用户能分辨规划已保存、生成了待确认变更，还是暂时无法核实。写入返回结构化 `APPLIED` 或 `PENDING_CHANGE`：已有 `WriteOutcomeVO` 原样传递，202 带上待确认变更与 Web 审核位置。MCP 为每次写入生成 `Idempotency-Key`，工具入参没有此字段。连接中断、超时等结果不明时只重试一次，使用相同键与请求内容，仍无法确认则返回 `RESULT_UNVERIFIED`。明确业务错误直接返回。本票用少量代表性写入工具建立机制，后续工具批次复用。

## 验收条件

- [x] 真实 Codex 定向调用：一个直接生效的写入返回 `APPLIED`，一个返回 202 `PENDING_CHANGE` 并带 `webPath`，读回服务端状态与结果一致。快照入库。
- [x] 工具输入 schema 不含 `Idempotency-Key`，HTTP 请求实际携带。
- [x] 用可控真实条件制造「请求已提交、响应丢失」：观察同键同请求重试一次，读回只有一次业务结果。持续无法确认时返回 `RESULT_UNVERIFIED`。
- [x] 明确业务错误不重试，保留问题码。服务停止时不排队、不重放写入。

## 验收追踪

- 用户故事 30。验收清单 J15（MCP 200/202 outcome）。
- [S4 spec](../spec.md) 实现决策「结果适配与重放」、测试表「适配异常与写入结果待核实」。


## Comments

### 自主决定与验收

- 选择 `create_rule` 验证写入，有日期范围时直接写入，无日期范围时生成待确认变更。已有 `RuleWriteOutcomeVO` 直接返回，保留 `pendingChange.webPath` 和 `null`。普通成功数据包装为 `APPLIED`，直接返回待确认变更的 HTTP 202 包装为 `PENDING_CHANGE` 并提供 Web 审核路径。
- 写入使用 MCP 生成的 UUID 作为 `Idempotency-Key`。第一次结果不明时，沿用该键和同一份序列化请求体，仅重试一次；仍无法确认时返回 `RESULT_UNVERIFIED`。第一次已明确被业务规则拒绝或连接被拒绝时直接返回。
- [真实 Codex 写入快照](../assets/04-write-codex.snap) 使用隔离 Codex CLI 0.169.0、Java 25 服务和仅监听 loopback 的测试转发器。转发器等待读取后端 201 后丢弃首次响应，或连续丢弃两次响应。快照记录 HTTP 201/202、实际携带同键且请求体相同、正式 API 读回只有一条业务结果、422 业务拒绝只发一次且没有结果，以及停服后返回 `SERVICE_UNAVAILABLE`、重启后无滞留写入。检查后只清理本次临时实例。
- `npm run test -w @planloom/local` 通过。Expect Test 核对调用方 schema 无幂等键，并在控制连接丢失时捕捉两次实际 HTTP 请求的键和请求体。
