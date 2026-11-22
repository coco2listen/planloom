# 02: 启动时自动建库，删除 /setup

**What to build:** 服务启动后无需任何输入即有可用的规划空间：Spring Boot 接收请求前同步、幂等地确定位置（应用配置 `workspace`，为空时 `~/Planloom` 并写回；`PLANLOOM_HOME` 下落在隔离目录）、建目录、建库、Flyway、写入初始配置（本机时区、日界 00:00、十类标签、50/10、1/3/7/14/30，不写名称）。`/setup` 与「规划空间尚未初始化」页消失，`/setup` 重定向到 `/settings`，`/` 直接进入当天日计划（首次引导由 10 接管）。见 [spec](../spec.md)「规划空间与自动建库」、ADR 0015。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 新 Flyway 迁移删除 `planning_space.name`；`setup_completed_at` 保留为幂等标记
- [x] 删除 `/api/setup*` 五个 operation、`planloom-setup.json`、409 `NOT_INITIALIZED`、`HealthVO.initialized`；`RoutingDataSource` 只删初始化分支，读写分池保留且 `PersistenceRoutingTest` 通过
- [x] 启动前置状态测试（临时 `PLANLOOM_HOME`）快照：空目录自动建库、已有当前版本直接使用、中断后再次启动补齐；替代 `SetupContractTest`
- [x] Web 删除 `/setup` 页与未初始化整页、连接状态的「尚未初始化」分支，`/setup` 重定向 `/settings`；设置页不再显示名称
- [x] `plan-tomorrow`、`goal-planning` Skill 与本地 MCP 健康类型去掉 `initialized` / `/setup` 分支
- [x] `docs/contracts/openapi.yaml` 同步删改
- [x] 后端、Vitest、受影响的 Playwright 用例通过


## Comments

- 后端已通过临时规划空间的启动快照，覆盖空目录自动建库、应用配置写回、当前库重启复用及已完成 Flyway 但尚未写入初始配置的续建。健康响应字段为 `pid`、`service` 与 `status`。读写分池与写锁竞争恢复由 `PersistenceRoutingTest` 覆盖。
- 旧版中断时若只留下旧初始化文件且没有可识别的 SQLite 结构，按非空外部目录降级，原文件保留，可在设置另选新位置。
- Web 旧书签进入设置；健康检查的三字段快照与 MCP 适配器测试同步，两个 Skill 只在服务正常时进入业务操作。
