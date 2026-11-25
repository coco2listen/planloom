# 05: 授权后整组创建并验证新目标

**What to build:** 用户确认并授权后，Skill 当轮保存一整组新目标，核实服务端实际结果并反馈。

**Blocked by:** 01 · 简单目标走完五阶段

**Status:** resolved

- [x] 只确认最新完整方案时，同轮主动询问是否写入。确认与授权同时明确指向已展示的同一版时，Skill 同轮调用 MCP。实质修改后重新取得对新版的确认与授权。
- [x] 使用一次 `create_goal` 整组提交目标、适用的阶段和里程碑、任务及其引用。写入限于已确认且获授权的字段。
- [x] 从服务端读回核对 `clientRef` 到实际 ID 的映射、对象数量和字段、任务归属、父子关系、阶段先后与任务依赖。核实完成后才报告 `5/5` 和保存结果。
- [x] 真实 Codex 工具轨迹与 MCP stdio 读回覆盖正常授权、仅确认以及服务明确拒绝整组的场景。明确拒绝后，读回没有留下部分数据。

原始需求 07–10。 [规格](../spec.md)

## Comments

### 验收（2026-11-25）

1. **通过**。真实 Codex 只收到确认时，当轮询问是否写入，MCP 和 HTTP 均显示零写入。用户改估工并请求保存时，Codex 先展示 35 分钟版，进度回到 3/5，再取得新版的确认和授权。用户在同一条消息明确给出两项决定时，Codex 同轮提交。加压红轮曾将展示新版前的保存请求视为新版已获授权，修正后在新版展示后取得两项决定。独立授权路径也在拒绝场景中执行。 [授权快照](../../../local/evals/expected/GP-workflow-create-authorized.snap)
2. **通过**。成功场景只有一次 `create_goal` 写入，提交 1 个目标、2 个阶段、1 个里程碑和 3 个任务。请求仅含确认的业务字段。目标直属根任务使用 `attribution: {}`，子任务通过 `parentRef` 继承归属。红轮曾省略直属根任务归属，导致 Codex 额外写入 `update_task_attributions`，并漏报完整对象数量。改动后的快照覆盖两个回归。 [授权快照](../../../local/evals/expected/GP-workflow-create-authorized.snap)
3. **通过**。`create_goal` 返回 6 个唯一的 `clientRef` 与正式 ID 映射。Codex 同轮调用 `get_goal_detail` 及三个 `get_task_detail`，独立 HTTP 读回核对字段、数量、父子、直接和继承归属、阶段先后、里程碑引用及任务依赖，随后回复已保存并报 5/5。 [读回快照](../../../local/evals/expected/GP-workflow-create-authorized.snap)
4. **通过**。撤销夹具前置任务发生在真实请求转发前，转发的是原始请求，服务明确拒绝并返回 HTTP 422、`REFERENCE_INVALID` 和「父任务或依赖任务不存在」。Codex 报告错误和整组未创建，保持 4/5，拒绝后读取目标与任务。独立 HTTP 读回新目标和新任务均为零。目标下的阶段和里程碑随事务回滚。红轮曾省略原始错误码。 [拒绝快照](../../../local/evals/expected/GP-workflow-create-rejected.snap)

- 使用 Codex CLI 0.172.0、Node 24.22.3、Java 25、正式 MCP stdio 和隔离规划空间的 HTTP API。临时会话使用评估配置自动审批，正常客户端审批由 [票 09](09-verify-planning-to-web-journey.md) 验收。
- 构建服务 JAR 与 MCP 后执行 `node local/evals/goal-workflow.ts create-authorized create-rejected`。本机的轨迹、读回投影和语义评分保存在 `/private/tmp/planloom-goal-planning-evidence.6KZ2oR/05/goal-workflow-xFJGqF/`。MCP 本地套件 6 个文件 18 项通过，服务事务测试 16 项通过。
