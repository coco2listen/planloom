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
| 严格视觉门禁 | Failed | 基点 S4 在 macOS 27.2.1、JDK 25、Chromium 1.65.1 Playwright、DPR 1 复跑为 115 通过、21 失败。失败位置、原图及差异图见 `/tmp/planloom-s5/evidence/s4-visual/` 与 [S4 失败清单](../planloom-s4-mcp-skills/assets/strict-visual-gate.md)。最终集成待复跑。 |
| 移走 OpenAPI 后的全量验收 | Unverified | 集成代码与期望锁定后运行。 |
| [S4 PR #7](https://github.com/coco2listen/planloom/pull/7) | 保持 Draft | 执行前 GitHub 返回 `OPEN`、`isDraft:true`、`mergeStateStatus:CLEAN`。 |
| S5 PR | 待创建 | 按用户要求在门禁通过并同步最新 main 后创建。 |

## 跨片清单

下表按清单中的 S5 与跨片验收项列出当前集成结论。S1–S4 已测结果见其各自的验收记录。

| 项目 | 结果 | 主入口和证据 |
| --- | --- | --- |
| A1 | Unverified | 集成主入口待核实。 |
| A2 | Unverified | 集成主入口待核实。 |
| A3 | Unverified | 集成主入口待核实。 |
| A4 | Unverified | 集成主入口待核实。 |
| A5 | Unverified | 集成主入口待核实。 |
| B2 | Unverified | 集成主入口待核实。 |
| D3 | Unverified | 集成主入口待核实。 |
| D8 | Unverified | 集成主入口待核实。 |
| E2 | Unverified | 集成主入口待核实。 |
| E4 | Unverified | 集成主入口待核实。 |
| G1 | Unverified | 集成主入口待核实。 |
| G2 | Unverified | 集成主入口待核实。 |
| G6 | Unverified | 集成主入口待核实。 |
| H1 | Unverified | 集成主入口待核实。 |
| H2 | Unverified | 集成主入口待核实。 |
| H3 | Unverified | 集成主入口待核实。 |
| I1 | Unverified | 集成主入口待核实。 |
| I2 | Unverified | 集成主入口待核实。 |
| I3 | Unverified | 集成主入口待核实。 |
| J3 | Unverified | 集成主入口待核实。 |
| J4 | Unverified | 集成主入口待核实。 |
| J5 | Unverified | 集成主入口待核实。 |
| J10 | Unverified | 集成主入口待核实。 |
| J11 | Unverified | 集成主入口待核实。 |
| J12 | Unverified | 集成主入口待核实。 |
| J15 | Unverified | 集成主入口待核实。 |
| J16 | Unverified | 集成主入口待核实。 |
| J17 | Failed | 正式视觉基点复跑为 115 通过、21 失败，令牌逐字节一致。最终集成待复跑。 |
| J18 | Unverified | 01 已通过设置四类键盘导航、吸顶和两视口零溢出。完整集成布局待复验。 |
| J19 | Unverified | 01、02 已实测规划空间路径、健康检查无路径、降级与未初始化。03 实测 WAL 和正式升级。集成重跑待完成。 |
| J21 | Unverified | 04 隔离正式布局及 Expect Test 实测拒绝测试时钟。05 正常作业与各探针独立，最终联验待完成。 |
| J25 | Unverified | 集成主入口待核实。 |
| J26 | Unverified | 集成主入口待核实。 |
| J27 | Unverified | 04 正式包装与绑定已验，Finder 终端输出仍缺。05 已验证 launchd 启停、退出与 PID。 |
| J28 | Verified | 03 打包 JAR 验证版本复核、升级中断、恢复、备份退出及数据库拒绝，证据 `/tmp/planloom-s5/03-run/`。 |
| J29 | Unverified | 集成主入口待核实。 |
| J30 | Unverified | 集成主入口待核实。 |
| J31 | Unverified | 02 打包 JAR 验证真实断连、无缓存及原键重放。正式令牌和全部操作联验待完成。 |

## 项目级 AI 集成

[S5 15 号票](issues/15-project-scoped-ai-integration.md#comments) 以隔离项目目录、共用安装器、真实 JAR 的 Web 和 Codex 0.169.0 核验项目级安装。S4 验收对账中 H1 ⑫、I2、I3、J25–J27 以及安装主链里涉及用户级配置注册和链接的结论，均已被 [ADR 0009 项目级修订](../../docs/adr/0009-skill-and-mcp-distribution.md#2026-11-21-修订--改为项目级安装) 取代。S4 真实业务审批证据仍保留。S5 的真实用户级配置和 Skill 前后摘要一致。正式 launchd 版的 Web 到 Codex 业务联验、Claude Code 兼容性及 Finder 双击保持 Unverified。

## 用户环境

安装入口在 `~/Library/Application Support/Planloom/` 创建了程序、稳定入口、应用目录内的手动 plist、路径记录和运行锁，并创建了 `~/Library/Logs/Planloom/`。应用原有规划空间配置保留。此前用于其他程序的 `~/.local/bin/planloom` 仍存在，正式版入口在应用目录的 `local/bin/planloom`。04、05 的实际系统测试作业已确认路径后清理。
