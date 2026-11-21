# S4 验收对账

状态依据为打包 JAR、真实 Codex CLI 0.169.0、隔离安装器和 Chromium 的实际结果。票据中的 Comments 保存用例入口、审阅过的快照和原始证据位置。以 `local/evals/expected/` 下的文件为版本控制中的期望，`local/evals/.runs/` 为每次评估的原始轨迹与实际投影。

## S4 验收清单

[22 张工单](issues/)均为 `resolved`。本表所列 S4 清单项共 21 Verified、0 Failed、0 Unverified。独立的全量严格视觉合并门禁仍为 Failed。

| 清单 | 状态 | 主入口与证据 |
| --- | --- | --- |
| A1 | Verified | 真实隔离服务 HTTP 401 `MCP_TOKEN_INVALID` → stdio `isError`，真实 Codex 留下同类 Problem。01、10。 |
| A6 | Verified | 目标路线及生命周期、规则和历史归属提议返回 202，Web 确认与拒绝的实际状态独立读回。06、07、08。 |
| B3 | Verified | 契约 51 项、真实 stdio `tools/list`、Codex 原生发现逐层匹配，排除 Web 专属操作。11。 |
| D9 | Verified | 新长期规则 202，在指定业务日读取中不出现，Web 确认后进入实时列表。08。Plan Tomorrow 自然流程另见 18。 |
| E5 | Verified | 实际发现包含本切片执行、目标、规则、复习和只读历史，墙钟与业务日期分离。05–11。 |
| H1 ⑫ | Verified | 打包 JAR 的 Web 状态和安装、真实 CLI 安装结果，并发 409，无逐项结果 500。20、21。 |
| H1 ⑬ | Verified | 两个主 Skill 以真实 Codex 预检四种环境，异常停止业务调用。13。 |
| I2 | Verified | 官方 `codex mcp add/get` 在隔离目录实测，保留同名冲突并逐项读回。20。 |
| I3 | Verified | 真实安装保留现有审批，仓库外真实 Codex 加载两个主 Skill 并调用已注册 MCP。20。 |
| J11 | Verified | AI 集成读取独立调用真实安装器，作为外部等待例外。21 与 [API 对账](../planloom-clarify/assets/api-coverage/s4-21-settings-ai-integration.md)。 |
| J15 | Verified | MCP 读取保留 `null`，写入 200/201 与 202 明确区分，Problem 映射，响应丢失时同键同请求重试和结果待核实。01、04、10。 |
| J17 | Verified | S4 AI 集成画板 1440×900 与 1366×768 的差异均为 2,758 像素，小于 3,000，横向溢出均为 0。21。全量严格门禁结果见下文。 |
| J19 | Verified | 隔离运行中的健康探针实测 `DEGRADED`，工具和 Skill 停止业务调用，未初始化时引导 Web。13。 |
| J21 | Verified | Java 25、Node 24、Codex 0.169 均在独立环境进程中验证；无效目录不回退，配置、数据库和令牌按例隔离。01、02、03、20。 |
| J22 | Verified | 正式 API 两个世界、缓存命中与变更、正常停服及 WAL、克隆独立、改名后身份保持。03。 |
| J23 | Verified | 真实 Codex 会话续接继承工作目录和沙箱，能调用同一 MCP，JSONL 区分评估者干预。12、13。业务冲突的两条自然流程另见 16、18。 |
| J24 | Verified | 51 项定向调用、工具发现、适配异常、10 项问答和 46 项 Skill 用例逐项通过。 |
| J25 | Verified | 隔离安装路径、CLI 权限、冲突、幂等、失效路径、读回与部分失败。20、21。 |
| J26 | Verified | 临时 Codex 评估注册与正常认证，仓库外载入已安装 Skill，审批配置保留。Claude Code 兼容性为 Unverified。02、20。 |
| J27 | Verified | S4 共用 AI 安装器、脚本入口和可执行路径逻辑。正式安装包、Finder 和 launchd 联验为 S5。20、21。 |
| J31 | Verified | MCP 同注册下读取轮换后令牌、同进程重读、错误令牌被拒。01。 |

## 构建与全量严格门禁

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| 隔离安装主链 | Verified | 官方安装命令安装两主 Skill 与 MCP。真实 Codex 收到两次正常审批并逐项批准，Goal Planning 接续既有目标，Plan Tomorrow 保存首稿。Web API 读回同一规划空间，Chromium 打开草稿审核页，配置保留。见 [安装主链投影](../../local/evals/expected/installed-journey.snap) 及 `/private/tmp/planloom-s4-final.dxnXuk/evals/installed-journey-Fq3Ale/`。 |
| 契约独立性 | Verified | 将 `docs/contracts/openapi.yaml` 移出后，Web build、Vitest、local build 与 tests、Java 25 `./mvnw clean verify` 均通过，随后恢复契约。最终日志为 `/private/tmp/planloom-s4-final.dxnXuk/{web-build,web-test,local,mvn-clean}.log`。local 14 项、Web 1 项、后端 36 项通过，Spotless 与 PMD 目标均返回成功。干净 JAR 中的 1,123 个应用文件逐字节匹配已测 JAR。 |
| 51 个 MCP 定向成功 | Verified | [51 项操作逐一对账](assets/mcp-directed-coverage.md)。实际输入 schema 见 [工具清单](../../local/src/tools-list.snap)，发现见 [Codex 快照](../../local/evals/expected/MCP-discovery.snap)。 |
| MCP 适配异常 | Verified | 01、04、10。参数类型、多余字段、401、停服、业务拒绝、草稿与字段版本冲突、响应丢失和持续待核实。 |
| 10 个只读问答 | Verified | 09，`MCP-qa-01..10.snap`。逐例核查真实 JSONL 最终答复。 |
| Playwright 常规全量 | Verified | 136 项通过。日志 `/private/tmp/planloom-s4-final.dxnXuk/playwright-ordinary.log`。 |
| Playwright 全量严格门禁 | Failed | `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 的最终集成结果 115 通过、21 失败，日志 `/private/tmp/planloom-s4-final.dxnXuk/playwright.log`。新增 AI 集成 4 项全部通过。相同 21 项在固定基线已失败（111 通过、21 失败），都是正式画板像素门禁。详见 [基线和集成失败清单](assets/strict-visual-gate.md)。 |

## S5 联验

正式安装包、Finder 双击时的真实 PATH、launchd 启动后 Web 发起安装、正式环境令牌权限和实机轮换继续为 Unverified。Claude Code 保留安装入口，客户端兼容性为 Unverified。S4 隔离配置、进程和数据库证据见 01、20、21。

## Skill 用例

46 个定稿用例为 46 Verified、0 Failed、0 Unverified。15 个负向场景新增真实 Codex 原生会话证据，三项正对照分别验证显式正文注入和隐式读取。每个用例的入口、结果、快照和运行轨迹收录于下列票据。

| Skill | 正向 | 负向 | 逐项证据 |
| --- | ---: | ---: | --- |
| Goal Planning | 12 | 7 | [19 个用例](issues/16-goal-planning-conflict-stats-history.md#comments) · [场景入口](../../local/evals/scenarios/goal-planning.md) |
| Plan Tomorrow（含 Review Scheduler） | 19 | 8 | [27 个用例](issues/19-review-scheduler.md#27-个用例对账) · [日期、首稿及查询](../../local/evals/scenarios/plan-tomorrow.md) · [裁决与干预](../../local/evals/scenarios/plan-arbitration.md) · [复习排程](../../local/evals/scenarios/review-scheduler.md) |

负向用例的实际原生会话投影位于 `/private/tmp/planloom-s4-skill-rollout/local/evals/.runs/skill-rollout-Gewu9l/projection.json`。正文加载结论限于 Codex 记录。 [期望](../../local/evals/expected/skill-rollout.snap) · [方法与观测范围](../../local/evals/scenarios/skill-rollout.md)
