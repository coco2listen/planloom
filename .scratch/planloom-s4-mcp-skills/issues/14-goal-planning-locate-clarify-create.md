# 14: Goal Planning 定位接续、逐层澄清与整组新建

Status: ready-for-agent
Blocked by: 06, 07, 08, 13

## What to build

用户继续长期规划时，Goal Planning 先定位已有目标、阶段、规则和决策，从上次确认的内容接续。确定新路线时，Skill 逐层澄清成果、里程碑和近期任务，关键问题可以确认、跳过或稍后处理。用户确认后，一次 `create_goal` 用 `clientRef` 保存整组结构及相互引用，只保存用户明确授权的普通修改与决策。

## 验收条件

- [ ] `GP-create-nested-goal` 用自然提示运行真实 Codex，核对 Skill 加载、先读后写的顺序、确认点，以及最终只有一次整组写入，读回结构一致。
- [ ] 本票涉及的 Goal Planning 正向与负向用例（以 `evals.json` 为准）全部运行。负向用例证明不触发，或只用只读 MCP 回答纯查询。无法区分 Skill 是否触发时记 Unverified。
- [ ] Skill 文案与实际行为不一致时修改 `SKILL.md`，变更随本票审阅。

## 验收追踪

- 用户故事 3、10、11、12。验收清单 J24（流程）。
- [S4 spec](../spec.md) 实现决策「Goal Planning」、测试表「实际规划与触发边界」 · [Goal Planning](../../../skills/goal-planning/SKILL.md) · [Skill 草稿与评估用例](../../planloom-clarify/issues/21-skill-drafts.md)。
