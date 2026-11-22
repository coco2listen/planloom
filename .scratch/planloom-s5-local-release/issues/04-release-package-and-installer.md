# 04: 正式发行目录与「安装 Planloom.command」

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

首次安装的用户拿到一个版本发行目录，里面有产品安装和 AI 集成安装两个 `.command`，两者相互独立。按 ADR 0008、0009 打包。安装前核实实际可执行的 Java 25、Node 24 版本和稳定客户端入口，在 Finder 双击时的真实 `PATH` 下也能找到。安装路径可以含空格、中文或特殊字符。发现运行中的实例时阻止覆盖程序文件。正式服务用单端口同时托管 Web 和 API，只监听 `127.0.0.1`，端口冲突时明确报告。正式安装版发现测试业务时钟文件或相关变量时拒绝启用。

## 验收条件

- [ ] 发行物结构和两个 `.command` 的实测记录。Finder 双击时的实际 `PATH`、Java 和 Node 版本，以及路径失效提示，均有命令输出证据。
- [ ] 含空格、中文和特殊字符的安装目录可以完成安装和启动。
- [ ] 有运行中实例时安装被阻止，程序文件不变。
- [ ] 绑定地址只有 `127.0.0.1`。端口冲突时明确报告，不静默换端口。
- [ ] 正式安装版发现测试时钟文件或相关变量时拒绝启用，测试时钟和 `PLANLOOM_HOME` 不注入正式 LaunchAgent。
- [ ] 证据来自真实安装，记录观察环境。

## 验收追踪

- 用户故事 1、2、3。
- [S5 spec](../spec.md)「正式安装与进程身份」 · [ADR 0008](../../../docs/adr/0008-local-service-launchd-and-request-protection.md) · [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md) · [ADR 0013](../../../docs/adr/0013-test-business-clock.md) · [技术选型与发布](../../planloom-clarify/issues/13-tech-selection.md)。
