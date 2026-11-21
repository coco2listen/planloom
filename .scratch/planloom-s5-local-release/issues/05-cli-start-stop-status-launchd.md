# 05: `planloom start`/`stop`/`status` 与 launchd 管理

Status: resolved
Blocked by: 04

## What to build

用户从命令行启动和停止服务，并查询服务状态。launchd 用同一个 Label 管理手动启动和登录后自动启动，默认手动。三个命令结合 launchd 和健康检查中的服务标识与 PID 核实实例，管理动作只作用于可识别的受管实例。独立启动的 Java 进程显示为非受管进程。异常退出后保留真实状态和退出信息，不自动重启，由用户发起下一次启动。退出码规则：启停成功或已达到目标时返回 0，健康运行的状态查询返回 0，其他状态查询返回非 0，并用输出区分状态。

## 验收条件

- [x] 已运行时再启动、已停止时再停止的结果和退出码。
- [x] 端口冲突、非受管进程、PID 与健康检查不一致、启停超时导致状态未知，各有确定输出和退出码。
- [x] 异常退出后不自动重启，`status` 报告退出信息和日志位置。
- [x] 每种情况的命令输出和退出码存为 Expect Test 期望。真实 launchd 的证据记录观察环境。
- [x] 测试服务、规划空间、端口和日志都隔离，启动前核对配置路径和实例身份。

## 验收追踪

- 用户故事 4、7、8。
- [S5 spec](../spec.md)「正式安装与进程身份」 · [HTML 只读快照与本地服务规则 Q12](../../planloom-clarify/issues/07-snapshot-and-service.md) · [ADR 0008](../../../docs/adr/0008-local-service-launchd-and-request-protection.md)。

## Comments

- 2026-11-21 · 实现决定：正式作业统一用 `com.planloom.local`。`PLANLOOM_HOME` 明确隔离时按应用目录派生测试 Label，防止测试触及真实作业。CLI 只有三个子命令。启停与安装共用应用目录的 SQLite 锁，先核对 launchd 来源、标签和健康响应的 PID，再决定是否发送 SIGTERM。
- 2026-11-21 · 实现决定：真实 launchd 显示刚停止后的 `spawn scheduled`，默认启动节流为 10 秒。CLI 给 `kickstart` 留出有限等待并在超时时返回结果未确认；遇到无法确定运行态的作业也返回未知。临时作业用真实 launchd 模拟不报告健康和忽略 SIGTERM，在 [CLI 快照](../../../local/test/__snapshots__/planloom-cli-launchd.test.mjs.snap)保留观察结果。
- 2026-11-21 · 实现决定：发现真实用户的 `~/.local/bin/planloom` 已被现有程序占用，保留这一入口；新版本从默认应用目录的 `local/bin/planloom` 可用。全新安装会创建产品链接。
- Verified · macOS 27.2.1 arm64 的隔离发行物实测状态、启动、重复启动（PID 相同）、停止、重复停止、立即重启和 SIGKILL 后再次查询，确认不自动重启。`/tmp/planloom-s5/evidence/05/formal-cli.log`、`after-kill-launchctl.log` 和 `formal-user-install.log`。按 plist 路径确认后清理隔离作业。
- Verified · [CLI Expect Test](../../../local/test/planloom-cli.test.mjs)验证端口冲突和已停止时的退出值；真实 launchd Expect Test 区分非受管 PID 与两种超时。单次正式日志的快照状态由 10 号票联验。
- 2026-11-21 · 实现决定：并行回归负载下 JAR 实测直到进程运行第 23 秒才接收连接，启动等候调整为 35 秒，停止仍为 20 秒。启动节流、健康读回和超时仍分别核实。
