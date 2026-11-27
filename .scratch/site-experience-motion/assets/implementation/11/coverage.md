# 工单 11 本地启动、安装及 AI 到 Web 交接

实现 `7237ae76`，同步 09 集成 `6d7b58e9` 后工单分支为 `801b2386`。隔离候选 JAR SHA-256 `e846b3cc49af9f4436a2deb3d2e216e83b10e5d95b5131500ebfb48a6fc6e9ec`。环境为 JDK 25、Node `24.22.3`、仓库锁定的 Chromium、真实 MCP Inspector CLI `2.16.0`。浏览器与服务使用临时用户目录、已核实的本机端口与进程、独立 SQLite。Inspector 固定业务日期为 `2026-03-18`，时区为 `Asia/Shanghai`。

## 条件验收

| 条件和责任 | 结果与证据 | 环境及尚待验证 |
| --- | --- | --- |
| 启动与安装。LO01、LO02、SE05 | 通过。终端执行原 `安装 Planloom.command`，缺 Node 和端口占用退出 1，安装和重装退出 0，安装路径报告与实际一致，保留已支持的旧版 `name`、`port` 和 `workspace` 的原配置字节。装好的 `planloom` 经临时 label 启动同一个生产 profile 打包 JAR，关闭前 `status` 和 Web 同 PID，健康 `UP`、`MANAGED`、`MANUAL`，日志路径可定位。`start`、运行中 `status`、`stop` 均退出 0，停止前后的 `status` 均退出 1。程序路径验证以缺 Node 的实际受限 PATH 和返回 JDK 21 版本的临时入口测量，后者明确拒绝并说明需 Java 25。`local` 34/34 包含真实临时 launchd 作业的身份不符、启动及停止超时和日志定位。Web 包含启动配置损坏、权限或 launchctl 失败及超时读回。正式安装拒绝测试时钟，`setup_http.py --clock` 与 `workspace_startup.py` 都通过。 [真实安装与 CLI/Web 状态](installed-cli-chain.log) · [Java 前置条件](java-precondition.log) · [本地回归](local-final.log) · [Chromium](chromium.log) · [时钟验证](test-clock.log) · [launchd 迁移与启动](workspace-startup.log)。 | 受管运行的夹具使用正式安装产物，并将相同 plist 结构放进临时测试 label。安装脚本的首次额外探针故意加了未声明的 `retained`，JVM 正确以 `UnrecognizedPropertyException` 拒绝该配置。使用受支持的旧版 `name` 重跑主路径通过。系统 Finder 双击与实际客户端使用环境归 13。 [无效字段日志](installed-cli-invalid-fixture-field.log)。 |
| 项目安装与读回。LO03、WE01、SE03、SE04 | 通过。原 `安装 AI 集成.command` 将同项目、同 Codex 的 MCP 和两项 Skill 安装到实际目录。结果读回从 `WRITTEN_UNTRUSTED` 变 `INSTALLED`，用户级审批策略字节保持，项目配置 `create_goal.approval_mode=prompt`。实际 Inspector 使用安装结果中的命令和参数，列出 51 个工具，`get_health` 匹配打包 JVM。打包 Chromium 联验真实安装器、过期目录响应、待信任、Claude 项目配置、同名冲突、局部成功、未知状态核对和受管修复。 [完整观察](inspector-journey-9Vk3Ky/projection.json) · [打包联验](chromium.log)。 | 客户端发现及信任使用隔离项目配置和夹具。Inspector 执行真实 stdio 协议。实际 Codex/Claude 会话发现、人工审批及 Finder 另在 13 验证。 |
| Goal Planning 续接。LO04 | 通过。安装目录中的进度脚本分别渲染完整方案待确认与写入待授权的状态。从 MCP 重读原路线和阶段后，脚本驱动的明确选择只写说明，返回 `APPLIED`，Web 读回保留原阶段 ID；暂停建议为 `PENDING_CHANGE`，来源 MCP，目标仍为 `ACTIVE`，带真实 Web 查看入口。 [持续进度与目标回读](inspector-journey-9Vk3Ky/projection.json)。 | 本阶段工具调用由验收夹具选择，实际客户端对话及原生审批在 13。 |
| Plan Tomorrow 复习及 Web 交接。LO05 | 通过。Inspector 读当日、次日及原任务到期的复习轮次、锁定范围和完成标准。对同草稿及同计划项写新版，版本从 0 到 1，草稿读回为修订后的完整复习。MCP 调发布接口返回 `403 CHANNEL_FORBIDDEN`。390×844 Chromium 键盘确认，真实发布返回 201，跳到目标业务日期 `/day/2026-03-19`，根溢出 `0`，原轮次进入正式计划且尚未达标，活动草稿清空。 [复习与发布事实](inspector-journey-9Vk3Ky/projection.json)。 | 另有 39/39 打包回归覆盖 10 合入后的欢迎、设置、运行状态、安装器、渠道、核心链及发布回执。真实会话对话与设备输入在 13。 |
| MCP 授权及回执。LO06 | 通过。红灯在真实 Inspector 与两个独立 JAR 上复现。原 SQLite 写入 201 后截断回执并切换到另一份真实规划空间，旧版用同键同体误向新库再次写入并报告 `APPLIED`。修复后同一连接仍按原键原体有限重放，两次 HTTP 201 只得到原库一条记录。令牌或端口变动时，此次调用呈 `RESULT_UNVERIFIED`，Inspector 退出 5，新 SQLite 写入为 0。独立后续调用可读新 PID。工具列表没有发布、待确认确认或复习达标入口，服务端 Web 专属渠道依旧生效。 [改前观测](mcp-original-space-red.json) · [改后投影](inspector-journey-9Vk3Ky/projection.json) · [最终执行](inspector-final.log)。 | 实际回执切换由临时环回探针控制，两个服务和 SQLite 真实。相同项目的正常服务恢复后，由当前调用重读本机配置和令牌，并按原规划空间事实核实不确定写入。 |

## 复跑

在工单或集成 worktree 根目录，使用绝对路径指定 Inspector CLI 2.16.0 和隔离证据目录。

```sh
npm run build -w web
npm run build -w local
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
export PATH="$JAVA_HOME/bin:$PATH"
mvn -f server/pom.xml -DskipTests clean package
export PLANLOOM_TEST_JAR="$PWD/server/target/planloom-0.0.1.jar"
export PLANLOOM_TEST_INSPECTOR=/tmp/planloom-inspector-2.16.0/node_modules/.bin/mcp-inspector
export PLANLOOM_EVAL_OUTPUT=/tmp/planloom-11-evidence
node local/evals/inspector-journey.ts
npm test -w local
python3 server/src/test/runtime/setup_http.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR" --clock
python3 server/src/test/runtime/workspace_startup.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR"
```
