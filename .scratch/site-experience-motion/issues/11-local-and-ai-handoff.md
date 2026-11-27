# 11 从本地启动与安装到 AI 写入和 Web 交接

Status: resolved
Blocked by: 01, 10

本地发行与 AI 旅程。[共用规格](../spec.md) · [依赖与覆盖](../delivery.md)

## 交付结果

从本地启动与项目级客户端集成开始，完成授权、结果读回和 Web 专属操作的交接。

覆盖责任为 LO01、LO02、LO03、LO04、LO05、LO06。关联验收覆盖 WE01、SE03、SE04、SE05。

## 验收条件

- [x] 端到端可从安装脚本、CLI 和 Web 三入口理解目标路径、健康、受管状态、缺 JDK/Node、冲突/权限、升级保留与超时待核实，命令退出码和真实状态一致。隔离运行的打包版本不允许测试时钟混入正式配置。
- [x] 同一项目、同一客户端安装 MCP 与 Skill，检查过期目录、信任、多客户端部分成功、配置损坏与只修受管条目；读回之后按真实结果给动作。使用真实 Inspector 冒烟并记录与客户端发现、授权不同的证据。
- [x] Goal Planning 续接、批准方案及独立写入授权；Plan Tomorrow 更新草稿、复习子流程和 Web 发布交接。MCP 允许的写入分别确认已生效、待确认或待核实，禁止 Web 专属写入。丢回执沿既有原身份及读回路径，数据库结果与提示一致。正式安装到真实客户端的同链验收见 13。

## 证据

[本地与 Chromium 既有验证](../assets/chromium/README.md)、[ADR 0008](../../../docs/adr/0008-local-service-launchd-and-request-protection.md)、[ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md)。

## Comments

工具准备阶段已固定 MCP Inspector CLI `2.16.0`。通过 stdio 连接隔离打包候选，真实 `tools/list` 返回 51 个工具且含 `get_health`，调用读到的 JVM PID 与隔离实例一致。11 仍需在 10 合入后以正式候选重跑安装生成的配置、写入和 Web 交接。[工具准备记录](../assets/implementation/11/planloom-inspector-preflight.log) · [官方 CLI 文档](https://github.com/modelcontextprotocol/inspector/blob/main/clients/cli/README.md)。

01 和 10 已验收，11 从集成 `35ec08fb` 分派独立 worktree。核对隔离安装器实际配置和 MCP 原请求结果，真实 Finder 与客户端安装留在主责 13。

原包的真实 Inspector 与两份隔离 SQLite 联验出现跨库重放。首个 POST 在原空间返回 201，隔离转接夹具截断回执并变更进程连接后，同键同体 POST 再次在新空间返回 201。两库各增加一项目标，MCP 错误报告 `APPLIED`。同一次工具调用应维持原连接身份，不确定时保留 `RESULT_UNVERIFIED`。[红灯快照](../assets/implementation/11/mcp-original-space-red.json)。

## Answer

`801b2386` 合入 `814dc748`。隔离安装脚本、安装后的 CLI、临时 launchd 和 Web 读回同一受管 PID。退出码、升级保留和正式 profile 测试时钟边界通过。Java 25 缺失使用临时 JDK 21 版本入口核对，返回 `RUNTIME_VERSION_INVALID`。真实 Inspector 2.16.0 从隔离项目登记的命令启动了 stdio，读到 51 个工具。Goal Planning 的确认与授权坐标、真实普通写入和待确认状态均按快照核对，Plan Tomorrow 的同复习草稿版本 0→1，经 Chromium 按键发布返回 201，390 px 根溢出 0。换连接时保留 `RESULT_UNVERIFIED`，新 SQLite 写入 0。同连接同键同体重放时两次 HTTP 201，对应原 SQLite 一条实际记录。

本地测试 34/34，欢迎、设置、安装器和发布联验 39/39。集成复测 Inspector 的确定性结果与工单完全相同。隔离项目的执行证据包含信任配置与工具读回，真实客户端发现、人工审批和 Finder 双击归 13。[逐项验收](../assets/implementation/11/coverage.md) · [集成 Inspector 投影](../assets/implementation/11/integrated-inspector-projection.json)。
