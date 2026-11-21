# 17: Plan Tomorrow 业务日期、预览与首稿

Status: ready-for-agent
Blocked by: 05, 07, 08, 13

## What to build

用户请 AI 安排明天时，Plan Tomorrow 只为 `nextBusinessDay.businessDate` 排计划，午夜后仍按业务日界取正确日期。它读取当天执行、现有草稿、有效作息、可排程资格、适用规则与相关决策。进行中与未完成按实际执行记录区分，处置意愿不明确时先询问。只预览时只在对话中给出方案。既无正式计划也无活动草稿、必要裁决都完成时保存首稿，并给出 Web 审核入口。已发布时改为给出 Web 中可执行的局部调整建议。作息未配置时暂停排程，零预算保留 `0` 并说明原因。研究建议开启时先说明依据和局限，用户采纳后才改排，并记录 `aiReason`。

## 验收条件

- [ ] 真实 Codex 运行 `PT-preview-only`、`PT-after-midnight`、`PT-already-published`、`PT-in-progress-item`、`PT-exclude-unschedulable`、`PT-schedule-unconfigured`、`PT-schedule-settings-off`、`PT-schedule-settings-on`，核对 Skill 加载、读写顺序、确认点与持久化。
- [ ] 预览的写入轨迹为空，也没有新增草稿。跨午夜时日期为 3 月 19 日计划（业务日期 3 月 18 日的次日）。运行中计时没有被改为未完成。已发布时没有写草稿。
- [ ] 两个设置场景使用相同设置与研究材料：关闭时按作息与优先顺序给出上午方案。开启时先说明限制，采纳后把两块移到下午并记录理由。确认前两者的写入轨迹都为空。
- [ ] 草稿保留安排理由、未安排原因和容量依据。本票涉及的负向用例全部运行。

## 验收追踪

- 用户故事 18、19、20、22、23、24、25。验收清单 J24（流程与 1.2.0 两条场景）。
- [S4 spec](../spec.md) 实现决策「Plan Tomorrow」「作息设置契约」 · [Plan Tomorrow](../../../skills/plan-tomorrow/SKILL.md) · [契约 1.2.0 修订](../../planloom-clarify/issues/56-contract-schedule-planning-settings.md)。
