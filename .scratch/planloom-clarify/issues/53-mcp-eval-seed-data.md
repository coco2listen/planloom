# 53: MCP 与 Skill 评估种子数据

Type: grilling
Status: open
Blocked by: 20

## Question

为 `mcp-builder` Phase 4 的 MCP 评估与 Skill 评估用例（[Skill 草稿与评估用例](21-skill-drafts.md)）设计一份稳定、可重复加载的种子数据：覆盖哪些业务场景（目标与阶段、任务依赖与多目标归属、草稿与正式计划、执行事实与计划外活动、复习序列、规则与决策、待确认变更、作息与例外），以什么形式提供（经正式 API 写入的脚本、Flyway 测试迁移或 SQLite 文件快照），如何固定业务日期与当前时刻使评估结果可重复，以及如何与真实用户数据隔离（`PLANLOOM_HOME`、临时规划空间）。形状以冻结后的 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 与 [schema.md](../../../docs/design/database/schema.md) 为准；评估执行只用真实 Codex。

## Comments

- 由 map「Not yet specified」毕业（[契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 结案时，全部模块契约已写入）。初始化写入的默认数据（十类活动标签、作息与复习设置、首条日界配置）见该 ticket 第二轮 Q15，种子数据须在其之上叠加，不重复写入。
- 2026-11-19 用户确认（[契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第三轮）：本 ticket 阻塞 [自主实现规则与交付切片](22-afk-rules-and-slices.md)，阻塞的是评估方案设计完成，不要求业务代码实现前完成真实评估；不得反向依赖 ticket 22。须确定：种子数据结构与业务场景；MCP 工具覆盖范围；Skill 工作流评估场景；预期业务结果与数据库状态；异常场景、数据隔离与重置规则。实际评估与最终验收只用 Codex。
