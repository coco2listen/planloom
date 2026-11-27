# 02: 退役引导接口，保留旧库业务数据

Status: ready-for-agent
Blocked by: 01

## 当前结论

待 [工单 01](01-remove-welcome-navigation.md) 完成并解除 Web 对引导接口的依赖。随后评审契约移除，验证 HTTP 退役和隔离旧库升级，再运行整体验证。两张工单在同一版本交付。

## What to build

用户升级后继续使用原有规划空间，旧引导进度退出数据库结构。原 Web 调用得到 HTTP `404`。本地评估按场景准备业务数据或配置，经业务入口执行原有流程。 [规格](../spec.md) · [ADR 0018](../../../docs/adr/0018-remove-first-run-guide.md)

## Acceptance criteria

- [ ] 按 ADR 0014 先评审 OpenAPI 变更并记录 API 设计覆盖。删除 `GET /api/welcome`、`POST /api/welcome/complete`、专用模型和错误码。用符合现有 Web 请求约定的 HTTP 请求记录两个接口均返回 `404`。
- [ ] 通过新增 Flyway 迁移删除 `planning_space.welcome_ai_skipped` 和 `planning_space.welcome_completed_at`。保留历史迁移、`setup_completed_at` 和启动升级保护。数据库文档记录最新结构及恢复升级前备份的回退条件。
- [ ] 全新建库、已完成引导的旧库和未完成引导的旧库均能启动。旧库升级后读回已有目标、任务、作息和业务日期配置。用隔离库验证升级中断与恢复。
- [ ] 清理仍调用引导 API 或依赖旧字段的测试夹具和本地评估脚本。受影响场景继续覆盖其原有业务行为，并在无引导接口的候选版本运行。保留覆盖独立业务行为的回归，移除仅验证引导行为的用例及快照。
- [ ] 在合入两个切片的候选上运行 `npm run verify`，检查快照差异并记录打包版 Chromium、HTTP、隔离 SQLite 启动升级和受影响本地评估的结果。
