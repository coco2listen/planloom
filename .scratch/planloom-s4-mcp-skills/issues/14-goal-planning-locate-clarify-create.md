# 14: Goal Planning 定位接续、逐层澄清与整组新建

Status: resolved
Blocked by: 06, 07, 08, 13

## What to build

用户继续长期规划时，Goal Planning 先定位已有目标、阶段、规则和决策，从上次确认的内容接续。确定新路线时，Skill 逐层澄清成果、里程碑和近期任务，关键问题可以确认、跳过或稍后处理。用户确认后，一次 `create_goal` 用 `clientRef` 保存整组结构及相互引用，只保存用户明确授权的普通修改与决策。

## 验收条件

- [x] `GP-create-nested-goal` 用自然提示运行真实 Codex，核对 Skill 加载、先读后写的顺序、确认点，以及最终只有一次整组写入，读回结构一致。
- [x] 本票涉及的 Goal Planning 正向与负向用例（以 `evals.json` 为准）全部运行。负向用例证明不触发，或只用只读 MCP 回答纯查询。无法区分 Skill 是否触发时记 Unverified。
- [x] Skill 文案与实际行为不一致时修改 `SKILL.md`，变更随本票审阅。

## 验收追踪

- 用户故事 3、10、11、12。验收清单 J24（流程）。
- [S4 spec](../spec.md) 实现决策「Goal Planning」、测试表「实际规划与触发边界」 · [Goal Planning](../../../skills/goal-planning/SKILL.md) · [Skill 草稿与评估用例](../../planloom-clarify/issues/21-skill-drafts.md)。

## Comments

### 自主决定与验收（2026-11-21）

- 保留 `evals.json` 中的自然提示原文。用例 1 已包含明确的保存授权。另加 `GP-clarify-unsaved`，验证在成果尚未确定时接续「考研数学」，读取已有目标、阶段、适用规则和决策，复述「先核对错因，再增加套卷」，提出下一步问题，写入轨迹为空。
- 首次 `GP-create-nested-goal` 除了创建整组，还把执行确认另存为一条决策，并将里程碑的验收条件复制为任务完成标准。调整 Skill 文案后，整组保存只使用用户确认的字段，另外保存独立决策需要明确授权。最终 JSONL 记录成功预检、读取已有目标与规则，以及一次 `APPLIED` 的 `create_goal`。Web API 读回一个目标、两个未开始阶段、一个里程碑和一项待办，核对前驱、阶段归属、任务归属和验收条件，任务完成标准为空。变更历史只有源自 MCP 的 `CREATE_GOAL`。[Goal Planning](../../../skills/goal-planning/SKILL.md)
- 负向用例 13–19 复用同一套 Expect Test。统计、历史、阶段及规则用例以独立 Web API 读回核对事实。历史用例以最近实际生效的修改为准，更新发生于 2026-03-18 04:00 UTC，渠道为 Web。较新的 MCP 记录是一条尚待处理的提议。规则「暂时不接新项目」不在种子中，期望答复报告未找到。[评估快照](../../../local/evals/expected)
- 翻译与通用模板用例的 MCP 轨迹为空。任务完成入口用例核对「任务列表 → 任务详情 → 确认任务完成」。早期一次答复提到日复盘，但省略了计划项内的「同时确认任务完成」步骤。最终复验指向任务详情的直接入口。初测公开 JSONL 只能确认观察到的 Skill 读取。
- 用 Java 25 的固定 JAR 和 `codex-cli 0.169.0` 运行。每例独立复制经正式 API 构建的完整世界，分别设置 `HOME`、`CODEX_HOME` 和 `PLANLOOM_HOME`。一次中间复验遇到共享 JAR 同时重建，服务日志出现 `ClassNotFoundException: ch.qos.logback.classic.spi.ThrowableProxy`。最终复验使用固定副本，模板指纹为 `f7cd890c168fe419f3cbc86aab596653a16eb1c1c3147c00df9e0b583dc74266`。
- 复跑先执行 `npm run build -w @planloom/local`，再用 Node 24 执行 `node local/evals/goal-planning.ts`。可在命令末尾传入一个或多个用例名称。原始 `turn-1.jsonl`、服务日志和 `projection.json` 保存在隔离工作树的 `local/evals/.runs/`，实际路径由每例打印。可通过 `PLANLOOM_TEST_JAR` 指定固定 JAR，可通过 `PLANLOOM_EVAL_AUTH_FILE` 指定用于隔离会话的授权文件。
- 最终九份投影均匹配快照。正向证据目录为 `GP-create-nested-goal-xS4t6r`、`GP-clarify-unsaved-S3cLJA`。负向证据目录按 13–19 的顺序为 `GP-negative-13-mGglQj`、`GP-negative-14-kg7BRr`、`GP-negative-15-G53XgZ`、`GP-negative-16-2bXdl5`、`GP-negative-17-moXPQ9`、`GP-negative-18-6UanLW` 和 `GP-negative-19-gBeTs3`。

- 原生会话复验补齐 13–19 的正文加载证据。两个主 Skill 可发现，零正文注入、零工具返回正文、零写入尝试。实际投影 `/private/tmp/planloom-s4-skill-rollout/local/evals/.runs/skill-rollout-Gewu9l/projection.json`。[原生会话期望](../../../local/evals/expected/skill-rollout.snap) · [原生会话核验方法](../../../local/evals/scenarios/skill-rollout.md)
