# 09: 从 Codex 规划到 Web 详情的整体验收

**What to build:** 在同一隔离规划空间验证从真实对话、自主写入和读回，到 Web 可见任务与依赖的完整体验，并对账需求。

**Blocked by:** 06 · 仅在被阻塞的任务行上提示前置任务，07 · 写入结果待核实时自动恢复，08 · 既有目标经 Web 确认后接续写入

**Status:** resolved

- [x] 真实 Codex 完成规划、确认和授权，观察 MCP stdio 写入及服务端读回，随后在真实 Chromium 打开目标详情与任务页。
- [x] 对照目标和任务集合、字段、当前归属、父子关系、直接依赖、阻塞提示与完成计数。A/B 都能看到，单向阻塞信息与服务端一致。
- [x] 复用各票证据对账原始 01–11，每项报告通过、失败或未验证及证据。所有新增测试遵守 Expect Test 约定。
- [x] 纳入 02 的诊断证据。缺少本轮原始异常的复现证据时，把该项标为未验证并记录恢复条件，继续验收其余场景。

原始需求 01–11。 [规格](../spec.md)

## Comments

### 联验（2026-11-25）

| 验收条件 | 结果与证据 |
| --- | --- |
| 真实 Codex、多轮确认及正式 MCP | 通过。同一 Codex 线程原生载入正式安装的 Goal Planning。规划预览为 3/5，方案确认后询问是否写入，为 4/5。这两轮均无审批、无写入，HTTP 读回目标和任务均为 0。授权轮保留 `on-request`，仅对确认版的 `create_goal` 接受一次客户端审批。正式 MCP stdio 返回 `APPLIED`，核实后报告 5/5。 |
| 同服务读回和真实 Chromium | 通过。MCP 健康 PID 与隔离 Java 服务一致。按 6 个 `clientRef` 映射核对 2 个阶段、1 个里程碑、3 项任务。MCP 和独立 HTTP 的业务字段、当前归属、父子关系和直接依赖一致。真实 Chromium 打开同一目标、任务页和任务详情，三个正式任务 ID、状态、归属、可见字段和 0／3 进度与服务读回一致。「整理设备清单」和「复核巡检表」各占一行，只有「复核巡检表」提示被「整理设备清单」阻塞。 |
| 需求对账与 Expect Test | 通过。下表逐项引用各票及版本化证据。本票新增的完整旅程已通过版本化快照，保留实际审批、工具和读取结果。 |
| 原始诊断证据及恢复条件 | 通过诊断证据的对账。历史故障机制已重放。原始 HTTP 响应体和旧安装构件字节仍未验证，详见需求 10。 |

使用 Codex CLI 0.172.0、Node 24.22.3、Java 25 和打包 JAR 内的 Web。本机私有证据在 `/private/tmp/planloom-goal-planning-evidence.6KZ2oR/09/goal-planning-journey-JyYxsv/`，含 `turn-*.jsonl`、`service-readback.json`、`projection.json`、`goal-tasks.png` 和 `tasks.png`。本地 MCP 套件 6 个文件共 18 项通过。

安装项目依赖和 Playwright Chromium，使用 Java 25 构建 JAR 后，在已登录 Codex CLI 的环境复跑。正式安装回归的明日草稿固定为隔离服务的下一个业务日，避免会话日期和业务时钟歧义。

```bash
npm run build -w web
mvn -q -f server/pom.xml -DskipTests package
npm run build -w local
node local/evals/installed-journey.ts goal-planning-journey
node local/evals/installed-journey.ts
```

[场景入口](../../../local/evals/scenarios/goal-planning.md) · [联验期望](../../../local/evals/expected/goal-planning-journey.snap)

### 原始需求对账（2026-11-25）

| 原始需求 | 结果与证据 |
| --- | --- |
| 01 调整职责 | 通过。缺少作息时，简单目标仍完成规划并保留用户指定期限和有依据的估工。目标规划轨迹未调用具体排程工具。日计划对缺少作息的分支及正式安装后的明日草稿已回归。 [票 01](01-simple-goal-planning.md) · [安装回归期望](../../../local/evals/expected/installed-journey.snap) |
| 02 进度反馈 | 通过。澄清、待确认、待写入、收尾和实质变更回退均按实际交付显示进度。Web 待确认或写入待核实期间保持 4/5。 [票 01](01-simple-goal-planning.md) · [票 04](04-complex-goal-replanning.md) · [票 07](07-recover-unverified-writes.md) · [票 08](08-resume-after-web-confirmation.md) |
| 03 重构流程 | 通过。五阶段条件和衔接由真实简单与复杂规划覆盖。已定的单字段操作直接核对对象、版本及授权，纯查询使用只读工具。 [票 01](01-simple-goal-planning.md) · [票 04](04-complex-goal-replanning.md) |
| 04 主动推进 | 通过。关键事实齐备时同轮分析并汇总方案。已授权的恢复核实会自动进行，缺证据或需要 Web 确认时给出具体恢复条件。 [票 01](01-simple-goal-planning.md) · [票 07](07-recover-unverified-writes.md) · [票 08](08-resume-after-web-confirmation.md) |
| 05 拆分质量 | 通过。复杂方案区分可独立验收的成果和可并行项。联验的三项任务按计划保存执行范围、描述中的成果、完成标准和有依据的估工。 [票 04](04-complex-goal-replanning.md) · [联验期望](../../../local/evals/expected/goal-planning-journey.snap) |
| 06 层级结构 | 通过。简单方案的任务直接归属目标。复杂方案按需含阶段、里程碑、子任务和显式依赖。联验读回完整路线、父子关系和继承归属。 [票 01](01-simple-goal-planning.md) · [票 04](04-complex-goal-replanning.md) · [联验期望](../../../local/evals/expected/goal-planning-journey.snap) |
| 07 最终确认 | 通过。实质修改后重新展示完整版本，旧版授权无法写入新版。联验在单独的确认轮主动询问是否写入，服务读回仍为空。 [票 04](04-complex-goal-replanning.md) · [票 05](05-authorize-and-verify-goal-creation.md) · [联验期望](../../../local/evals/expected/goal-planning-journey.snap) |
| 08 自动写入 | 通过。单独授权与同句确认并授权均覆盖。联验保留 `on-request`，授权当轮只审批并执行一次与确认版一致的 `create_goal`。既有目标的续写等待 Web 确认并读回 `APPLIED`。 [票 05](05-authorize-and-verify-goal-creation.md) · [票 08](08-resume-after-web-confirmation.md) · [联验期望](../../../local/evals/expected/goal-planning-journey.snap) |
| 09 流程完成 | 通过。明确不写入后收尾，工具轨迹及服务读回均为零写入。授权后，MCP 与独立 HTTP 逐项核实写入，随后回复 5/5。部分生效或待核实时保持 4/5。 [票 01](01-simple-goal-planning.md) · [票 07](07-recover-unverified-writes.md) · [票 08](08-resume-after-web-confirmation.md) · [联验期望](../../../local/evals/expected/goal-planning-journey.snap) |
| 10 MCP 异常 | **现行回归通过，原始 HTTP 响应体及旧安装构件字节未验证。** 原 Codex 轨迹保留 `get_health` 同名错误和旧工具描述。用历史源码构建旧 MCP 和同版本服务重放，复现旧进程要求 `initialized` 的错误，重启同一入口后读回 `UP`。通用响应校验、作息字段兼容、服务明确拒绝、写入后断连、结果待核实和幂等恢复均有独立用例。若重启 Codex 并在原项目复查后仍报错，留存工具名、脱敏 HTTP 状态与响应体、MCP 注册入口和服务版本以继续隔离复验。 [票 02](02-diagnose-invalid-service-response.md) · [历史重放期望](../../../local/evals/expected/MCP-response-health-reload.snap) · [票 05](05-authorize-and-verify-goal-creation.md) · [票 07](07-recover-unverified-writes.md) |
| 11 Web 关联任务 | 通过。真实 Chromium 覆盖平铺清单、四种路线、取消和归档、共享、继承、任务详情跳转、空／加载／错误状态及移动端。联验对上同一批正式 ID、当前归属、父子关系、单向阻塞和进度。补充回归覆盖前置完成后的刷新、多项及取消和跨目标前置。 [票 03](03-flat-goal-task-list.md) · [票 06](06-show-task-blockers.md) · [联验期望](../../../local/evals/expected/goal-planning-journey.snap) |

### 评审复验（2026-11-25）

联验从用户可见的待确认方案表投影实际关系，在开启确认与授权轮前核对阶段顺序和直接前置、阶段退出条件的里程碑引用、里程碑所属阶段、根任务与继承归属、父任务及直接前置任务。反转阶段或任务依赖、改错里程碑或任务所属阶段、删去父任务的反例均被拒绝。授权轮仍用正常 `on-request` 审批，并独立比对拟写参数。真实 Codex、已打包服务与 Chromium 联验通过，正式 MCP 同一轮一次写入。私有证据位于 `/private/tmp/planloom-goal-planning-evidence.6KZ2oR/review/goal-planning-journey-KOrEEc/`，含首轮 `confirmed-plan.json` 和整条联验投影。

[关系门回归](../../../local/test/goal-planning-journey.test.mjs) · [联验快照](../../../local/evals/expected/goal-planning-journey.snap)
