# 06: 目标、阶段与里程碑工具

Status: resolved
Blocked by: 03, 04

## What to build

Codex 可以通过 MCP 读取目标列表与详情，新建目标，修改、暂停、恢复、取消目标，提议重大路线变更，并维护阶段与里程碑。一次 `create_goal` 可以用 `clientRef` 建立同次新建对象（阶段、里程碑、近期任务）之间的引用。需要审核的变更返回 202 与 Web 审核位置。

工具：`list_goals`、`get_goal_detail`、`create_goal`、`update_goal`、`pause_goal`、`resume_goal`、`cancel_goal`、`change_goal_route`、`create_phase`、`update_phase`、`switch_phase`、`create_milestone`、`update_milestone`、`pause_milestone`、`resume_milestone`、`cancel_milestone`。

## 验收条件

- [x] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据，写入区分 `APPLIED` 与 `PENDING_CHANGE`，需要时使用状态叠加满足前置条件。
- [x] `create_goal` 用 `clientRef` 一次建立整组结构，读回引用关系一致。
- [x] 提议类工具 schema 只暴露适用的 `aiNote`、`supersedesPendingChangeId`，不含 `previewBasis`。`tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 12、13。验收清单 A6、J24。
- [S4 spec](../spec.md) 实现决策「MCP 接入」「Goal Planning」、测试表「工具发现与定向调用」。

## Comments

### 自主决定与验收

- 注册 16 个目标、阶段和里程碑工具，复用 04 的幂等与 HTTP 状态适配。手写 Zod 4 响应 schema 按 200、201、202 校验并保留新增字段。首次实测发现新目标的 `statusChangedAt` 为 `null`，修正了适配 schema，契约 1.2.0 已明确允许该值。
- [工具发现快照](../../../local/src/tools-list.snap) 通过实际 stdio `tools/list` 获取。逐项对照 16 个 `x-mcp-tool` 操作，原有 11 个 schema 内容相同。目标、阶段和里程碑的提议工具只暴露适用的 `aiNote` 和 `supersedesPendingChangeId`，未知字段会被拒绝；`update_milestone` 仅在延期时接受提议元数据。
- 定向评估为每次运行初始化一个空白规划空间，使用独立 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 和 Java 25 服务。批量创建通过目标详情和任务详情读回前驱、退出条件、里程碑归属、子任务及依赖。服务每个主目标仅允许一条待确认变更，因此路线提议、阶段切换及暂停依次用 `supersedesPendingChangeId` 取代。里程碑暂停取代刚创建的延期提议。评估用 Web API 确认暂停和恢复作为状态叠加，并读回未确认的取消提议。
- 运行 `npm run build -w @planloom/local` 后，用 Node 24 执行 `node local/evals/goal-tools.ts`。可通过 `PLANLOOM_TEST_JAR`、`PLANLOOM_EVAL_AUTH_FILE` 和 `PLANLOOM_EVAL_CODEX` 指定隔离评估使用的 JAR、授权凭据及 Codex CLI。原始 JSONL、服务日志和快照投影会保存到本次运行私有的 `local/evals/.runs/` 子目录。
- Codex CLI 0.169.0 经实际 stdio MCP 成功完成 5 轮、18 次调用，覆盖 16 个工具。三类提议被取代，四次 Web 确认应用，最终两个取消提议仍为 `PENDING`。投影与[评估快照](../../../local/evals/expected/MCP-directed-goal-tools.snap)一致。独立服务 HTTP 核验也记录了正常读写 200/201 与提议 202。 `npm run test -w @planloom/local` 的 9 项测试和评估 TypeScript 类型检查通过。
