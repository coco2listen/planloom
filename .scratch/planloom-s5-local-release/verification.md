# S5 验收与对账

集成分支为 `coco8talk/s5-local-release`，从 S4 的 `0ed9fbdf8dbcd6faf3461b94d15a8c3b1eb8b528` 分出。验收清单见[实现阶段验收清单](../planloom-clarify/assets/implementation-acceptance.md)。以下结果区分实际产品入口、隔离条件探针和既有切片证据，结果随集成验证更新。

## 合并门禁

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 18 张票闭环 | Unverified | [工单状态及各票验收清单](issues/) |
| Standards 与 Spec 评审及修复 | Unverified | 集成评审待完成。 |
| 集成 Java 25 `mvn verify` | Unverified | 见各工作树的定向和全量验证。 |
| 集成前端类型检查、Vitest、Playwright 与 `local/` build/test | Unverified | 集成最终全量待完成。 |
| 主题令牌 | Verified | OpenPencil 0.16.0 重新导出后执行 `cmp`，返回 0。路径 `/tmp/planloom-s5/evidence/s4-visual/theme.css`。 |
| 严格视觉门禁 | Failed | 基点 S4 在 macOS 27.2.1、JDK 25、Playwright 1.65.1 的 Chromium、DPR 1 复跑为 115 通过、21 失败。失败位置、原图及差异图见 `/tmp/planloom-s5/evidence/s4-visual/` 与 [S4 失败清单](../planloom-s4-mcp-skills/assets/strict-visual-gate.md)。最终集成待复跑。 |
| 移走 OpenAPI 后的全量验收 | Unverified | 集成代码与期望锁定后运行。 |
| [S4 PR #7](https://github.com/coco2listen/planloom/pull/7) | 保持 Draft | 执行前 GitHub 返回 `OPEN`、`isDraft:true`、`mergeStateStatus:CLEAN`。 |
| S5 PR | 待创建 | 按用户要求在门禁通过并同步最新 main 后创建。 |

## 跨片清单

下表按清单中的 S5 与跨片验收项列出当前集成结论。S1–S4 已测结果见其各自的验收记录。

| 项目 | 结果 | 主入口和证据 |
| --- | --- | --- |
| A1 | Verified | 16 在打包 JAR 逐一核实 167 个 operation 的 401、令牌错误码与挑战头。 |
| A2 | Verified | 16 对有效 MCP 令牌逐一验证 Web 专属 operation 被拒绝。 |
| A3 | Verified | 16 对 Web 请求逐一验证 MCP 专属 operation 被拒绝。 |
| A4 | Verified | 16 通过 167 个 Host、166 个 Origin、166 个站点来源、120 个 CSRF 探针及健康检查例外。 |
| A5 | Verified | 16 的 334 个合法渠道探针符合契约。实际业务写入另见各模块定向用例。 |
| B2 | Verified | 12–14 的打包服务回归验证七类删除重放、普通写入 410 及副作用不重复。 |
| D3 | Verified | 13、14 预览后改变影响，实际请求返回 409 并要求再次确认。 |
| D8 | Verified | 14 测试使用终态提议和相关目标状态，确认阻断规则和删除后的提议清理。 |
| E2 | Verified | 14 打包服务读回任务保留、范围为空的规则自动停用；MockMvc 注入异常验证 SQLite 回滚。 |
| E4 | Verified | Java 25 启动实际 Spring Bean 图。14 对目标与任务分别注入故障并核实回滚；沿用 S2 跨模块回归。 |
| G1 | Verified | 14 通过真实 DELETE_GOAL 清空规则范围并读回历史；统计的其它周期场景沿用 S3 回归。 |
| G2 | Verified | 12–14 核对删除前后历史隐私、归属事实和同 operation 去重；其它既有统计和历史由 S3 期望回归覆盖。 |
| G6 | Verified | 03 核对升级接续审计边界，11 经正式 HTTP 观察快照开关无历史条目；既有设置沿用 S1–S3。 |
| H1 | Verified | ③、⑮–⑲ 见 03；⑦–⑩、⑳、㉑、㉕ 见 08、11、12–14；⑪、㉓ 见 05、06；⑫、⑬ 见 01、15–17；其余见 S1。㉒ 在正式打包服务的独立 HOME 核实 Dropbox 目录及指向它的符号链接均返回同一规范路径和 SYNCED。外部云同步客户端不在该探针内。证据见 /tmp/planloom-s5/evidence/18/formal-probes.log。 |
| H2 | Verified | 08、12–14 通过真实 SQLite、打包 JAR、文件和浏览器核对失效、并发、失败、清理、重放及回读。 |
| H3 | Verified | 07、09–14 覆盖正式计划、实际日界与时区、窗口内复盘、启停、手动、关闭备注和七类永久删除对应的表格触发。 |
| I1 | Verified | Java 25 后端全量和 12–14 的实际数据库、跨模块回滚及 HTTP 期望。 |
| I2 | Unverified | 项目级隔离安装和正式安装器已测试。Finder 双击、明确授权或拒绝 TCC 后的访问结果、Claude Code 兼容性待核实。 |
| I3 | Verified | 15 正常项目配置读回；17 实测正常审批，用户级配置前后摘要一致。生成器与 Jackson 既有回归沿用前片。 |
| J3 | Verified | 12–14 核实删除后执行事实、复盘关联和历史隐私。日界、时段及统计其它场景沿用 S1–S3 回归。 |
| J4 | Verified | 03 使用 Java 25 打包制品实测动态接入、V1/V2 与迁移断点，包括备份预留 SIGKILL 后完成升级。 |
| J5 | Verified | 03、08、12–14 实测 Flyway、真实 SQLite 带故障回滚及约束；主键时钟边界沿用 S1。 |
| J10 | Verified | 12–14 的真实 HTTP 核对自由文本匹配、阻断、已删除普通写入及匿名删除历史；归属和历史隐私采用既定矩阵。 |
| J11 | Verified | 01、06、07、15 核对设置独立读取、降级与快照一致读。跨片聚合沿用既有回归。 |
| J12 | Verified | 13、14 预览纯读、版本和影响依据复核，12 的无关字段合并使用实际版本与删除记录。 |
| J15 | Verified | 16 的手写接口与真实 HTTP 防护通过；既有生成器边界、统一 Result、Problem 和 202 结果沿用前四片回归。 |
| J16 | Unverified | 两轴独立评审已进行。运行锁、响应必填字段、Controller、Service 归属及浏览器实测方法已修复；正式画板与实现差异仍阻止闭环。 |
| J17 | Failed | 正式视觉基点复跑为 115 通过、21 失败，令牌逐字节一致。最终集成待复跑。 |
| J18 | Verified | 01、06 的四类设置键盘、吸顶和两个视口零溢出。跨片焦点与页面布局沿用全量 Playwright 用例。 |
| J19 | Verified | 01、02 的真实 HTTP 与浏览器核实降级、脱离、未初始化及健康无路径。03 隔离库核实 WAL 与只读检查。 |
| J21 | Verified | 各测试有独立目录、环境、端口和数据库，正式包拒绝测试时钟。业务时钟、并发及独立 MCP 运行沿用前片回归。 |
| J25 | Unverified | 15/17 项目级配置、冲突、重复安装、路径与实测信任通过；04 的 Finder 实际 PATH 证据缺失。 |
| J26 | Verified | 15 隔离项目发现通过。17 正式版首轮通过原生审批和只读健康调用。Claude Code 兼容性按票保持 Unverified。 |
| J27 | Unverified | 04 正式打包、实际绑定及重装新 Java 路径，05/06 的真实 launchd 启停、退出与 PID 已通过。仍缺 Finder 终端输出、真实退出后再登录及 TCC 允许和拒绝的结果。 |
| J28 | Verified | 03 打包 JAR 验证版本复核、升级中断、恢复、备份退出及数据库拒绝，证据 `/tmp/planloom-s5/03-run/`。 |
| J29 | Verified | 07、09、10、11 分别验证文件、时间、业务触发、启停和隐私开关。七类永久删除的联验单列 H2。 |
| J30 | Verified | 08 打包进程、真实 SQLite 和受控文件验收 8 项；11 实际关闭备注验证发布竞争。 |
| J31 | Verified | 02 实测断连、先读回再原键重放。16 请求防护和 17 正式令牌轮换、0600、127.0.0.1 与真实 MCP 调用相互印证。 |

## 项目级 AI 集成

[S5 15 号票](issues/15-project-scoped-ai-integration.md#comments) 以隔离项目目录、共用安装器、真实 JAR 的 Web 和 Codex 0.169.0 核验项目级安装。S4 验收对账中 H1 ⑫、I2、I3、J25–J27 以及安装主链里涉及用户级配置注册和链接的结论，均已被 [ADR 0009 项目级修订](../../docs/adr/0009-skill-and-mcp-distribution.md#2026-11-21-修订--改为项目级安装) 取代。S4 真实业务审批证据仍保留。S5 的真实用户级配置和 Skill 前后摘要一致。正式 launchd 版 Web 到 Codex 的健康调用在 17 首轮通过。Claude Code 兼容性与 Finder 双击后的 Terminal 输出保持 Unverified。

## 工单与自主决定索引

各票的 Comments 记录决定、依据、验收结果和可复查位置。

| 编号 | 工单与 Comments | 主要证据 |
| --- | --- | --- |
| 01 | [设置页四类导航与分区独立加载](issues/01-settings-nav-and-sections.md#comments) | 打包 JAR 的设置和降级双视口。 |
| 02 | [连接状态与「结果待核实」](issues/02-connection-state-and-unverified-result.md#comments) | 真实进程断连、写入回读与原键 HTTP 重放。 |
| 03 | [已有规划空间的数据结构升级与续接](issues/03-schema-upgrade-and-resume.md#comments) | 真实 SQLite 与进程退出恢复、迁移前后文件与快照。 |
| 04 | [正式发行目录与「安装 Planloom.command」](issues/04-release-package-and-installer.md#comments) | 发行目录、真实系统安装、回环绑定与运行保护。Finder 控制权限限制见票。 |
| 05 | [`planloom start`/`stop`/`status` 与 launchd 管理](issues/05-cli-start-stop-status-launchd.md#comments) | 真实 launchd 及 CLI 退出码；隔离端口、PID 与超时快照。 |
| 06 | [本地服务设置：运行状态与启动方式切换](issues/06-runtime-status-and-launch-mode.md#comments) | 真实 plist 与 PID 读回，Chromium 和 TCC 事件。 |
| 07 | [HTML 快照内容与手动生成](issues/07-snapshot-content-and-manual-generate.md#comments) | 七格、八格、离线 HTML 及 OpenPencil 双视口差异。 |
| 08 | [快照发布协议：失效序号、互斥与中断恢复](issues/08-snapshot-publish-protocol.md#comments) | SQLite 写锁、三个进程中断点、失败注入及真实文件。 |
| 09 | [业务写入、日界与时区触发快照](issues/09-business-write-and-day-boundary-triggers.md#comments) | 业务写入、实际业务日界及窄时间窗的 HTML 替换。 |
| 10 | [启停触发快照](issues/10-start-stop-snapshot-triggers.md#comments) | 正式 CLI 启停回执和停服后真实文件。 |
| 11 | [关闭「包含备注与反馈」](issues/11-snapshot-notes-setting.md#comments) | 实际 PATCH 事务、失效替换和双视口。 |
| 12 | [永久删除（一）：执行时段、快捷反馈与两类备注](issues/12-permanent-delete-segments-feedback-notes.md#comments) | 同事务删除、审计清理与快照残留。 |
| 13 | [永久删除（二）：计划外活动](issues/13-permanent-delete-unplanned-activity.md#comments) | 预览、实际删除与达标阻断。 |
| 14 | [永久删除（三）：目标与任务](issues/14-permanent-delete-goal-and-task.md#comments) | 目标/任务删除、归属与跨模块事务。 |
| 15 | [项目级 AI 集成安装](issues/15-project-scoped-ai-integration.md#comments) | 真实隔离 Codex 0.169.0 注册探针、安装器与 Chromium。 |
| 16 | [请求防护扩到全部 operation 与正式安装边界](issues/16-request-protection-all-operations.md#comments) | 167 个 operation 的真实 HTTP 矩阵与正式令牌边界。 |
| 17 | [正式安装版 AI 联验](issues/17-installed-ai-integration-journey.md#comments) | 正式安装版 Web 与真实 Codex 0.171.0 第一轮。 |
| 18 | [全局验收与对账](issues/18-global-acceptance-and-reconcile.md#comments) | 前四片及 S5 的回归、视觉与契约独立性。 |

## 用户环境

安装入口在 `~/Library/Application Support/Planloom/` 创建了程序、稳定入口、应用目录内的手动 plist、路径记录和运行锁，并创建了 `~/Library/Logs/Planloom/`。应用原有规划空间配置保留。此前用于其他程序的 `~/.local/bin/planloom` 仍存在，正式版入口在应用目录的 `local/bin/planloom`。04、05、06、10 的测试作业均按路径识别，测试完成后清理。

17 的真实联验更新了默认目录中的发行程序、集成目录记录、安装锁和运行回执，轮换了 MCP 令牌。正式服务初始化配置保留。启停刷新了 `~/Planloom/snapshot/planloom-snapshot.html` 及运行状态表，服务在联验结束后停止并卸载了当次手动 launchd 作业。

授权项目 `/Users/silas/work-space/planloom` 保留 `.codex/config.toml` 中的项目级 MCP 注册与 `.agents/skills/goal-planning`、`.agents/skills/plan-tomorrow` 链接。真实 Codex 留下了正常会话记录。用户级 `~/.codex/config.toml` 与 `~/.agents/skills` 前后摘要一致。
