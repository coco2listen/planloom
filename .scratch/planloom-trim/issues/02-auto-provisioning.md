# 02: 启动时自动建库，删除 /setup

**What to build:** 服务启动后无需任何输入即有可用的规划空间：Spring Boot 接收请求前同步、幂等地确定位置（应用配置 `workspace`，为空时 `~/Planloom` 并写回；`PLANLOOM_HOME` 下落在隔离目录）、建目录、建库、Flyway、写入初始配置（本机时区、日界 00:00、十类标签、50/10、1/3/7/14/30，不写名称）。`/setup` 与「规划空间尚未初始化」页消失，`/setup` 重定向到 `/settings`，`/` 直接进入当天日计划（首次引导由 10 接管）。见 [spec](../spec.md)「规划空间与自动建库」、ADR 0015。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 新 Flyway 迁移删除 `planning_space.name`；`setup_completed_at` 保留为幂等标记
- [ ] 删除 `/api/setup*` 五个 operation、`planloom-setup.json`、409 `NOT_INITIALIZED`、`HealthVO.initialized`；`RoutingDataSource` 只删初始化分支，读写分池保留且 `PersistenceRoutingTest` 通过
- [ ] 启动前置状态测试（临时 `PLANLOOM_HOME`）快照：空目录自动建库、已有当前版本直接使用、中断后再次启动补齐；替代 `SetupContractTest`
- [ ] Web 删除 `/setup` 页与未初始化整页、连接状态的「尚未初始化」分支，`/setup` 重定向 `/settings`；设置页不再显示名称
- [ ] `plan-tomorrow`、`goal-planning` Skill 与本地 MCP 健康类型去掉 `initialized` / `/setup` 分支
- [ ] `docs/contracts/openapi.yaml` 同步删改
- [ ] 后端、Vitest、受影响的 Playwright 用例通过
