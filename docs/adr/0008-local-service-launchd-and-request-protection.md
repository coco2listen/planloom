# 本地服务由 launchd 管理，只监听 127.0.0.1，快照原子替换

Planloom 是仅 macOS、单用户的本地服务。服务形态、启动方式与快照的业务规则已在 [HTML 快照与本地服务](../../.scratch/planloom-clarify/issues/07-snapshot-and-service.md) 确定，本文记录其技术落地，细节见 [技术选型确认](../../.scratch/planloom-clarify/issues/13-tech-selection.md) Q4、Q10–Q12、Q14 与 Q19。

- **进程管理**：服务一律作为 launchd 作业运行，不配置 `KeepAlive`（它隐含 `RunAtLoad`），只靠 `RunAtLoad` 区分「手动启动」与「登录后自动启动」，默认手动。手动模式的 plist 放应用目录（登录时不加载），`start` 执行 `bootstrap` + `kickstart`；自动模式用同一 Label 的 plist 写入 `~/Library/LaunchAgents`。进程身份依据 Label 与 `launchctl print` 的 pid，健康检查返回服务标识与自身 pid，对不上时显示「运行中（非受管进程）」；`stop` 发 `SIGTERM`，Spring 优雅停机并在停机前生成快照。
- **本机文件**：应用目录 `~/Library/Application Support/Planloom/` 放配置（端口、规划空间路径）、MCP 令牌（`0600`）、plist 与安装后的程序，日志在 `~/Library/Logs/Planloom/`；服务运行安装目录中的程序，不直接运行仓库构建产物。`PLANLOOM_HOME` 只用于测试隔离，设置后绝不回退到真实目录。
- **Java**：安装时用 `/usr/libexec/java_home -v 25` 定位 JDK，把解析后的真实 `java` 路径写入 plist；启动时检查，失效时明确提示，不静默切换到 21 或 27。JVM 参数含 `--enable-native-access=ALL-UNNAMED`（[ADR 0005](0005-backend-runtime-and-persistence.md)）。
- **请求防护**：用 Spring Security 实现 Host 校验、按请求类别区分的 Origin/`Sec-Fetch-Site`/CSRF 过滤、MCP Bearer Token 与最小化健康检查端点的分流，不手写 Filter 实现 CSRF；~~未初始化阶段的初始化接口同样受保护。~~（已被取代：初始化接口随 `/setup` 删除，见 [ADR 0015](0015-planning-space-auto-provisioning.md)。）MCP 令牌每次服务启动轮换、写入 `0600` 文件，MCP 进程每次请求重读，不经 Web、日志或安装配置泄露。服务只监听 `127.0.0.1`，端口被占用时报错。
- **快照写入**：同目录临时文件 + `Files.move(ATOMIC_MOVE, REPLACE_EXISTING)`，抛 `AtomicMoveNotSupportedException` 时报失败、不退化为直接覆写；单线程执行器生成，排队请求合并，并记录所依据的数据版本，旧版本结果不覆盖新版本。所依据的数据版本即 `snapshot_state.invalidation_seq`：发布在一个短的 SQLite 写事务中复核它并替换文件，永久删除与关闭备注会标记快照失效，生成失败时移除旧快照、移除也失败时记为快照残留（[契约草案：setup、settings、snapshot 与 integration](../../.scratch/planloom-clarify/issues/52-contract-setup-settings.md) 第一轮 Q5–Q7、第二轮 Q20；快照文件为 `snapshot/planloom-snapshot.html`）。

## Consequences

- 本机探针 **Verified**：`launchctl bootstrap gui/<uid>` 可加载非 `~/Library/LaunchAgents` 路径的 plist（`RunAtLoad=false`），`kickstart`、`kill SIGTERM`、`bootout` 正常，`launchctl print` 能给出 `last exit code` 与 `last terminating signal`；APFS 上同目录原子替换成功。
- launchd 作业的 `PATH` 只有系统目录，找不到 `claude`、`codex`、`node`；它们的路径由安装脚本探测并记录（[ADR 0009](0009-skill-and-mcp-distribution.md)），Spring Boot 不依赖默认 `PATH`。
- 安装包要求 Java 25 与 Node 24 由用户预先安装，不自动下载；安装前验证实际版本与路径，目标位置已有运行中的实例时不覆盖其程序文件。
- 不扩充 `planloom` 的三个子命令（`start`、`stop`、`status`）。
- **Unverified**：launchd 拉起的 JVM 访问 `~/Documents` 等隐私保护目录是否被拒绝（因此默认规划空间为 `~/Planloom`，见 [ADR 0015](0015-planning-space-auto-provisioning.md)，并提示云同步目录可能损坏数据库文件）。

## Considered Options

- 常驻守护 + `KeepAlive`：会让「手动启动」失去意义，且崩溃后自动重启与「不自动重启」的已定规则冲突。
- 菜单栏应用或服务状态页：页面清单阶段已决定不建。
- 手写 Servlet Filter 做 CSRF 与 Origin 校验：易错且难审计，用 Spring Security 的成熟实现。
