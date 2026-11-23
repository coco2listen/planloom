# 02: 彻底删除作息时段的「名称」

**What to build:** 作息时段只保存活动标签。作息页编辑弹层和日计划的「调整当日作息」里都不再有名称输入框；日计划时间轴、冲突列表和「调整当日作息」弹窗中，生活类时段显示活动标签名；接口、契约和数据库里都不再有这个字段。见 [spec](../spec.md)「删除「名称」（契约变更）」。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 新增 Flyway 迁移，删除作息模板时段和作息例外时段两张表的 `activity_name` 列（用户已授权丢弃现有数据，写法参照 V3 迁移）
- [x] 后端作息模板和作息例外时段的 DTO、VO、实体去掉 `activityName`；日计划中生活类时段的标题只用活动标签名
- [x] 请求里带 `activityName` 时返回 400 `Problem`，不做兼容处理
- [x] `docs/contracts/openapi.yaml` 删除相关字段，版本号升为 1.4.0；在 `.scratch/planloom-clarify/assets/api-coverage/` 下记录覆盖情况
- [x] 前端删除作息和日计划中的类型字段、zod 字段、两处名称输入框，以及所有 `activityName ?? 标签名` 的回退写法
- [x] 计划项和计划外活动的「活动名称」保持不变
- [x] `ScheduleContractTest` 的快照覆盖：读写响应没有 `activityName`，带这个字段的请求返回 400；`DayPlanContractTest` 的快照覆盖：生活类时段标题是活动标签名
- [x] 更新 Playwright 快照，去掉作息相关的 `activityName` 测试数据（包括 `schedule-template-save-moment.json`）；日计划快照覆盖「调整当日作息」没有「具体名称」
- [x] 通过 FigCraft MCP 删除 `schedule.figcraft` 和日计划设计文件中的名称输入框，并更新 `docs/design/frontend/README.md` 中受影响的条目

## Comments

由 [PR #13](https://github.com/coco2listen/planloom/pull/13) 闭合。Flyway V6、OpenAPI 1.4.0、DDL 草案及本地 MCP 响应解码已同步。HTTP 快照覆盖模板和例外读写、旧字段返回 400 及新建生活计划项固化标签名。Chromium 验证日计划时间轴、冲突提示和例外弹窗。已核对作息与日计划 FigCraft 画板。
