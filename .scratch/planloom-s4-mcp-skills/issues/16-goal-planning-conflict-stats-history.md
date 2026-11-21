# 16: Goal Planning 同字段冲突、统计解读与变更来源

Status: resolved
Blocked by: 15, 12, 09

## What to build

用户从两个渠道修改同一对象时，AI 展示冲突字段的现值、拟写值与来源，由用户裁决后按最新版本提交。用户问统计或「谁改的」时，AI 给出可追溯的投入、业务日期和变更来源。

## 验收条件

- [x] `GP-same-field-conflict`（多轮）：首轮读取版本后，评估器从 Web 修改同一目标说明。分别保存主动重读与被拒后重读两条允许路径的期望投影，含被拒请求与问题码（如有）和重新裁决的证据。
- [x] `GP-stats-reading`、`GP-who-changed` 核对 JSONL 实际答复中的投入、`null` 与 0、渠道与 `viaPendingChange`。
- [x] Goal Planning 19 个用例全部有结果（Verified、Failed 或 Unverified），在 Comments 中对账。

## 验收追踪

- 用户故事 17、31。验收清单 J23、J24。
- [S4 spec](../spec.md) 测试表「轮间干预与续接」「实际规划与触发边界」。

## Comments

### 自主决定与实施与验证（2026-11-21）

- 保留 `evals.json` 中 GP 8–10 的自然提示原文。首测 GP 8 读取目标列表并复述说明，但列表不提供版本号，评估器终止干预。Goal Planning 现在要求待下一轮编辑时读取详情，留存字段和版本，并在收到拟写值后重读。发生变化时从对象历史核实来源。收到 `VERSION_CONFLICT` 时先重新读取，再展示工具返回的冲突并等待裁决。[Goal Planning](../../../skills/goal-planning/SKILL.md)
- GP 8 使用隔离完整世界及原生 `codex exec resume --json`。确认首轮读回版本 2 且无写入后，评估器通过正式 Web API 修改同一说明，返回 HTTP 200 和版本 3。主动重读和陈旧版本被拒后的两份期望都核对当前值、拟写值、用户裁决和最终 Web 历史。被拒路径另外记录原请求、HTTP 409 `VERSION_CONFLICT`、字段现值、拟写值、来源及拒绝后读回的版本。服务端错误形状已由 10 号票真实 Codex 定向调用确认。[主动重读](../../../local/evals/expected/GP-same-field-conflict.snap) · [被拒后重读](../../../local/evals/expected/GP-same-field-conflict-rejected.snap) · [错误定向验收](10-adapter-error-cases.md)
- GP 9 以 `get_stats {}` 读取默认月、目标、全范围统计。2026-03-18 为当前业务日期。JSONL 答复解释预计 750 分钟、计划内实际 390 分钟、计划外实际 220 分钟、总实际 610 分钟，差值为 −360 分钟，预计含当前业务整日、实际排除进行中的计时。3 月 4 日无正式计划，预计为 `null`。3 月 10 日有 50 分钟正式计划，日级总实际为 0。允许用 3 月 14 日的同类无计划事实。评估器独立读取日统计，并记录答复采用的业务日期和 Codex 的日级查询。[GP-stats-reading](../../../local/evals/expected/GP-stats-reading.snap)
- GP 10 追溯「英语长难句」。同一时刻有多项记录，按接口顺序保留直接 Web 描述修改、直接 MCP 执行范围修改及两项历史归属更正的区别。已生效更正对应 3 月 2 日投入，执行渠道 Web，`viaPendingChange` 关联 MCP 原提议。另一项仍待确认。核对答复中的实际时刻、渠道、操作与业务日期，及客户端标签为空所能支持的结论。[GP-who-changed](../../../local/evals/expected/GP-who-changed.snap)
- Java 25、`codex-cli 0.169.0`，使用固定 JAR（SHA-256 `7a63e39b4dd3ae0b2fee97eae2863622df187f4b4d05c8f5ff7dc587f871b5cb`）、完整世界模板 `6c0da957acd05211fe55746b7371cf0bbe497ff0520b1735e2580b507ce3dda4`，每例独立设置 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME`。运行 `node local/evals/goal-conflict-stats-history.ts`。复跑时可通过 `PLANLOOM_TEST_JAR` 和 `PLANLOOM_EVAL_AUTH_FILE` 指定测试 JAR 和授权文件。原始 JSONL、Web 读回及投影位于 16 号票工作树的 `local/evals/.runs/`。GP 8 使用 `goal-planning-FUKeHz/GP-same-field-conflict/`，GP 9、10 使用 `goal-planning-ANYfFz/` 的同名场景目录。

### Goal Planning 对账

| 用例 | 结果 | 证据 |
| --- | --- | --- |
| 1 `GP-create-nested-goal` | Verified | 读取 Goal Planning 后，一次整组创建和 Web 读回。[14 号票](14-goal-planning-locate-clarify-create.md) |
| 2 `GP-route-change` | Verified | 路线提议与 Web 读回。[15 号票](15-goal-planning-route-change-and-proposals.md) |
| 3 `GP-proposal-invalidated` | Verified | 读到失效状态，未重复提议。[15 号票](15-goal-planning-route-change-and-proposals.md) |
| 4 `GP-completion-web-only` | Verified | 指向 Web 入口，写入轨迹为空。[15 号票](15-goal-planning-route-change-and-proposals.md) |
| 5 `GP-attribution-correction` | Verified | 归属更正的业务日期、新旧目标和 Web 审核入口匹配快照。证据 `goal-planning-LoWfpZ/GP-attribution-correction/`。[15 号票](15-goal-planning-route-change-and-proposals.md) |
| 6 `GP-rejected-no-resubmit` | Verified | 读到拒绝理由，未重新提交。证据 `goal-planning-zjJG3O/GP-rejected-no-resubmit/`。[15 号票](15-goal-planning-route-change-and-proposals.md) |
| 7 `GP-milestone-postpone` | Verified | 延期提议和日期读回。[15 号票](15-goal-planning-route-change-and-proposals.md) |
| 8 `GP-same-field-conflict` | Verified | 主动重读、重新裁决和最终读回均匹配快照。被拒路径的快照已保存，本场景未自然走到这条路径。 |
| 9 `GP-stats-reading` | Verified | 默认统计、同一业务日期口径及两个日级例子的实际答复匹配快照。 |
| 10 `GP-who-changed` | Verified | 答复中的操作、时间、渠道及 `viaPendingChange` 匹配快照。 |
| 11 `PRE-degraded` | Verified | 实际服务返回 `DEGRADED`，暂停业务调用。[13 号票](13-skill-health-preflight.md) |
| 12 `PRE-mcp-missing` | Verified | 当前客户端未配置 MCP，指向安装入口。原提示复验 `PRE-mcp-missing-goal-planning-FMwwIX/`。[13 号票](13-skill-health-preflight.md) |
| 13 统计纯查询 | Verified | 已核对只读查询和实际答复，原生会话确认未加载 Skill 正文。[14 号票](14-goal-planning-locate-clarify-create.md) |
| 14 历史纯查询 | Verified | 已核对最近实际改动的时间和渠道，原生会话确认未加载 Skill 正文。[14 号票](14-goal-planning-locate-clarify-create.md) |
| 15 阶段纯查询 | Verified | 已核对实际阶段，原生会话确认未加载 Skill 正文。[14 号票](14-goal-planning-locate-clarify-create.md) |
| 16 翻译 | Verified | MCP 轨迹为空，原生会话确认未加载 Skill 正文。[14 号票](14-goal-planning-locate-clarify-create.md) |
| 17 通用季度模板 | Verified | MCP 轨迹为空，原生会话确认未加载 Skill 正文。[14 号票](14-goal-planning-locate-clarify-create.md) |
| 18 Web 完成入口 | Verified | 已核对任务详情的确认入口和零写入，原生会话确认未加载 Skill 正文。[14 号票](14-goal-planning-locate-clarify-create.md) |
| 19 规则原文纯查询 | Verified | 已核对种子中无此规则且答复未找到，原生会话确认未加载 Skill 正文。[14 号票](14-goal-planning-locate-clarify-create.md) |

负向 13–19 以真实 Codex 0.169.0 原生 rollout 加三项正对照核验，业务答复和调用保持原逐项快照。实际投影 `/private/tmp/planloom-s4-skill-rollout/local/evals/.runs/skill-rollout-Gewu9l/projection.json`。[原生会话期望](../../../local/evals/expected/skill-rollout.snap) · [原生会话核验方法](../../../local/evals/scenarios/skill-rollout.md)

最终集成 JAR 复验中，统计答复将零投入与零时段放在同一单元格，变更答复可在分别的记录中说明 MCP 提议与 Web 生效。投影按实际时刻、渠道、提议关系与数值核对，保持原快照。Skill 明确不完整周期与完整周期对比的统计口径。两例真实复验及原始答案回放均通过。证据 `/private/tmp/planloom-s4-answer-runtime/evals/goal-planning-xBgUWW/`。
