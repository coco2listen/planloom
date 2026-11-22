# 01: 建立 MCP 进程与 `get_health` 首条链路

Status: resolved
Blocked by: None (can start immediately)

## What to build

Codex 用户注册 Planloom MCP 后，可以在对话中读取本机 Planloom 的健康与初始化状态。MCP 是 `local/` TypeScript 工程中的 stdio 进程，使用锁定的 `@modelcontextprotocol/server` v2 与 `serveStdio` 默认兼容模式，按 ADR 0014 对照契约 `1.2.0` 手写 fetch 客户端与按 HTTP 状态区分的 Zod 4 响应 schema（不启用严格校验）。每次请求重读本机令牌，服务重启轮换令牌后无需重新注册。读取返回业务 `data` 并保留 `null`。错误以 `isError: true` 保留 `Problem.code` 与细节，服务停止时返回 `SERVICE_UNAVAILABLE` 并提示 `planloom start`，不排队、不自行启动。本票建立后续工具批次复用的注册表、错误映射与 `tools/list` 快照机制。

## 验收条件

- [x] 真实 Codex → stdio MCP → 运行中的隔离服务：`get_health` 在已初始化、未初始化两种状态下的实际工具结果以 Expect Test 快照保存，`null` 字段保留。
- [x] 同一次调用中观察 HTTP 401 `MCP_TOKEN_INVALID` 映射为 MCP `isError: true`，保留问题码与细节。服务停止时返回 `SERVICE_UNAVAILABLE` 与 `planloom start` 提示。
- [x] 服务重启轮换令牌后，不重新注册即可再次成功调用。
- [x] `tools/list` 的工具名与输入 schema 存为快照，工具描述写明对象 ID 为十进制字符串。构建与测试不读取契约文件。
- [x] 隔离环境：MCP 只使用测试 `PLANLOOM_HOME` 的配置与令牌，无效隔离目录明确失败且不回退真实目录。

## 验收追踪

- 用户故事 9。验收清单 A1（401 → `isError`）、J15（Problem → `isError`）、J21（MCP 环境）、J31（MCP 重读令牌）。
- [S4 spec](../spec.md) 实现决策「MCP 接入」「结果适配与重放」 · [ADR 0014](../../../docs/adr/0014-openapi-as-design-document.md) · [MCP 传输探针](../../planloom-clarify/issues/23-mcp-transport-probe.md)。


## Comments

### 自主决定与验收

- 在根 npm workspace 增加 `@planloom/local`，通过 Node 24 启动编译后的 `local/dist/planloom-mcp.js`。SDK 固定为探针实测的 v2.4.0，`serveStdio` 保持默认兼容模式。HTTP 客户端固定 IPv4 loopback 且不跟随重定向，每次读取本机端口和令牌。缺失的真实默认配置按服务约定使用端口 18080。显式隔离配置无效时立即返回 `INVALID_LOCAL_CONFIGURATION`。
- 用独立 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME`、规划空间和随机端口，复制已授权凭据到权限为 `0600` 的临时目录，运行 Codex CLI 0.169.0 与 Java 25 隔离服务。由实际 MCP 事件存档 [健康检查快照](../assets/01-health-codex.snap)，两个健康状态的 PID 均与隔离 JAR 一致。还观察到 HTTP 401 及原始错误细节、停服提示、同一注册在服务令牌轮换后成功、无效隔离路径明确失败。使用结束后仅清理本次临时实例。
- 契约 1.2.0 的 `HealthVO` 四个核心字段均不可空。使用独立 loopback HTTP 测试端点向同一持续运行的 stdio MCP 返回含新增 `null` 字段的响应，确认它保留该字段，也确认同一 MCP 进程能重新读取令牌，且 401 在原始 MCP 结果中标记 `isError: true`。
- `npm run test -w @planloom/local` 通过；从本工单 worktree 暂移契约文件后再次通过。使用 MCP Inspector 2.16.0 `--cli` 核对 `tools/list`、输入 schema 和对象 ID 描述。
