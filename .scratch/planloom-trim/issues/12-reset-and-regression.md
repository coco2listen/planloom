# 12: 本次升级清空规划空间与全量回归

**What to build:** 在用户对本机实际规划空间位置明确授权后，清空并重新建库，走一遍首次引导；完成全量回归与 spec 中 Unverified 项的实测。见 [spec](../spec.md) Further Notes、讨论记录 Q27。

**Blocked by:** 02, 03, 04, 05, 06, 07, 08, 09, 10, 11

**Status:** ready-for-human

- [ ] 用户对实际位置的删除授权记录在本票 Comments 后才执行清空
- [x] 全量后端、Vitest、Playwright、MCP 测试通过
- [x] 实测从 launchd 启动时的建库、升级与搬迁耗时，以及中途被杀后的恢复，结果记录为 Verified 或 Unverified

## Comments

- Verified · 打包 JAR 用 macOS `launchctl bootstrap` 和 `kickstart` 启动，只使用随机临时作业、`PLANLOOM_HOME` 和规划空间。一次完整快照回归中，从 kickstart 到首个 `UP` 响应的耗时为建库 9.767 秒、V1 自动升级 8.447 秒、普通搬迁 10.616 秒、升级恢复 7.207 秒、搬迁恢复 6.916 秒。另一次与构建并发时，升级样本 35 秒内未返回健康检查，最后的应用日志仍在 Spring 初始化阶段。这组实测不构成启动时限保证。
- Verified · 用 256 MiB 的临时 SQLite 负载，观察到备份或搬迁文件已开始写入且未写完后发送 `SIGSTOP`、再发送 `SIGKILL`。中断时健康端口未开放。升级时原库仍为 V1，重启后为 V4，旧目标保留，暂存备份清理。搬迁时旧目录仍在、目标未发布，重启后新库通过 `integrity_check`，快照已复制，旧测试目录及暂存目录按约定清理。临时 launchd 作业均已卸载。
- 复跑命令 `python3 server/src/test/runtime/workspace_startup.py "$JAVA_HOME/bin/java" server/target/planloom-0.0.1.jar`。保留的打包版业务时钟回归 `python3 server/src/test/runtime/setup_http.py "$JAVA_HOME/bin/java" server/target/planloom-0.0.1.jar --clock` 通过。
- 真实应用配置的 `workspace` 为 `/Users/silas/Planloom`。清空这一步等待用户针对该完整路径明确授权。届时删除该目录树，然后由服务自动重建并走首次引导。
- 额外运行了旧版可选严格门禁 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 的目标与任务删除弹窗用例。该用例在 `a140ab18` 基线与本轮都失败，两个视口的目标预览均预期 520×235，实测 520×268；6 条实际记录逐字节相同。保持原像素基线。
- 双轴代码审查。Standards 发现已废弃的浏览器夹具入口及引导写入缺少校验、读回，现已迁移夹具并覆盖丢失响应恢复。Spec 发现搬迁恢复可能误清理旧目录、延后模板未随新日界变动、跨日标注可能对应不到相邻时段，现均有修复和 HTTP 回归。
- 后端 JDK 25 `mvn -f server/pom.xml verify` 59 项通过；`npm run build -w web` 和 `npm test -w web` 通过。打包 JAR 的 Playwright 默认套件 160 项通过、1 项可选严格视觉用例跳过。契约 `npm run verify --prefix docs/contracts` 通过。
- `PLANLOOM_TEST_JAR=<打包 JAR> npm test -w local -- --maxWorkers=1` 串行通过 18 项，含 MCP 和真实临时 launchd 的 CLI 快照启停。与 Chromium 并发时曾在重启阶段超过 CLI 的 35 秒等待窗口，单独运行通过。
