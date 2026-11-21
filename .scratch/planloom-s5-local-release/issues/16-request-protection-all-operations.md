# 16: 请求防护扩到全部 operation 与正式安装边界

Status: claimed
Blocked by: 05, 06, 07, 11, 12, 13, 14, 15

## What to build

无论通过哪个接口发起请求，都受同一套渠道和版本保护，Web 专属操作仍然只能由用户在 Web 上确认。复用 S1 的请求防护验证入口，扩展到契约的所有 operation（包括 S5 新增的），并在正式安装版上核对令牌和绑定边界。

## 验收条件

- [ ] 在完整打包服务上逐个 operation 核对：401 `MCP_TOKEN_INVALID` 与 `WWW-Authenticate`、渠道拒绝、请求来源与 CSRF、健康检查及 `DEGRADED`，以及 Web 专属操作与合法共用 operation 的区分。
- [ ] 正式安装版：启动时轮换令牌，令牌文件权限正确，绑定地址只有 `127.0.0.1`。
- [ ] 新增的手写 API 遵循 ADR 0012 的统一成功和错误格式。
- [ ] 结果以真实 HTTP 响应为期望快照。

## 验收追踪

- 用户故事 26。
- [S5 spec](../spec.md)「测试决定 · 真实 HTTP」 · [ADR 0008](../../../docs/adr/0008-local-service-launchd-and-request-protection.md) · [ADR 0012](../../../docs/adr/0012-result-wrapper-and-api-model-naming.md) · [HTML 只读快照与本地服务规则 Q10、Q14](../../planloom-clarify/issues/07-snapshot-and-service.md)。

## Comments

- 2026-11-21 · 实现决定：沿用 S1 请求防护主入口，合并重复刊载的 operation，按定稿契约核对 167 个路径、方法和渠道。Playwright 执行期只使用受版本控制的静态测试清单，独立于 OpenAPI 文件。诊断请求在初始化的独立规划空间上执行，合法渠道到达业务校验和响应格式，不借适用数据或写入成功推断鉴权。
- Verified · 已在正式安装版比对启动前后令牌摘要（发生轮换）、POSIX 0600 权限与 lsof 仅 127.0.0.1:18080。证据复用 17 号票 /tmp/planloom-s5/evidence/17/runtime-boundary.log、token-mode.txt、address.log。
- 2026-11-21 · 并行基线：17 号票打包 JAR 上 167 次失效凭据与 Challenge、167 次 Host、166 次 Origin、166 次 Fetch Metadata、120 次 CSRF 检查均符合。不完整的 11–14 号票共有 11 个待接入路由，保留需要其合入后复验的 Expect Test。原始投影 /tmp/planloom-s5/evidence/16/second/。
