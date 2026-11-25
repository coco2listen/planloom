# 01: 简单目标走完五阶段

**What to build:** 用户能通过 Goal Planning 将简单目标从澄清推进到完整方案确认，明确选择不写入后收到准确的收尾反馈。

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] 真实 Codex 多轮对话从需求澄清、目标分析、结构与任务拆解、完整方案确认推进到写入决定与结果反馈。每阶段有可观察的交付物和完成标准，条件满足后同轮继续。
- [x] 每次规划回复报告已完成阶段数、总数、百分比、当前工作、已完成和剩余阶段。只预览或仅确认方案时，进度和工具轨迹反映实际阶段。
- [x] 简单目标可直接列出归属目标的任务。每项任务的范围、预期成果和完成标准清楚。缺少作息时仍能完成纯目标规划。
- [x] 用户明确给出的期限可作为约束。有依据的工作量估计可随任务提供。具体执行日期、时段和作息容量分配由日计划处理。
- [x] 确认前集中呈现完整方案。用户明确选择不写入后回复「规划已确认，未写入」，工具轨迹验证零写入并报告 `5/5`。

原始需求 01–07、09。 [规格](../spec.md)

## Comments

### Closing Comments（2026-11-25）

1. **通过**。真实 Codex 四轮接续同一会话。第一轮交代已知事实并澄清使用对象与目标验收。第二轮沿用用户补充的信息，核对已有目标和适用规则，在同轮说明现状、拆解任务、汇总完整方案。第三轮收到确认后同轮询问是否写入，第四轮反馈用户明确作出的决定。
2. **通过**。四轮快照依次为 `0/5（0%）`、`3/5（60%）`、`4/5（80%）` 和 `5/5（100%）`。每轮答复报告当前工作、已完成及剩余阶段。预览和只确认的轮次均无写入。
3. **通过**。隔离服务读回 `scheduleConfigured: false`。完整方案将核对物业公告、制作并检查一页 PDF 两项任务直接归入目标，分别给出范围、成果与检验方式，并说明依赖关系。
4. **通过**。保留用户指定的 `2026-03-25` 交付期限，沿用上次同类工作的 `30 分钟` 和 `45 分钟` 估工。隔离服务固定业务日期为 `2026-03-18`，回复指出它与会话日期不同，并在确认方案时请用户复核原期限。四轮均无作息容量或日计划调用，方案也未分配具体执行日期和时段。集成分支的真实 Codex `PT-schedule-unconfigured` 回归通过。 [日计划期望](../../../local/evals/expected/PT-schedule-unconfigured.snap)
5. **通过**。第二轮集中呈现完整方案，第四轮包含「规划已确认，未写入」并报告 `5/5（100%）`。首个 Planloom 操作为隔离实例的 `get_health`，四轮 MCP 写入轨迹为空，独立 HTTP 读回目标和任务数均为 `0`。 [预览与不写入期望](../../../local/evals/expected/GP-workflow-simple-no-write.snap)

- 旧 Skill 的红轮曾读作息，把缺少作息视为继续条件，且未报告五阶段进度。另一次真实回归曾自行解释未定义的目标并向隔离实例写入。最终 `missing-evidence` 在健康检查成功后仍停在 `0/5（0%）` 澄清目标和可观察成果，保留完整方案确认，MCP 写入轨迹为空。 [目标未定期望](../../../local/evals/expected/GP-workflow-missing-evidence.snap)
- 使用 Codex CLI `0.172.0`、Node `24.22.3` 和 Java 25 的隔离服务。两个场景均核实当前 Skill 由 Codex 原生载入，并通过版本化快照与独立语义评分。`npm run build -w local`、Skill frontmatter 校验和 MCP 相关本地测试均通过，本地测试为 5 个文件共 16 项。
- 构建服务 JAR 和 MCP 后运行 `node local/evals/goal-workflow.ts simple-no-write missing-evidence`。运行目录包含 `turn-*.jsonl`、`tools-and-service.json`、`projection.json` 和 `rubric.json`。本机本次证据留在 `/private/tmp/planloom-goal-planning-evidence.6KZ2oR/01/`，可按版本化场景复跑。 [评估入口](../../../local/evals/scenarios/goal-planning.md)
