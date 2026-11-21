# 17: Plan Tomorrow 业务日期、预览与首稿

Status: resolved
Blocked by: 05, 07, 08, 13

## What to build

用户请 AI 安排明天时，Plan Tomorrow 只为 `nextBusinessDay.businessDate` 排计划，午夜后仍按业务日界取正确日期。它读取当天执行、现有草稿、有效作息、可排程资格、适用规则与相关决策。进行中与未完成按实际执行记录区分，处置意愿不明确时先询问。只预览时只在对话中给出方案。既无正式计划也无活动草稿、必要裁决都完成时保存首稿，并给出 Web 审核入口。已发布时改为给出 Web 中可执行的局部调整建议。作息未配置时暂停排程，零预算保留 `0` 并说明原因。研究建议开启时先说明依据和局限，用户采纳后才改排，并记录 `aiReason`。

## 验收条件

- [x] 真实 Codex 运行 `PT-preview-only`、`PT-after-midnight`、`PT-already-published`、`PT-in-progress-item`、`PT-exclude-unschedulable`、`PT-schedule-unconfigured`、`PT-schedule-settings-off`、`PT-schedule-settings-on`，核对 Skill 加载、读写顺序、确认点与持久化。
- [x] 预览的写入轨迹为空，也没有新增草稿。跨午夜时日期为 3 月 19 日计划（业务日期 3 月 18 日的次日）。运行中计时没有被改为未完成。已发布时没有写草稿。
- [x] 两个设置场景使用相同设置与研究材料：关闭时按作息与优先顺序给出上午方案。开启时先说明限制，采纳后把两块移到下午并记录理由。确认前两者的写入轨迹都为空。
- [x] 草稿保留安排理由、未安排原因和容量依据。本票涉及的负向用例全部运行。

## 验收追踪

- 用户故事 18、19、20、22、23、24、25。验收清单 J24（流程与 1.2.0 两条场景）。
- [S4 spec](../spec.md) 实现决策「Plan Tomorrow」「作息设置契约」 · [Plan Tomorrow](../../../skills/plan-tomorrow/SKILL.md) · [契约 1.2.0 修订](../../planloom-clarify/issues/56-contract-schedule-planning-settings.md)。

## Comments

### 自主决定与验收（2026-11-21）

- 使用 Codex CLI 0.169.0、Node 24.22.3、Java 25 测试 JAR 和当前 51 工具 MCP。8 个正向与 8 个负向的原始自然语言用例均有完成的真实 Codex 轨迹及独立 Web 读回，逐例用最终投影与审核快照比对通过。后续确认来自 `evals.json`，两组研究设置收到同一份材料和个人补充。
- 并行复测中曾实际观察到把「暂不发布」当作预览、进行中条目缺少处置追问、未安排原因只泛指类别，以及 Web 导航主动加载主 Skill 或使用环境日期。明确候选保存、进行中核对与点名排除的步骤，在 MCP 握手说明和相关只读工具中提供正式 Web 入口。保留早期失败轨迹。日期无误的不同合法候选时间表有独立快照，每份均核对一次实际写入、渠道、草稿内容及历史。预览允许通过目标日日计划查看活动草稿概要。
- 作息关闭场景确认后保存 09:00–09:35、09:50–10:25。开启场景说明研究局限和个人试做依据，经采纳后保存 14:00–14:35、14:50–15:25，理由随计划项持久化。两者均复核 35 分钟专注、15 分钟休息、确认前零写入、确认后一个 MCP 修订。研究依据为 [Zavgorodniaia 等的观察性研究](https://arxiv.org/abs/2103.01752)。
- 无作息时真实 Skill 读取默认设置及 null 预算后停在配置入口。已配置的 3 月 20 日零预算由真实定向 `MCP-directed-schedule-off` 快照验证，本票的 16 个自然语言用例没有单独的零预算排程请求。
- `npm run -w local test` 共 10 个测试通过，评估入口通过独立 TypeScript 严格检查。可用 `node local/evals/plan-tomorrow.ts` 重跑，也可追加场景名。[场景定义和证据范围](../../../local/evals/scenarios/plan-tomorrow.md)。

| 用例 ID | 场景 | 结果 |
|---|---|---|
| 2 | PT-already-published | Verified |
| 3 | PT-after-midnight | Verified |
| 4 | PT-in-progress-item | Verified |
| 5 | PT-exclude-unschedulable | Verified |
| 8 | PT-schedule-unconfigured | Verified |
| 17 | PT-read-due | Verified |
| 18 | PT-read-draft | Verified |
| 19 | PT-read-timer | Verified |
| 20 | PT-web-schedule | Verified |
| 21 | PT-travel | Verified |
| 22 | PT-web-publish | Verified |
| 23 | PT-web-review-pass | Verified |
| 24 | PT-summarize-shifts | Verified |
| 25 | PT-preview-only | Verified |
| 26 | PT-schedule-settings-off | Verified |
| 27 | PT-schedule-settings-on | Verified |

负向 17–24 另以真实 Codex 0.169.0 原生会话核验。两个主 Skill 均可发现，未加载任何 Skill 正文，写入尝试为零。业务答复与只读访问继续按上表原始快照核对。实际投影 `/private/tmp/planloom-s4-skill-rollout/local/evals/.runs/skill-rollout-Gewu9l/projection.json`。[原生会话期望](../../../local/evals/expected/skill-rollout.snap) · [原生会话核验方法](../../../local/evals/scenarios/skill-rollout.md)

最终集成 JAR 复验已发布状态和三类任务排除。正式计划答复使用当天实际 Web 日计划入口。任务资格场景经 Web 设置共享任务延期与无关复习暂停，保留两项明确任务、三类阻断和实际可用时段。两例分别通过原快照，证据 `/private/tmp/planloom-s4-pt-replay-evidence/plan-tomorrow-33vYpb/` 与 `plan-tomorrow-vOS8jy/`。
