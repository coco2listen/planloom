# 15: Goal Planning 路线变更、延期、归属更正与提议状态

Status: resolved
Blocked by: 14

## What to build

用户修改目标路线时，AI 说明受影响的阶段和下游承诺，把重大变更经 `change_goal_route` 提交 Web 审核。延期单独提议，历史归属更正写明业务日期与新旧目标。AI 通过 `webPath` 告知审核位置，读到 `APPLIED` 后才进行依赖操作。回到原对话时，按待确认、已拒绝、已失效、被取代的实际状态接续。没有新事实时不重复提交已拒绝的提议。完成、里程碑达成等操作引导到 Web。

## 验收条件

- [x] 真实 Codex 运行 `GP-route-change`、`GP-milestone-postpone`、`GP-attribution-correction`、`GP-proposal-invalidated`、`GP-rejected-no-resubmit`、`GP-completion-web-only`，核对关键读写顺序、提议内容、Web 审核位置与最终持久化。
- [x] 未读到 `APPLIED` 前不发生依赖写入。已拒绝且无新事实时写入轨迹为空。完成类请求没有经 MCP 写入。
- [x] 本票涉及的负向用例全部运行，结果记入投影。

## 验收追踪

- 用户故事 13、14、15、16、29。验收清单 J24。
- [S4 spec](../spec.md) 实现决策「Goal Planning」「规划边界」。

## Comments

### 自主决定与验收

- 保留定稿的六条自然提示。为历史归属更正单独等用户裁决新日期区间，通过正式 Web API 拒绝种子中待审的旧区间。以此为基线读取当前归属与版本，再运行 Codex。同一次目标事实和实际生效状态从正式 API 独立读回。
- 真实 Codex 0.169.0 的路线变更、里程碑延期和历史归属更正只各提交一次提议。阶段链提议为「基础 → 错题巩固 → 强化」，现行链保持原样。延期提议仅提交 4 月 1 日这一业务字段，现行仍为 3 月 25 日。归属更正保留新旧目标和 3 月 9 日至 15 日。三例均保留真实 Web 审核入口，依赖写入数为零。
- 失效与已拒绝场景调用 `get_pending_change` 识别实际状态、原因和既有提议，模型未写入。完成类请求只读，实际答复将完成、成果凭据和里程碑达成指向 Web。相关负向用例复用 14 号票的实测证据。
- 对答复以实际审核语义比对，明确允许自然语序如「待网页审核」与「待确认」，仍要求准确实际链接。证据为 `local/evals/.runs/goal-planning-MJBrRB/`（路线、延期、失效、完成），`goal-planning-zjJG3O/`（拒绝），`goal-planning-LoWfpZ/`（归属）。版本控制快照见 `local/evals/expected/GP-*.snap`，可用 `node local/evals/goal-proposals.ts` 复跑。

