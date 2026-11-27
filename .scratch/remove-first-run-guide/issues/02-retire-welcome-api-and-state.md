# 02: 退役引导接口，保留旧库业务数据

Status: resolved
Blocked by: 01

## 当前结论

已在候选 `6f776f36` 通过五项验收。契约 `01cefc78` 在运行时实现前完成独立评审，实现 `abe94c2e` 由 `5b342ffc` 合入。两张工单使用同一 V10 候选。 [API 设计覆盖](../../planloom-clarify/assets/api-coverage/remove-first-run-guide.md)

## What to build

用户升级后继续使用原有规划空间，旧引导进度退出数据库结构。原 Web 调用得到 HTTP `404`。本地评估按场景准备业务数据或配置，经业务入口执行原有流程。 [规格](../spec.md) · [ADR 0018](../../../docs/adr/0018-remove-first-run-guide.md)

## Acceptance criteria

- [x] 按 ADR 0014 先评审 OpenAPI 变更并记录 API 设计覆盖。删除 `GET /api/welcome`、`POST /api/welcome/complete`、专用模型和错误码。用符合现有 Web 请求约定的 HTTP 请求记录两个接口均返回 `404`。
- [x] 通过新增 Flyway 迁移删除 `planning_space.welcome_ai_skipped` 和 `planning_space.welcome_completed_at`。保留历史迁移、`setup_completed_at` 和启动升级保护。数据库文档记录最新结构及恢复升级前备份的回退条件。
- [x] 全新建库、已完成引导的旧库和未完成引导的旧库均能启动。旧库升级后读回已有目标、任务、作息和业务日期配置。用隔离库验证升级中断与恢复。
- [x] 清理仍调用引导 API 或依赖旧字段的测试夹具和本地评估脚本。受影响场景继续覆盖其原有业务行为，并在无引导接口的候选版本运行。保留覆盖独立业务行为的回归，移除仅验证引导行为的用例及快照。
- [x] 在合入两个切片的候选上运行 `npm run verify`，检查快照差异并记录打包版 Chromium、HTTP、隔离 SQLite 启动升级和受影响本地评估的结果。

## 验收证据

| 验收项 | 结果 |
| --- | --- |
| 契约、运行时和 HTTP 退役 | 通过。移除两个 operation、三个专用 schema、服务端模型和错误码。Python 契约及反向检查通过，183 个 operation，51 个 MCP 工具与基点一致。打包 JAR 用同源 Web 请求携带正确 PID，GET 和带 Cookie、CSRF 请求头的 POST 均为 `404 application/problem+json NOT_FOUND`。缺 CSRF 的 POST 对照为 `403 REQUEST_REJECTED`。 [契约覆盖](../../planloom-clarify/assets/api-coverage/remove-first-run-guide.md) · [HTTP Expect Test](../../../server/src/test/java/com/planloom/setup/WelcomeContractTest.java) |
| V10 结构、升级保护和回退 | 通过。只追加 V10，V1–V9 无差异。V10 删除 `welcome_ai_skipped` 和 `welcome_completed_at`，保留 `setup_completed_at`。隔离实测 V9 程序打开 V10 库返回 `DEGRADED`，恢复单独保留的 V9 备份后回到 `UP` 并读回备份时的目标。 [迁移](../../../server/src/main/resources/db/migration/V10__remove_welcome_progress.sql) · [数据库文档](../../../docs/design/database/schema.md#planning_space) · [回退决定](../../../docs/adr/0018-remove-first-run-guide.md#回退) |
| 空库、两种 V9 旧库与中断恢复 | 通过。打包版通过隔离 launchd 从空库和两种 V9 库启动。已完成与未完成样本都读回原目标、任务、作息时段、专注和休息设置、`Asia/Shanghai` 和 `06:00` 日界，初始配置标记和写入次数保持。备份写到 `backup.partial` 时中断真实进程，首个监听尚未建立，源库仍为 V9。重启后迁移到 V10 并清理临时目录。另用原 V9 JAR 实测两组初始状态并核对候选升级前后的业务读回。 [隔离启动快照](../../../server/src/test/runtime/workspace-startup.expected.json) |
| 测试夹具和实际评估入口 | 通过。使用同一候选 JAR 运行四个受影响入口，`inspector-journey` 验证 MCP、草稿和 Web 发布，`installed-journey` 验证真实 Codex 安装后目标更新及草稿，`goal-planning-journey` 验证真实授权、写入和两页读回，`resume-web-confirmation` 验证同会话确认后续接。四项均取得退出码 0。 [Inspector 快照](../../../local/evals/expected/inspector-journey.snap) · [安装快照](../../../local/evals/expected/installed-journey.snap) · [目标规划快照](../../../local/evals/expected/goal-planning-journey.snap) · [Web 确认快照](../../../local/evals/expected/GP-workflow-resume-web-confirmation.snap) |
| 集成验证与快照差异 | 通过。候选 `6f776f36` 的 `npm run verify` 退出 0。Java 69 项、Web 单测 1 项、本地常规 32 项、隔离 launchd CLI 2 项、打包版 Chromium 320 项（冒烟 5、常规 314、严格视觉 1）、打包时钟及隔离启动恢复均通过。审阅渠道矩阵快照，覆盖的 157 项 operation 无偏差。 [渠道快照](../../../web/tests/expected/operation-channel-matrix.json) · [验证入口](../../../scripts/verify.sh) |

## Comments

- 首次全量 `5b342ffc` 的 Chromium 常规回归有 1 项渠道计数快照落后。审阅实际差异后更新了两个退役 operation 对应的计数；复验 2 项请求防护通过，最终全量也通过。
- 目标规划评估的旧等待条件在 V9 和 V10 都会错过已经 HTTP 200 的任务列表。现已按实际前置任务请求对账。中间一次真实 Codex 复跑使用同义授权措辞，原正则未命中。核对回复仍明确等待独立授权，保留原判定，最终由真实入口通过。
- 可选 Redocly 主契约 lint 的 20 条诊断与基点的规则、级别和位置逐条一致。Python 契约检查、反向检查及 Redocly 反向夹具通过。
- 代码规范审查发现 0 项硬性违规和 2 处可读性改进，规格审查发现 1 处旧评估运行说明。三处已在 `bf7077f1` 修正。复核当前 diff 并重跑受影响检查。验收均使用隔离实例，个人规划空间与部署属于范围之外。
