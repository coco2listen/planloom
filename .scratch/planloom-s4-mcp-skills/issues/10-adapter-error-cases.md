# 10: 适配异常定向用例

Status: resolved
Blocked by: 05, 06

## What to build

调用失败时，用户和 Skill 都能从结果判断原因与处理方式。本票在真实 Codex 定向调用中覆盖各类错误，确认适配层保留 `Problem.code` 与细节，并能区分草稿整体变化与字段级版本冲突。

## 验收条件

- [x] `MCP-error-*` 各一例并保存快照：参数校验（含多余字段）、无效令牌（HTTP 401 `MCP_TOKEN_INVALID` → `isError`）、服务停止（`SERVICE_UNAVAILABLE`）、业务规则拒绝、草稿 `DRAFT_CHANGED`、字段级 `VERSION_CONFLICT`（含现值、拟写值与来源）。
- [x] 每例读回服务端状态，确认失败的写入没有留下业务结果。
- [x] 若 04 的响应丢失场景依赖特定工具，在这里补齐，否则引用 04 的证据。

## 验收追踪

- 用户故事 17、30。验收清单 A1、J23（401 映射）、J24（错误类别）。
- [S4 spec](../spec.md) 测试表「适配异常与写入结果待核实」。

## Comments

### 自主决定与验收

- 将错误类型与多余字段分开。多余字段用例的其他参数均合法，能检出静默丢弃多余字段后仍执行写入的回归。两例从 Codex `item.completed` 保留 MCP SDK 的原始校验文本。Codex 把这类纯文本响应的 `structured_content` 记为 `null`，评估驱动现回退到文本，仍能把 JSON `null` 解析为 `null`。[类型错误快照](../../../local/evals/expected/MCP-error-invalid-argument.snap) · [多余字段快照](../../../local/evals/expected/MCP-error-extra-field.snap)
- 01 已验证真实 HTTP 401 到 MCP `isError`。本票使用令牌无效的实际 `update_goal` 补齐 Web 读回，目标描述、版本、待确认变更和可读历史与基线一致。[写入认证失败快照](../../../local/evals/expected/MCP-error-invalid-token.snap) · [01 健康检查快照](../assets/01-health-codex.snap)
- 使用定稿完整世界中的活动草稿，通过过期版本调用 `replace_draft`。409 `DRAFT_CHANGED` 保留请求及当前草稿身份、当前版本、最新变更与 AI 修订时间；草稿及修订的正式读回一致。字段冲突用例先从 Web 修改目标描述，再推进时钟到评估锚点，用旧版本调用 `update_goal`。409 `VERSION_CONFLICT` 保留 `description` 的当前值、拟写值和来源，来源时间与实际 Web 历史一致，读回仍为 Web 编辑后的值。[草稿冲突快照](../../../local/evals/expected/MCP-error-draft-changed.snap) · [字段冲突快照](../../../local/evals/expected/MCP-error-version-conflict.snap)
- 停服和 422 业务规则拒绝复用 04 的真实写入快照，分别验证重启后没有滞留写入，以及没有生成规则或待确认变更。响应丢失复用同一快照的 `applied` 与 `unverified` 投影，重放路径由各写入工具共用，同键同请求只重试一次。两次响应丢失时仍观察到一次业务结果与 `RESULT_UNVERIFIED`。[04 写入快照](../assets/04-write-codex.snap)
- 执行 `npm run build -w @planloom/local`，使用 Node 24、Java 25 和 Codex CLI 0.169.0 运行 `node local/evals/adapter-errors.ts`。默认执行五例，也可用 `node local/evals/adapter-errors.ts version-conflict` 等命令选择单例。`PLANLOOM_TEST_JAR` 和 `PLANLOOM_EVAL_AUTH_FILE` 可指定服务 JAR 和授权文件。每例从一致的完整世界模板克隆，使用独立 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME`、端口和工作目录。服务日志、原始 Codex JSONL 与投影保存在私有 `local/evals/.runs/MCP-error-*/`。读回覆盖相应目标、业务历史、待确认变更与草稿修订等正式 API 可见状态。
- 五个定向场景与审阅快照一致。`npm run test -w @planloom/local` 的 10 项测试和评估脚本 TypeScript 类型检查通过。
