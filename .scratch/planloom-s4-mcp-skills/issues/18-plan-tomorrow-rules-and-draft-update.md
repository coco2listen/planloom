# 18: Plan Tomorrow 规则裁决与草稿更新冲突

Status: resolved
Blocked by: 17, 12

## What to build

规则冲突时，AI 展示各项约束对安排的影响，交用户裁决。待确认的新规则不参与排程。更新已有草稿时，按稳定计划项 ID 列出新增、删除、移动、修改，指出可能覆盖的用户 Web 改动并取得裁决，再提交完整草稿及草稿 ID 与版本。遇到 `DRAFT_CHANGED`、日期变化或排程冲突后，重新读取并重新裁决。

## 验收条件

- [x] 真实 Codex 运行 `PT-overwrite-arbitration`（多轮）、`PT-rule-conflict`、`PT-pending-rule-create`、`PT-scheduling-conflict-reject`（运行中改作息时段）、`PT-version-conflict`（运行中改同一计划项）。
- [x] 覆盖用户改动之前，回答中列出差异并取得裁决。待确认规则没有影响安排。冲突场景分别保存主动重读与被拒后重读的期望投影，含被拒请求和问题码。
- [x] 本票涉及的负向用例全部运行。

## 验收追踪

- 用户故事 21、26。验收清单 D9（真实 Codex 只使用已生效规则）、J23、J24。
- [S4 spec](../spec.md) 实现决策「Plan Tomorrow」、测试表「轮间干预与续接」。


## Comments

### 自主决定与验收（2026-11-21）

- 用正式 API 将两处 Web 时间修改为 09:15–10:05 和 10:20–11:10。补充真实有截止日期的独立待办「整理资料索引」和可核对的空档，使 1 号场景可区分保留后更新与只保存草稿说明。首轮比较了实际 Web 时间且无写入，第二轮保留两个已有 ID 和时段，依预览新增 14:00–14:50，原稿恰好增加一个 MCP 修订，保留已有修订且未发布。 [场景和期望](../../../local/evals/scenarios/plan-arbitration.md)
- 为 6 和 7 号用例保留同一条待确认规则。6 同时保留已生效的日期规则，由用户在上午数学、上午英语之间裁决，数学安排在下午。7 停用日期规则后，以实际生效长期规则为准，数学任务及其承接子任务如入选均须排上午。两例分别读回同一套规则事实和 PENDING 状态。
- 9 号在确认前经 Web 撤去上午学习空档。真实 Codex 的旧请求返回 `SCHEDULING_CONFLICTS`，含 `FIXED_OCCUPATION`，状态未落库。实际顺序为被拒、重读、解释并重新询问，确认后仅保存有效下午时段。早一轮也实测主动重读并征得第二次裁决。两个路径分别存为 Expect Test。
- 10 号在首轮后用 Web 移动同一草稿项。实测主动重读和 `DRAFT_CHANGED` 后重读，重新给出 08:55–09:45 和选择。最终恰好增加一个 MCP 修订，同一草稿用最新版本，原先 Web 改动及历史修订保留。受影响的负向用例见 [17 号票](17-plan-tomorrow-date-preview-first-draft.md#comments)。
- Java 25、Codex CLI 0.169.0，独立 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME`。运行 `node local/evals/plan-arbitration.ts`。本机实际原始证据为 `local/evals/.runs/plan-tomorrow-3x9N9i/`（1、7），`plan-tomorrow-HUT7lb/`（6、9、10），`plan-tomorrow-c5QdHM/`（9 主动重读与 10 实际拒绝）。修订来源、先后及状态对比见各例 `projection.json`、`turn-*.jsonl` 和 `intervention.json`。
