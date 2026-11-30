# 本地 CLI、MCP、安装与指定测试工具的修复验收

本表覆盖 8 项 P2 和 13 项 P3。F-101 验收本轮开始前已有的业务与测试改动。各命令在对应模块完成后执行。

| 根因 | 结论 | 改动位置 | 验证证据 |
| --- | --- | --- | --- |
| F-008 | <a id="f-008"></a>已修复并通过 | `local/release/build.sh` | 隔离副本执行真实发行命令，注入的 `local/dist/removed-module.js` 在副本工作区依然存在，在发行包缺席。发行 `local/dist` 顶层实测为 `install-planloom.js`、`integration-release.js`、`integration-release.json`、`launchd.js`、`local-file-lock.js`、`mcp`、`planloom-integrations.js`、`planloom-mcp.js`、`planloom.js`，清单具备 `mcp` 与 `skills` 两项，安装器入口可执行。首次隔离副本使用 HEAD 后端完成编包。随后在 `/tmp/planloom-final-release-ecj.QpNj3YT2` 对照确认后端生产和测试源码与最终工作区一致，使用 Node 24.22.3、npm 11.19.1、JDK 25.0.4.1 和 Maven 3.10.0 复跑真实发行入口，`Planloom-0.0.1-quality.final` 构建成功，残留文件留在源码目录，发行包未收录，入口可执行，清单完整。 |
| F-013 | <a id="f-013"></a>已修复并通过 | `local/src/planloom-integrations.ts` 的 `#releaseManifest` | CLI 安装 Skill 快照验证标记路径是自引用符号链接时返回 `FAILED / VERIFICATION_FAILED`。无标记的旧布局仍通过同一套 CLI 安装测试。 |
| F-014 | <a id="f-014"></a>已修复并通过 | `local/src/planloom-integrations.ts` 的 `#installSkills` | CLI 夹具仅注入回执原子写入失败。快照观察两条 Skill 链接已创建，回执返回 `FAILED / EXECUTION_FAILED` 和回执诊断。 |
| F-015 | <a id="f-015"></a>已修复并通过 | `local/src/planloom-integrations.ts` 的 `#installMcp` 与 `#writeClaude` | CLI 快照中 Claude 暂存进程退出 0 却没有生成注册时，项目无配置文件，结果为 `FAILED / EXECUTION_FAILED`。真实安装器经打包 JAR 并发测试也返回该结果，第二个同时请求仍拒绝。 |
| F-016 | <a id="f-016"></a>已修复并通过 | `server/.mvn/ecj-report.py`、`server/.mvn/test-ecj-report.py` | 失败注入快照覆盖缺 XML、坏 XML、无法启动和合法 XML。预先放置旧 XML 后，缺或坏 XML 均返回 17，不产生统计并保留当前日志，无法启动返回 1。真实 VS Code ECJ 3.46.200 在隔离发行副本的 HEAD 后端退出 0，报告 83 条诊断和独立日志路径。随后在 `/tmp/planloom-final-release-ecj.QpNj3YT2` 对照确认后端生产和测试源码与最终工作区一致，使用 Red Hat Java 1.58.0 自带 ECJ 3.46.200、JDK 25.0.4.1 和 Maven Wrapper 3.10.0 复跑，退出 0，生成独立 XML，统计 22 条诊断，输出当前运行日志 `server/target/ecj/shared-qb3b3asa/shared.log`。 |
| F-017 | <a id="f-017"></a>已修复并通过 | `local/bin/check-node.cjs`、`scripts/toolchain.sh`、两个 `.command`、`local/src/install-planloom.ts` | 版本边界快照接受 v24.22.1、v24.23.0，拒绝 v24.22.0、v25.0.0，并报告 manifest 门槛。真实发行预检在 v24.22.3 通过。CLI 安装测试与 AI 集成快捷入口测试通过。 |
| F-023 | <a id="f-023"></a>已修复并通过 | `server/src/test/runtime/cleanup.py`、`setup_http.py`、`workspace_startup.py` | 注入清理异常后，后续关闭与移除动作均执行，原 `ValueError` 留下清理附注。无原异常时聚合两项失败。打包 JAR 时钟 HTTP 快照和真实 launchd 工作区启动与恢复快照均通过。 |
| F-059 | <a id="f-059"></a>已修复并通过 | `local/src/launchd.ts` 的 `inspectLaunchJob`、`local/src/install-planloom.ts`、`local/src/planloom.ts` | 正式安装器测试覆盖缺席作业和端口已占用，CLI 测试覆盖停止、启动与真实 launchd 作业。双方采用同一状态、PID 和受管路径解析。 |
| F-060 | <a id="f-060"></a>已修复并通过 | `local/src/mcp/pending-change-response.ts`、`rule-preview.ts`、`goal-status.ts` 及其消费者 | 规则、目标、任务、待确认查询与历史共用叶子契约。TypeScript 构建和 MCP 工具入口回归通过。 |
| F-061 | <a id="f-061"></a>已修复并通过 | `local/src/mcp/rule.ts`、`local/src/planloom-mcp.test.ts`、`local/src/tools-list.snap` | 真实 stdio MCP 快照拒绝缺日期的 `goalIds` 及带日期的 `includeDisabled: false`，只有两种合法请求到达后端，同时快照核对公布的条件约束。 |
| F-062 | <a id="f-062"></a>已修复并通过 | `local/src/mcp/write.ts`、`rule-create.ts`、`goal-tools.ts` | 写入结果快照验证规则保留 `rule` 并提供标准 `data`，待审核结果保留 `pendingChange.webPath` 并提供顶层 `webPath`。里程碑应用结果同样保留原有字段并提供 `data`。 |
| F-063 | <a id="f-063"></a>已修复并通过 | `local/src/mcp/schemas.ts`、`task.ts`、`goal-tools.ts` | 两组列表调用同一个非空、唯一、可选筛选助手，分别保留原错误文案。真实 stdio `tools/list` 的任务与目标筛选字段结构快照保持一致。 |
| F-064 | <a id="f-064"></a>已修复并通过 | `local/src/planloom-integrations.ts` 的 `#installSkills` | 首次安装和重复安装的 CLI 快照检查 `INSTALLED` 与 `ALREADY_INSTALLED`。安装后读回的旧不可达分支已删除。 |
| F-065 | <a id="f-065"></a>已修复并通过 | `local/src/launchd.ts` 的 `readOwnedLaunchConfiguration`、`local/src/install-planloom.ts`、`local/src/planloom.ts` | 复用 plist 的工作目录、标签、启动模式和 JAR 路径校验，CLI 单独要求 Java 绝对路径。隔离 CLI 快照拒绝工作目录不符的 plist，安装快照验证已有自动启动配置的升级。 |
| F-066 | <a id="f-066"></a>已修复并通过 | `local/src/install-planloom.ts` 的直接入口 | 只传发行路径时，CLI 快照为退出 1 和 `INSTALL_ARGUMENTS_INVALID`，包含参数用法。正常安装快照通过。 |
| F-067 | <a id="f-067"></a>已修复并通过 | `local/src/install-planloom.ts` 的 `ensureLink` 与安装后快捷入口处理 | 安装快照分别得到真实入口冲突与 `ENOTDIR` 创建错误诊断，两者都保持已完成的主安装并给出直接运行路径。 |
| F-068 | <a id="f-068"></a>已修复并通过 | `local/src/mcp/http.ts`、`local/src/mcp/write.test.ts` | 环回 HTTP 用例覆盖发送前、等响应头和读响应正文三个取消时点，收到同一调用方原因。写入响应丢失后以同键和同请求体重试的既有快照继续通过。 |
| F-069 | <a id="f-069"></a>已修复并通过 | `local/src/mcp/read-context.ts`、`local/src/planloom-mcp.test.ts`、`local/src/tools-list.snap` | 真实 stdio MCP 按 `entityId` 定位错误，拒绝普通实体的 `current` 与设置单例的数字 ID。合法普通实体与单例请求均到达后端。公布 schema 快照含相同约束。 |
| F-070 | <a id="f-070"></a>已修复并通过 | `local/src/planloom.ts` | 隔离 `planloom status` 读取损坏的 `config.json` 时退出 1，快照包含 `INVALID_CONFIG`、稳定的 JSON 诊断和文件路径。 |
| F-101 | <a id="f-101"></a>已有修复，验收通过 | `local/src/planloom-integrations.ts` 的 `#trust`、`local/test/planloom-integrations.test.mjs` | 复跑工作区中既有信任判断快照。普通子目录继承最近 Git 根，独立嵌套根等待单独信任，另覆盖显式信任覆盖、独立 Git 目录和 linked worktree。 |
| F-106 | <a id="f-106"></a>已补回归并通过 | `web/tests/integrations.spec.ts`、`web/tests/expected/integration-http-receipt.json` | 同一打包 JAR 中，损坏 stdout 令两客户端状态为 `UNKNOWN / UNPARSEABLE_OUTPUT`，POST 返回 500。改为混合回执后立即重试返回 200，只保留合法且已请求的 Codex MCP 项。整个 AI 集成 Playwright 文件 11 项通过。 |
