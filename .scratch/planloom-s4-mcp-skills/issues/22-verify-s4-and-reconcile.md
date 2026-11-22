# 22: 联验 S4、验证契约独立性并对账验收清单

Status: resolved
Blocked by: 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21

## What to build

从全新隔离环境出发跑通 S4 主链：用安装器安装 Codex 集成，用 Goal Planning 接续一条目标路线，用 Plan Tomorrow 保存首稿并在 Web 审核。验证构建不依赖契约文件，汇总各票证据，使 S4 的每个场景与跨片联验位置都可以追溯。

## 验收条件

- [x] 主链联验：隔离环境中经「安装 AI 集成.command」安装，在独立对话目录用正常审批运行两个主 Skill，各完成一次真实保存，经 Web 读回。
- [x] 契约独立性：临时移走 `docs/contracts/openapi.yaml`，`local/` 的 MCP 与安装器构建和测试、后端 `mvn verify`、前端构建与测试全部通过，然后恢复文件。一次性验收，不设常驻测试。
- [x] 评估汇总：51 个工具的定向用例、错误类别、10 个问答、46 个 Skill 用例（31 个正向、15 个负向）逐项记 Verified、Failed、Unverified 或 `BLOCKED`，并附原因与必要轨迹。
- [x] 验收对账：在 `verification.md` 中按实现阶段验收清单，逐项登记 S4 范围内各项（A1、A6、B3、D9、E5、H1 ⑫⑬、I2、I3、J11、J15、J17、J19、J21–J27、J31）的主入口、结果与证据。S5 联验项保留 Unverified 并记录缺口。发现的契约缺陷登记为 `needs-triage`。
- [x] 审阅全部期望快照的变化、最终集成 diff，以及 `code-structure.md` 第 6 节和相关索引的同步情况。

## 验收追踪

| 清单 | S4 主证据所在票 |
|---|---|
| A1、J15（`isError`） | 01、10 |
| A6 | 06、08 |
| B3、E5 | 11 |
| D9 | 08、18 |
| H1 ⑫ | 20、21 |
| H1 ⑬、J19 | 13 |
| I2、I3、J25、J26、J27 | 20、21 |
| J11、J17 | 21 |
| J21 | 01、02 |
| J22 | 02、03 |
| J23 | 10、12、13、16、18 |
| J24 | 05–11、14–19 |
| J31 | 01 |

## Comments

### 自主决定与阶段证据

- 真实安装主链通过 [安装联验快照](../../../local/evals/expected/installed-journey.snap)。用隔离关闭的 `codex exec` 探针确认该入口拒绝需要审批的写入，保留拒绝原始轨迹。正式联验改用同一个本机 Codex 0.169.0 的交互协议 `app-server`，将普通 `on-request` 审批保留，并逐项响应真实 MCP 审批请求。只批准本例明确授权的 `update_goal` 和 `replace_draft` 各一次。读回既有目标的新说明与原阶段 ID。两份实际轨迹均成功读取安装后的 Skill 文件，配置字节保持一致。Web API 读回 3 月 19 日 09:00–09:50 的首份草稿及安排理由。Chromium 从日计划点击「审阅草稿」，实际打开草稿、读到「整理目录」与发布确认入口。原始证据 `/private/tmp/planloom-s4-final.dxnXuk/evals/installed-journey-Fq3Ale/`。
- 契约移出时实际执行的四个编译和测试入口及全量严格失败，见 [S4 验收对账](../verification.md)。


- 完成工程规范和规格两个独立评审。修复安装器跨应用锁、Codex 禁用注册和无效路径处理、Claude Code 读回判断及 Web feature 归属。ADR 0009 记录安装后正常审批联验的例外。复核既有参考图和快照无改动，新期望对应实际投影。评估场景、种子、问答和期望按 [代码结构第 6 节](../../../docs/engineering/code-structure.md#6-评估资产localevalsskillsnameevals) 对齐，入口见 [目录](../../../local/evals/scenarios/)。
- 对照 OpenAPI 1.2.0、51 个 `x-mcp-tool` operation、正式 API 实测和 AI 集成画板，未发现需变更的 S4 契约。已补全 [51 项映射](../assets/mcp-directed-coverage.md) 和 [AI 集成 API 对账](../../planloom-clarify/assets/api-coverage/s4-21-settings-ai-integration.md)。
- 本票交付完整对账。全量严格视觉门禁单独保留 Failed：打包 JAR 上正在使用的正式参考有 21 项既有失败，S4 AI 集成的两个视口通过。实际运行、固定基线和无法在 S4 重建的状态见 [门禁证据](../assets/strict-visual-gate.md)。
