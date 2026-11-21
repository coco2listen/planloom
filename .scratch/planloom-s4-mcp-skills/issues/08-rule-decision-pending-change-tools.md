# 08: 规则、决策与待确认变更工具

Status: resolved
Blocked by: 03, 04

## What to build

Codex 可以通过 MCP 读取和维护规则与决策，并读取待确认变更的实际状态。新建长期规则只生成 `RULE_CREATE` 提议，确认前不出现在规划读取中。

工具：`list_rules`、`create_rule`、`update_rule_text`、`change_rule_scope`、`disable_rule`、`enable_rule`、`list_decisions`、`create_decision`、`update_decision`、`list_pending_changes`、`get_pending_change`。

## 验收条件

- [x] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据，写入区分 `APPLIED` 与 `PENDING_CHANGE`。
- [x] 不带日期区间的 `create_rule` 返回 202，确认前 `list_rules` 指定日期时不返回它。`get_pending_change` 读回 `PENDING`、`REJECTED`、`INVALIDATED`、`APPLIED` 的实际状态。
- [x] 提议类 schema 只暴露适用的 `aiNote`、`supersedesPendingChangeId`，不含 `previewBasis`。`tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 15、16。验收清单 A6、D9（真实 Codex 前置）、J24。
- [S4 spec](../spec.md) 测试表「工具发现与定向调用」。

## Comments

### 自主决定与验收

- 按 OpenAPI 1.2.0 手写严格输入与兼容新增字段的响应 schema，复用已有 `create_rule`、`RuleVO`、`PendingChangeVO` 和共用 HTTP 适配。从定稿契约读取写入语义，临时规则创建为 201 `APPLIED`，规则正文编辑和决策为即时 `APPLIED`，长期新规则、范围变更、停用和恢复为 202 `PENDING_CHANGE`。
- [定向 Expect Test](../../../local/evals/rules.ts)在完整世界的隔离副本中，通过真实 Codex CLI 0.169.0、stdio MCP 和 Java 25 运行的服务 JAR 完成 16 次调用，覆盖全部 11 个工具。[已审阅快照](../../../local/evals/expected/MCP-directed-rule-tools.snap)保留版本、目标、范围、决策依赖、最终决策内容和审核位置。旧 MCP 的对照运行可创建规则，轨迹缺少 `update_rule_text`。
- 长期新规则明确传两个 `null` 日期。202 的适配由 HTTP 状态和 `PENDING_CHANGE_CREATED` 共同校验，Codex 轨迹记录适配后的 `PENDING_CHANGE`。以 2026-03-19 查询适用规则时，长期规则在 Web 确认前无规则 ID 且未出现在结果中，确认后读回 `APPLIED` 并出现于同一查询。正向读回 `PENDING`、`REJECTED`、`APPLIED` 和 `INVALIDATED`。失效场景由评估器经独立 Web 渠道编辑规则正文，再确认原范围提议。Web 返回 200，状态为 `INVALIDATED`，读回保留原因。
- 对照实际 stdio `tools/list` 审阅 11 个工具的字段、必填项和边界。提议元数据仅含本渠道适用的 `aiNote` 与 `supersedesPendingChangeId`。`previewBasis` 只出现在 MCP 响应中，审核操作由 Web 渠道处理。全局快照由集成分支统一更新。在本票工作树生成并审阅快照后，`npm run test -w @planloom/local` 通过 10 项测试。
- 运行 `npm run build -w @planloom/local` 后，在 Java 25、服务 JAR 与可用 Codex 授权下执行 `node local/evals/rules.ts`。夹具使用 03 号票的 `copyWorld`，规则总数变化和提议增量以实际读回基线计算。
