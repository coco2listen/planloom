# 05: 日计划、草稿、执行与作息工具

Status: resolved
Blocked by: 03, 04

## What to build

Codex 可以通过 MCP 读取业务日设置、日计划、草稿及修订、有效作息与活动标签，整份替换草稿，并写入计划项和计划外活动的处置意愿。`get_effective_schedule` 按 1.2.0 返回 `focusMinutes`、`restMinutes`、`researchAdviceEnabled` 和按日期的 `days`。旧服务响应缺这些字段时，返回 Skill 可识别的校验错误，提示把服务与 MCP 更新到支持 `1.2.0` 的版本。

工具：`get_business_day_settings`、`get_day_plan`、`get_draft`、`list_draft_revisions`、`replace_draft`、`get_effective_schedule`、`list_activity_tags`、`update_plan_item_disposition`、`update_unplanned_activity_disposition`（`get_health` 已在 01）。

## 验收条件

- [x] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据，写入区分 `APPLIED` 与 `PENDING_CHANGE`。不绕过业务规则制造成功结果。
- [x] `MCP-directed-get_effective_schedule` 多组读取快照：空白世界的默认 50/10/关闭与未配置（`configured: false`、`source: NOT_CONFIGURED`、预算 `null`）。完整世界经 Web 设为 35/15 后，开关关闭与开启分别读取同一区间，覆盖 3/19 周模板、3/20 整日例外和零预算日的 `0`。
- [x] 模拟旧服务响应缺字段，得到可识别的校验错误与更新提示。
- [x] `replace_draft` 工具 schema 只含 MCP 合法字段，`tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 18、24。验收清单 J24（定向调用与 1.2.0 设置）。
- [S4 spec](../spec.md) 实现决策「作息设置契约」、测试表「工具发现与定向调用」「作息设置与版本兼容」 · [契约 1.2.0 修订](../../planloom-clarify/issues/56-contract-schedule-planning-settings.md)。

## Comments

### 自主决定与验收

- 对照契约 1.2.0 手写九个工具的输入与按 HTTP 状态的输出校验。草稿修订保留完整业务数据。严格工具输入排除了幂等键与 Web 专属字段。工具清单按名称排序，与契约逐项核对；变更只覆盖本切片新增定义。
- 实际 Codex 0.169.0 走 stdio 和打包 JAR。八个计划工具按指定次序全部成功，三次写入为 `APPLIED`，独立 Web API 读回同一草稿的新版本与两项处置意愿。原始轨迹 `local/evals/.runs/MCP-directed-plan-Pt1IVt/`，期望见 [计划工具快照](../../../local/evals/expected/MCP-directed-plan.snap)。
- 同一日期区间三组单独 Codex 实例均与 Web API 读回一致。50/10/关闭的空白世界预算为 `null`。35/15 的开关关、开两组均保留周模板与整日例外，预算分别为 1440 和 0 分钟。证据 `MCP-directed-schedule-default-DXPbeP`、`MCP-directed-schedule-off-vvMWi3`、`MCP-directed-schedule-on-i78FBR`，稳定快照位于 `local/evals/expected/`。
- 旧响应通过 stdio 对照试验返回 `isError: true`、`INVALID_SERVICE_RESPONSE`、缺少字段名及支持 1.2.0 的更新提示。见 [本地 Expect Test](../../../local/src/planloom-mcp.test.ts)。
