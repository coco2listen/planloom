# 04: 写入结果适配与结果待核实

Status: ready-for-agent
Blocked by: 01, 02

## What to build

AI 通过 MCP 写入时，用户能分辨规划已保存、生成了待确认变更，还是暂时无法核实。写入返回结构化 `APPLIED` 或 `PENDING_CHANGE`：已有 `WriteOutcomeVO` 原样传递，202 带上待确认变更与 Web 审核位置。MCP 为每次写入生成 `Idempotency-Key`，工具入参没有此字段。连接中断、超时等结果不明时只重试一次，使用相同键与请求内容，仍无法确认则返回 `RESULT_UNVERIFIED`。明确业务错误直接返回。本票用少量代表性写入工具建立机制，后续工具批次复用。

## 验收条件

- [ ] 真实 Codex 定向调用：一个直接生效的写入返回 `APPLIED`，一个返回 202 `PENDING_CHANGE` 并带 `webPath`，读回服务端状态与结果一致。快照入库。
- [ ] 工具输入 schema 不含 `Idempotency-Key`，HTTP 请求实际携带。
- [ ] 用可控真实条件制造「请求已提交、响应丢失」：观察同键同请求重试一次，读回只有一次业务结果。持续无法确认时返回 `RESULT_UNVERIFIED`。
- [ ] 明确业务错误不重试，保留问题码。服务停止时不排队、不重放写入。

## 验收追踪

- 用户故事 30。验收清单 J15（MCP 200/202 outcome）。
- [S4 spec](../spec.md) 实现决策「结果适配与重放」、测试表「适配异常与写入结果待核实」。
