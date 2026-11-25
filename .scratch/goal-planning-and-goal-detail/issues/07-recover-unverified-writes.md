# 07: 写入结果待核实时自动恢复

**What to build:** 写入超时或响应异常时，Skill 尽可能自行确认并恢复，避免重复数据和错误的成功反馈。

**Blocked by:** 05 · 授权后整组创建并验证新目标

**Status:** resolved

- [x] 在隔离实例使用 MCP stdio 复现服务端已提交但响应丢失。核实同次调用中的有限重试沿用同请求及同幂等键，服务端保持一次业务写入。
- [x] 真实 Codex 遇到结果待核实或同一方案的重复写入请求时，主动读回对象及必要历史。原写入已生效且与方案一致时复用原结果，核实后回复。
- [x] 跨工具调用重试需要可靠证据证明原操作尚未生效，并且仍可按原授权安全执行。覆盖可安全恢复与现有证据不足两类场景。
- [x] 自动读回仍无法确定时，报告「结果待核实」和 `4/5`，列出已知结果、待核对的对象或入口、用户可协助核查的内容和恢复点。

原始需求 09–10。 [规格](../spec.md)

## Comments

### 验收（2026-11-25）

| 项目 | 结果与证据 |
| --- | --- |
| 提交后丢失响应 | 注入器收完真实 Java 服务的首个 HTTP 201 后关闭发往 MCP 的连接。一次 stdio `create_goal` 触发两次 HTTP 请求，使用相同字节的请求体和同一幂等键，返回并映射到服务端唯一的目标和任务。目标历史只有一次 `CREATE_GOAL`。 [断连快照](../../../local/evals/expected/MCP-response-write-disconnect.snap) |
| 找回并复用原结果 | 两次 HTTP 201 后均断连，真实 Codex 收到 `RESULT_UNVERIFIED`，主动查询并核对目标、任务、创建历史、授权字段和直属归属，核实后报告 `5/5`。收到同一版的重复保存要求，重新读回同一对象并复用，全程只有一次写工具调用和一次业务写入。 [复用快照](../../../local/evals/expected/GP-workflow-write-recovery-reuse.snap) |
| 跨工具调用的恢复边界 | 首次且唯一的写入在 Java 认证层被明确拒绝，返回 HTTP 401 和 `MCP_TOKEN_INVALID`，读回无目标或任务。凭据恢复后，Codex 重新检查服务和候选对象，沿用对原方案的授权，以新幂等键发起一次整组创建，再读回核实。另一场景的两次 HTTP 201 响应和目标读取均断连，Codex 在原授权轮及重复保存轮均未再次调用写工具。 [安全续写快照](../../../local/evals/expected/GP-workflow-write-recovery-retry-rejected.snap) · [证据不足快照](../../../local/evals/expected/GP-workflow-write-recovery-unverified.snap) |
| 无法完整核实时的反馈 | Codex 报「结果待核实」和 `4/5（80%）`，说明已尝试的提交、任务字段及归属等可核实事实、缺失的目标字段和结构，给出目标详情 Web 入口及可协助核查的内容。服务恢复后从核实原提交接续。初次运行缺少固定状态和 Web 入口，恢复流程补齐了状态、入口和接续检查。 [证据不足快照](../../../local/evals/expected/GP-workflow-write-recovery-unverified.snap) |

使用 Codex CLI 0.172.0、生产 MCP stdio 和隔离 Java 服务。生产 MCP 沿用已有的有限重试。注入器只拦截隔离实例的 MCP HTTP 流量，独立 HTTP 读回使用同一真实服务。

MCP 的本地套件 6 个文件共 18 项通过。对话轨迹、HTTP 读回投影和评分保存在私有目录 `/private/tmp/planloom-goal-planning-evidence.6KZ2oR/07/integration/`。

构建当前服务 JAR 和 MCP 后复验：

```bash
node local/evals/service-response.ts write-disconnect known-failures
node local/evals/goal-workflow.ts write-recovery-reuse write-recovery-retry-rejected write-recovery-unverified
```

### 评审复验（2026-11-25）

打包服务的 HTTP 回归通过原创建回执取得整组任务 ID，随后永久删除目标并用完全相同的创建请求和幂等键重放。重放返回 `410 RESOURCE_DELETED`，通过原任务 ID 仍能读到同一任务，目标归属已解除，同名搜索仅返回一项。Goal Planning 据此将该结果按原操作继续核实，并明确该错误、空目标读回和原保存授权不能作为重建或再提交的依据。

[HTTP 观察快照](../../../web/tests/expected/permanent-goal-task.json) · [整组创建与读回](../../../skills/goal-planning/references/planloom.md#整组创建与读回)
