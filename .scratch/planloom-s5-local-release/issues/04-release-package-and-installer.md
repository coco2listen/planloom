# 04: 正式发行目录与「安装 Planloom.command」

Status: claimed
Blocked by: None (can start immediately)

## What to build

首次安装的用户拿到一个版本发行目录，里面有产品安装和 AI 集成安装两个 `.command`，两者相互独立。按 ADR 0008、0009 打包。安装前核实实际可执行的 Java 25、Node 24 版本和稳定客户端入口，在 Finder 双击时的真实 `PATH` 下也能找到。安装路径可以含空格、中文或特殊字符。发现运行中的实例时阻止覆盖程序文件。正式服务用单端口同时托管 Web 和 API，只监听 `127.0.0.1`，端口冲突时明确报告。正式安装版发现测试业务时钟文件或相关变量时拒绝启用。

## 验收条件

- [ ] 发行物结构和两个 `.command` 的实测记录。Finder 双击时的实际 `PATH`、Java 和 Node 版本，以及路径失效提示，均有命令输出证据。
- [x] 含空格、中文和特殊字符的安装目录可以完成安装和启动。
- [x] 有运行中实例时安装被阻止，程序文件不变。
- [x] 绑定地址只有 `127.0.0.1`。端口冲突时明确报告，不静默换端口。
- [x] 正式安装版发现测试时钟文件或相关变量时拒绝启用，测试时钟和 `PLANLOOM_HOME` 不注入正式 LaunchAgent。
- [x] 证据来自真实安装，记录观察环境。

## 验收追踪

- 用户故事 1、2、3。
- [S5 spec](../spec.md)「正式安装与进程身份」 · [ADR 0008](../../../docs/adr/0008-local-service-launchd-and-request-protection.md) · [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md) · [ADR 0013](../../../docs/adr/0013-test-business-clock.md) · [技术选型与发布](../../planloom-clarify/issues/13-tech-selection.md)。

## Comments

- 2026-11-21 · 实现决定：按技术选型确认 Q19 打包 JAR、由锁文件安装的 Node 生产依赖和独立 `.command`。在应用目录分代暂存程序并原子切换稳定路径，保留已有 `config.json`。以 launchd PID 和环回端口共同保护运行中的程序，安装入口不调用 AI 注册。
- 2026-11-21 · 实现决定：按 Q22.10、Q22.13 记录命令运行时的 PATH。没有找到入口时，终端可输入绝对路径。Java 记录实际路径，Codex、Claude Code、Node 保留稳定入口。
- Verified · macOS 27.2.1（26B131，arm64）构建发行包并在默认应用目录安装。独立 HOME、CODEX_HOME、配置、端口的正式布局启动实测包含中文、空格与 `&`。Web 与 API 同端口，`lsof` 只显示 127.0.0.1。运行中拒绝安装，退出 1，JAR 摘要比对通过。`/tmp/planloom-s5/evidence/04/` 下有发行结构、安装输出、健康响应、运行中拒绝和安装制品摘要。隔离 Expect Test 另覆盖配置原字节、端口冲突和测试时钟文件／环境拒绝。
- Unverified · Finder 已观察到两个发行入口，Terminal 的计算机控制权限拒绝读取双击后的输出。系统 PATH 下主动传入实际 Java/Node/客户端入口的正式安装已验证，但该调用不等同于 Finder 实测。AI 集成脚本的项目级安装与双击证据继续在 15 号票核验。
- 2026-11-21 · 自主决定：先用 04 已验证的发行物推进 05 的 CLI 与 launchd 实测，保留 04 的 Finder 证据缺口与合并门禁。
- 2026-11-21 · 自主决定：按本票的运行中保护及 05 的进程身份规则，尚无 PID 的 launchd 过渡态同样阻止覆盖。隔离安装 Expect Test 通过。真实 launchd 测试作业运行时返回 `SERVICE_RUNNING`、退出 1，已安装 JAR 摘要一致；见 `/tmp/planloom-s5/evidence/04/guard-launchd.log`。
- 2026-11-21 · 评审修复决定：重装时复核当前自动启动配置的引用，保留登录启动模式并更新已失效的 Java 路径。用自己已停止的 plist 路径核对 launchd 作业所有权，卸载冻结的旧参数后由下一次 `planloom start` 或登录载入新参数。运行中仍拒绝。此决定依据 ADR 0008 与本票的运行路径核实要求。
- Verified · 再安装正式包实测：正常停止后重新安装，旧 launchd 作业已卸载，新一轮真实启动使用路径含空格的替代 Java 入口。保留自动启动的旧 plist 另由隔离 Expect Test 核对，更新了 Java、保留 `RunAtLoad`。见 `/tmp/planloom-s5/evidence/lifecycle-final/`。
- Verified · 在独立 HOME 用系统 PATH 执行正式发行入口，失效 Node 绝对路径得到 `RUNTIME_PATH_INVALID` 和退出 1。见 `/tmp/planloom-s5/evidence/18/bad-node-path.log`。Finder Terminal 的实际输出仍待核实。
