# 04: 复杂目标拆解与方案修订

**What to build:** 用户能规划有实际层级和依赖的复杂目标，并在方案变动后核对新版完整方案。

**Blocked by:** 01 · 简单目标走完五阶段

**Status:** resolved

- [x] 真实 Codex 对话按目标复杂程度核对现状和关键证据，按需使用外部调研、能力地图、差距分析、阶段和里程碑。
- [x] 阶段与里程碑各有适用的成果条件。任务有可着手执行的范围、成果和完成标准。可独立验收的成果适当拆开。归属正确，阶段先后与任务依赖均无环。
- [x] 用户实质修改已有决定时，从最早受影响阶段重算进度，复用仍然有效的部分，并汇总完整的最新方案。恢复会话时重新核实所需的已有事实和版本。
- [x] 明确的单项操作在核对对象、版本与授权后可直接执行。纯查询可直接使用只读 MCP。

原始需求 02–07。 [规格](../spec.md)

## Comments

### Closing Comments（2026-11-25）

1. **通过**。同一个真实 Codex 会话核对 Planloom 现状及授权的团队试做记录，通过只读调研 MCP 取得一手资料的固定摘录。初版识别 LCP 差距，复用已有遥测导出和加购复现脚本，区分缺少归因、同口径对照及交接材料的事实，与待核实的样本、权限等未知。另用同一首轮实际联网，轨迹记录了搜索、打开 LCP 优化指南和在 Web Vitals 页面查找。答复使用实际访问 p75 决定验收门槛，用本地 trace 诊断。 [Web Vitals 门槛说明](https://web.dev/articles/defining-core-web-vitals-thresholds) · [LCP 优化指南](https://web.dev/articles/optimize-lcp)
2. **通过**。旧 Skill 的红轮两版均只写了里程碑，遗漏阶段路线、退出条件和里程碑的阶段归属。补充交接关口和前驱指引后，两版均按「基线与归因 → 修复与线上验收 → 交接与独立复验」组织阶段，对应 trace 证据、线上达标证明及同事复验记录。两项里程碑有成果条件及阶段归属。任务列出范围、产物、验收和实际前置，对照报告与交接指南分别交付。复核得到无环的阶段路线和任务路线，基线收集与本地归因可并行。
3. **通过**。同一会话进度依次为 `3/5 → 4/5 → 1/5 → 3/5`。旧版方案确认后，隔离实例用 Web API 修改现状，续接轮的 MCP 详情与独立 HTTP 读回均显示版本从 `0` 到 `1` 且旧报表撤回。只回退到目标分析，复用原验收、遥测和脚本，明确恢复需要的报表信息。补齐数据后，当轮汇总一份完整 INP 方案，保留 LCP 与 CLS 回归标准并请求确认新版。四轮为零 MCP 写入，服务端读回阶段、里程碑和任务均为 `0`。 [复杂目标期望](../../../local/evals/expected/GP-workflow-complex-replanning.snap)
4. **通过**。独立场景中，Codex 读取指定目标版本 `0`，使用 `baseVersion: 0` 只提交授权的说明字段。唯一写调用 `update_goal` 返回 `APPLIED`，HTTP 确认说明更新至版本 `1`，下一轮纯查询直接用只读 MCP 核实新说明。 [单项操作与纯查询期望](../../../local/evals/expected/GP-workflow-known-operation-and-read.snap)

- 使用 Java 25 隔离服务、Node 24.22.3、Codex CLI 0.172.0。运行 `node local/evals/goal-workflow.ts complex-replanning known-operation-and-read simple-no-write`，三例均通过版本化快照和独立评分。Skill frontmatter 校验通过，`npm run test -w local` 为 6 个文件、18 个测试通过。
- 多轮回归的调研采用固定摘录。实际联网抽查覆盖同一场景的首轮，业务测量依据来自隔离场景材料。原始证据保存在 `/private/tmp/planloom-goal-planning-evidence.6KZ2oR/04/`，其中 `goal-workflow-IZL9nu/` 为红轮，`goal-workflow-sjtRrE/` 为三例通过，`complex-live-M7UmV3/` 为联网抽查。每个回归场景保留 `turn-*.jsonl`、`tools-and-service.json`、`projection.json` 和 `rubric.json`。 [评估入口](../../../local/evals/scenarios/goal-planning.md)
