# 08: 既有目标经 Web 确认后接续写入

**What to build:** 用户确认既有目标的重规划方案后，可以按获授权的步骤处理，完成 Web 确认后从实际状态继续。

**Blocked by:** 04 · 复杂目标拆解与方案修订，05 · 授权后整组创建并验证新目标

**Status:** resolved

- [x] 完整方案明确拟写内容、生效顺序、依赖、Web 确认和可恢复边界，Skill 按已确认的顺序执行。
- [x] 重大路线变更生成待确认变更并报告实际 Web 入口。在 Web 确认前，工具轨迹及服务端读回显示依赖操作尚未执行，进度保持 `4/5`。
- [x] Web 确认后，Skill 读回 `APPLIED` 和受影响对象，再发起依赖操作。已生效的步骤有真实读回证据，接续时不用重新执行它们。
- [x] 覆盖待确认、拒绝、失效和部分已生效场景。反馈区分已生效、未执行或待核实项，全部获授权结果核实后才报告完成。

原始需求 07–10。 [规格](../spec.md)

## Comments

### 验收（2026-11-25）

1. **通过**。真实 Codex 首轮展示目标验收标准、三步拟写内容和顺序，说明目标说明会独立生效、路线需 Web 确认、依赖新阶段的任务随后创建。第一轮零写入。授权轮按顺序运行 `update_goal` 和 `change_goal_route`，以读回的当前版本提交路线提议。
2. **通过**。两轮报告 `4/5（80%）` 并给出同一实际 `webPath`。独立 HTTP 读回显示说明已更新、路线仍为原有直连、提议为 `PENDING`、任务为零。第三轮只有读取调用。
3. **通过**。隔离实例通过正式首次引导。Chromium 打开工具返回的页面，选择同一提议并点击「确认执行」，Web 响应为 HTTP 200。再次读回时，路线已为「检查仪表 → 复核遮挡点 → 发布读数」，任务仍为零。第四轮在 `get_pending_change` 返回 `APPLIED`、`get_goal_detail` 完成对象读回后，仅调用一次 `create_task`。MCP 与 HTTP 读回一致，核实唯一新增任务的范围、描述、完成标准和阶段归属。随后报告三步均已生效和 `5/5（100%）`。 [接续期望](../../../local/evals/expected/GP-workflow-resume-web-confirmation.snap)
4. **通过**。部分生效场景区分说明已生效、路线待确认、任务尚未执行。另跑既有失效和拒绝用例，MCP 与 HTTP 分别核实 `INVALIDATED` 和 `REJECTED`，回复包含服务端原因，写入轨迹均为空。 [失效期望](../../../local/evals/expected/GP-proposal-invalidated.snap) · [拒绝期望](../../../local/evals/expected/GP-rejected-no-resubmit.snap)

- 评估环境为 Java 25、Node 24.22.3、Codex CLI 0.172.0、正式 MCP stdio 和打包的 Web。Codex 多轮评估采用隔离配置自动审批。正常客户端审批由 [票 09](09-verify-planning-to-web-journey.md) 联验。
- 验证命令为 `node local/evals/goal-workflow.ts resume-web-confirmation`、`node local/evals/goal-proposals.ts GP-proposal-invalidated GP-rejected-no-resubmit`、`npm run test:e2e -w web -- goal-pending-review.spec.ts` 和 `npm run test -w local`，Chromium 审核回归 3 项、MCP 本地套件 18 项通过。
- 私有证据位于 `/private/tmp/planloom-goal-planning-evidence.6KZ2oR/08/`。完整接续在 `goal-workflow-Nusjbv/resume-web-confirmation/`，含四轮 `turn-*.jsonl`、`chromium-confirmation.zip`、`tools-and-service.json` 和 `rubric.json`。拒绝及失效在 `goal-planning-CZDVkT/`。 [评估入口](../../../local/evals/scenarios/goal-planning.md)
