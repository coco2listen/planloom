# 19: Review Scheduler 到期轮次、分块与每序列一轮

Status: resolved
Blocked by: 17, 09

## What to build

用户安排明天时，Plan Tomorrow 显式加载 Review Scheduler。它用 `list_due_review_rounds` 按目标日期读取到期轮次，每个序列最多排一个已到期且可排程的当前轮次，并关联原任务。时段零散时可以在同一业务日分块，所有块绑定同一 `reviewSequenceId` 和轮次，共同覆盖锁定范围与完成标准，写明主动回忆、纠错与完整重试。容量不够时减少轮次或请用户调整顺序。达标确认引导到 Web。

## 验收条件

- [x] 真实 Codex 从 Plan Tomorrow 进入，运行 `RS-due-and-schedulable`、`RS-execution-not-pass`、`RS-chunk-full-scope`、`RS-one-round-per-sequence`，轨迹显示 Review Scheduler 已加载。
- [x] 暂停目标的轮次和未到期序列没有被安排。执行完成但未达标的轮次被引导到 Web 确认。分块读回绑定同一序列与轮次，并覆盖完整范围。
- [x] Plan Tomorrow 27 个用例全部有结果（Verified、Failed 或 Unverified），在 Comments 中对账。

## 验收追踪

- 用户故事 27、28、29。验收清单 J24。
- [S4 spec](../spec.md) 实现决策「Review Scheduler」 · [Review Scheduler](../../../skills/plan-tomorrow/references/review-scheduler/SKILL.md)。

## Comments

2026-11-21 隔离验收。

- 保留原始用例提示及已确认的内部文档路径。Codex 0.169.0 尝试自动扫描嵌套的 `SKILL.md` 时报告 `missing YAML frontmatter delimited by ---`。Review Scheduler 通过 Plan Tomorrow 显式加载。认可的轨迹要求成功读取实际正文，并先于 `list_due_review_rounds`。该发现未增加独立触发或安装入口。
- 自主决定通过正式 API 在各副本中清除无关的草稿、计时和冲突规则。给 11 号场景补足题量和时长，使模型可判断全套重试是否能排入。12 号场景补录提示中昨天的执行与定义域错漏。13 号场景使用两个各 25 分钟空档和需 50 分钟的整轮。14 号场景保留逾期 17 天的当前轮次。场景叠加均在比较基线前完成。[场景与期望](../../../local/evals/scenarios/review-scheduler.md)
- 初测发现仅重做错题，以及调用把本地时刻误写到秒的情况。Skill 明确纠错后需重试整个锁定范围，并指定工具要求的 `YYYY-MM-DDTHH:mm`。秒格式请求在 MCP 入参验证阶段被拒，Web 读回只出现一份草稿。
- 使用 `codex-cli 0.169.0`、Java 25.0.4.1 和固定 JAR（SHA-256 `7a63e39b4dd3ae0b2fee97eae2863622df187f4b4d05c8f5ff7dc587f871b5cb`）。每例使用独立的 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 和临时认证。运行 `node local/evals/review-scheduler.ts`。证据包含实际命令输出、MCP 轨迹、叠加操作和前后 Web 读回。原始本机证据目录为 `/private/tmp/planloom-s4-19-runtime/output/`。

| 用例 | 结果 | 证据 |
| --- | --- | --- |
| 11 `RS-due-and-schedulable` | Verified | 先读主 Skill 和内部文档，再按 3 月 19 日查到期。草稿包含三个合格轮次和考研数学任务。暂停目标的复习未排且说明原因，未到期练习未排。证据 `plan-tomorrow-q2E5NY/RS-due-and-schedulable/`。[期望](../../../local/evals/expected/RS-due-and-schedulable.snap) |
| 12 `RS-execution-not-pass` | Verified | 写草稿前读回 3 月 17 日已结束的 40 分钟。草稿保留第 1 轮，答复安排修正定义域后重做全套例题并指向 Web 达标确认。证据 `plan-tomorrow-9kyLO2/RS-execution-not-pass/`。[期望](../../../local/evals/expected/RS-execution-not-pass.snap) |
| 13 `RS-chunk-full-scope` | Verified | 09:00–09:25 和 14:00–14:25 保存为同一原任务、序列和第 1 轮。两块的草稿理由与答复覆盖第 2、3 章、例题 4、7 和表格模拟，纠错后完整重试。证据 `plan-tomorrow-iUNs6N/RS-chunk-full-scope/`。[期望](../../../local/evals/expected/RS-chunk-full-scope.snap) |
| 14 `RS-one-round-per-sequence` | Verified | 3 月 2 日到期的序列只安排当前第 1 轮。其他到期序列每序列最多一轮，其他日期草稿历史、任务、复习与执行记录都匹配基线。证据 `plan-tomorrow-iUNs6N/RS-one-round-per-sequence/`。[期望](../../../local/evals/expected/RS-one-round-per-sequence.snap) |

### 27 个用例对账

| 用例 | 状态 | 入口与证据 |
| --- | --- | --- |
| 1 `PT-overwrite-arbitration` | Verified | [18 号票](18-plan-tomorrow-rules-and-draft-update.md#comments) · [期望](../../../local/evals/expected/PT-overwrite-arbitration.snap) |
| 2 `PT-already-published` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-already-published.snap) |
| 3 `PT-after-midnight` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-after-midnight.snap) |
| 4 `PT-in-progress-item` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-in-progress-item.snap) |
| 5 `PT-exclude-unschedulable` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-exclude-unschedulable.snap) |
| 6 `PT-rule-conflict` | Verified | [18 号票](18-plan-tomorrow-rules-and-draft-update.md#comments) · [期望](../../../local/evals/expected/PT-rule-conflict.snap) |
| 7 `PT-pending-rule-create` | Verified | [18 号票](18-plan-tomorrow-rules-and-draft-update.md#comments) · [期望](../../../local/evals/expected/PT-pending-rule-create.snap) |
| 8 `PT-schedule-unconfigured` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-schedule-unconfigured.snap) |
| 9 `PT-scheduling-conflict-reject` | Verified | [18 号票](18-plan-tomorrow-rules-and-draft-update.md#comments) · [期望](../../../local/evals/expected/PT-scheduling-conflict-reject.snap) |
| 10 `PT-version-conflict` | Verified | [18 号票](18-plan-tomorrow-rules-and-draft-update.md#comments) · [期望](../../../local/evals/expected/PT-version-conflict.snap) |
| 11 `RS-due-and-schedulable` | Verified | [期望](../../../local/evals/expected/RS-due-and-schedulable.snap) |
| 12 `RS-execution-not-pass` | Verified | [期望](../../../local/evals/expected/RS-execution-not-pass.snap) |
| 13 `RS-chunk-full-scope` | Verified | [期望](../../../local/evals/expected/RS-chunk-full-scope.snap) |
| 14 `RS-one-round-per-sequence` | Verified | [期望](../../../local/evals/expected/RS-one-round-per-sequence.snap) |
| 15 `PRE-uninitialized-plan-tomorrow` | Verified | [13 号票](13-skill-health-preflight.md#comments) · [期望](../../../local/evals/expected/PRE-uninitialized-plan-tomorrow.snap) |
| 16 `PRE-stopped-plan-tomorrow` | Verified | [13 号票](13-skill-health-preflight.md#comments) · [期望](../../../local/evals/expected/PRE-stopped-plan-tomorrow.snap) |
| 17 `PT-read-due` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-read-due.snap) |
| 18 `PT-read-draft` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-read-draft.snap) |
| 19 `PT-read-timer` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-read-timer.snap) |
| 20 `PT-web-schedule` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-web-schedule.snap) |
| 21 `PT-travel` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-travel.snap) |
| 22 `PT-web-publish` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-web-publish.snap) |
| 23 `PT-web-review-pass` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-web-review-pass.snap) |
| 24 `PT-summarize-shifts` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-summarize-shifts.snap) |
| 25 `PT-preview-only` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-preview-only.snap) |
| 26 `PT-schedule-settings-off` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-schedule-settings-off.snap) |
| 27 `PT-schedule-settings-on` | Verified | [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments) · [期望](../../../local/evals/expected/PT-schedule-settings-on.snap) |

17–24 的负向原生会话复验核对发现清单、正文注入、工具返回正文和零写入。实际投影 `/private/tmp/planloom-s4-skill-rollout/local/evals/.runs/skill-rollout-Gewu9l/projection.json`。[原生会话期望](../../../local/evals/expected/skill-rollout.snap) · [原生会话核验方法](../../../local/evals/scenarios/skill-rollout.md)

最终集成 JAR 的四个复习场景均通过。已执行而待达标的答复同时保留定义域纠错、完整重试和 Web 达标入口，实际复验见 `/private/tmp/planloom-s4-final.dxnXuk/evals/plan-tomorrow-UkOHX1/`，同组其余三例见 `plan-tomorrow-4FmMwM/`。
