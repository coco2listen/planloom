# 20: 契约对账与冻结

Type: grilling
Status: open
Blocked by: 15, 19, 47, 48, 49, 50, 51, 52

## Question

逐页核对 API 是否覆盖页面所需的全部数据、状态与操作，解决前后端冲突，按 map Notes 中的冻结标准冻结 docs/contracts/openapi.yaml。

## Comments

- 来自 [task-list 设计](34-task-list-design.md)：任务列表的数据需求见其 Answer 第 11 条（筛选维度含派生的已开始与「不归属任何目标」、排序以任务 ID 稳定、`status` 缺省与 `all` 的区分、按当前业务日期的期限说明、每行的本身累计耗时与不可排程原因、去重总数、新建独立任务幂等）。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第三轮（2026-11-18 用户决定）：冻结前须通过完整前端设计覆盖验收——合并 [初步覆盖对照](../assets/api-coverage/initial-coverage.md) 与五个模块契约 ticket 的覆盖对照表，对 `planloom.fig` 全部已定稿页面与画板（含状态变体、弹窗、浮层与局部状态板）逐页确认字段、交互与状态都有对应 operation 与 DTO/VO，覆盖状态全部为「已覆盖」或「不需要接口」（附理由）；不存在重复接口或无需求的接口；设计与业务规则的冲突全部经用户确认。API 依据四类资料：定稿功能说明与业务规则、数据库设计与 ADR、定稿页面需求与交互规范、实际设计文件画板与 Components。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第四轮：完整覆盖验收包含权限覆盖——每个 operation 的渠道（`x-mcp-tool` 与 `security`）与已定稿权限一致，按渠道拆分的 operation 字段范围符合业务规则。
