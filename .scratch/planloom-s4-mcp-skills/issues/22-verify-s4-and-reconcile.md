# 22: 联验 S4、验证契约独立性并对账验收清单

Status: ready-for-agent
Blocked by: 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21

## What to build

从全新隔离环境出发跑通 S4 主链：用安装器安装 Codex 集成，用 Goal Planning 接续一条目标路线，用 Plan Tomorrow 保存首稿并在 Web 审核。验证构建不依赖契约文件，汇总各票证据，使 S4 的每个场景与跨片联验位置都可以追溯。

## 验收条件

- [x] 主链联验：隔离环境中经「安装 AI 集成.command」安装，在独立对话目录用正常审批运行两个主 Skill，各完成一次真实保存，经 Web 读回。
- [x] 契约独立性：临时移走 `docs/contracts/openapi.yaml`，`local/` 的 MCP 与安装器构建和测试、后端 `mvn verify`、前端构建与测试全部通过，然后恢复文件。一次性验收，不设常驻测试。
- [ ] 评估汇总：51 个工具的定向用例、错误类别、10 个问答、46 个 Skill 用例（31 个正向、15 个负向）逐项记 Verified、Failed、Unverified 或 `BLOCKED`，并附原因与必要轨迹。
- [ ] 验收对账：在 `verification.md` 中按实现阶段验收清单，逐项登记 S4 范围内各项（A1、A6、B3、D9、E5、H1 ⑫⑬、I2、I3、J11、J15、J17、J19、J21–J27、J31）的主入口、结果与证据。S5 联验项保留 Unverified 并记录缺口。发现的契约缺陷登记为 `needs-triage`。
- [ ] 审阅全部期望快照的变化、最终集成 diff，以及 `code-structure.md` 第 6 节和相关索引的同步情况。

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

- 真实安装主链通过 [安装联验快照](../../../local/evals/expected/installed-journey.snap)。用隔离关闭的 `codex exec` 探针确认该入口拒绝需要审批的写入，保留拒绝原始轨迹。正式联验改用同一个本机 Codex 0.169.0 的交互协议 `app-server`，将普通 `on-request` 审批保留，并逐项响应真实 MCP 审批请求。只批准本例明确授权的 `create_goal` 和 `replace_draft` 各一次。两份实际轨迹均成功读取安装后的 Skill 文件，配置字节保持一致。Web API 读回新目标和 3 月 19 日 09:00–09:50 的首份草稿及安排理由，实际答复提供草稿审核路径。原始证据 `local/evals/.runs/installed-journey-R3DrYd/`。
- 契约移出时实际执行的四个编译和测试入口及全量严格失败，见 [S4 验收对账](../verification.md)。
