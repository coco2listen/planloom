# 01: 建立 MCP 进程与 `get_health` 首条链路

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

Codex 用户注册 Planloom MCP 后，可以在对话中读取本机 Planloom 的健康与初始化状态。MCP 是 `local/` TypeScript 工程中的 stdio 进程，使用锁定的 `@modelcontextprotocol/server` v2 与 `serveStdio` 默认兼容模式，按 ADR 0014 对照契约 `1.2.0` 手写 fetch 客户端与按 HTTP 状态区分的 Zod 4 响应 schema（不启用严格校验）。每次请求重读本机令牌，服务重启轮换令牌后无需重新注册。读取返回业务 `data` 并保留 `null`。错误以 `isError: true` 保留 `Problem.code` 与细节，服务停止时返回 `SERVICE_UNAVAILABLE` 并提示 `planloom start`，不排队、不自行启动。本票建立后续工具批次复用的注册表、错误映射与 `tools/list` 快照机制。

## 验收条件

- [ ] 真实 Codex → stdio MCP → 运行中的隔离服务：`get_health` 在已初始化、未初始化两种状态下的实际工具结果以 Expect Test 快照保存，`null` 字段保留。
- [ ] 同一次调用中观察 HTTP 401 `MCP_TOKEN_INVALID` 映射为 MCP `isError: true`，保留问题码与细节。服务停止时返回 `SERVICE_UNAVAILABLE` 与 `planloom start` 提示。
- [ ] 服务重启轮换令牌后，不重新注册即可再次成功调用。
- [ ] `tools/list` 的工具名与输入 schema 存为快照，工具描述写明对象 ID 为十进制字符串。构建与测试不读取契约文件。
- [ ] 隔离环境：MCP 只使用测试 `PLANLOOM_HOME` 的配置与令牌，无效隔离目录明确失败且不回退真实目录。

## 验收追踪

- 用户故事 9。验收清单 A1（401 → `isError`）、J15（Problem → `isError`）、J21（MCP 环境）、J31（MCP 重读令牌）。
- [S4 spec](../spec.md) 实现决策「MCP 接入」「结果适配与重放」 · [ADR 0014](../../../docs/adr/0014-openapi-as-design-document.md) · [MCP 传输探针](../../planloom-clarify/issues/23-mcp-transport-probe.md)。
