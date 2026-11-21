# 05: 日计划、草稿、执行与作息工具

Status: ready-for-agent
Blocked by: 03, 04

## What to build

Codex 可以通过 MCP 读取业务日设置、日计划、草稿及修订、有效作息与活动标签，整份替换草稿，并写入计划项和计划外活动的处置意愿。`get_effective_schedule` 按 1.2.0 返回 `focusMinutes`、`restMinutes`、`researchAdviceEnabled` 和按日期的 `days`。旧服务响应缺这些字段时，返回 Skill 可识别的校验错误，提示把服务与 MCP 更新到支持 `1.2.0` 的版本。

工具：`get_business_day_settings`、`get_day_plan`、`get_draft`、`list_draft_revisions`、`replace_draft`、`get_effective_schedule`、`list_activity_tags`、`update_plan_item_disposition`、`update_unplanned_activity_disposition`（`get_health` 已在 01）。

## 验收条件

- [ ] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据，写入区分 `APPLIED` 与 `PENDING_CHANGE`。不绕过业务规则制造成功结果。
- [ ] `MCP-directed-get_effective_schedule` 多组读取快照：空白世界的默认 50/10/关闭与未配置（`configured: false`、`source: NOT_CONFIGURED`、预算 `null`）。完整世界经 Web 设为 35/15 后，开关关闭与开启分别读取同一区间，覆盖 3/19 周模板、3/20 整日例外和零预算日的 `0`。
- [ ] 模拟旧服务响应缺字段，得到可识别的校验错误与更新提示。
- [ ] `replace_draft` 工具 schema 只含 MCP 合法字段，`tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 18、24。验收清单 J24（定向调用与 1.2.0 设置）。
- [S4 spec](../spec.md) 实现决策「作息设置契约」、测试表「工具发现与定向调用」「作息设置与版本兼容」 · [契约 1.2.0 修订](../../planloom-clarify/issues/56-contract-schedule-planning-settings.md)。
