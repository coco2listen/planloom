# MCP 定向验证、异常与隔离

Codex 调用与直接工具调用都使用实际 stdio 进程，调用轨迹或结果投影与读回保存在运行目录。除主动构造传输故障的代理外，业务请求发送到实际打包服务。隔离时钟和种子遵循 [种子与场景定稿](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/53-mcp-eval-seed-data.md)。

| 入口（位于 `local/evals/`） | 世界与观察重点 | 快照 |
| --- | --- | --- |
| `run.ts` | 新建规划空间前后读取健康状态。可指定预检条件和主 Skill | `MCP-directed-get_health`、`PRE-*` |
| `plan-tools.ts` | 平日与例外、默认与 35/15、研究开关、正式首版与执行计划意愿。使用完整或空白世界 | `MCP-directed-plan`、`MCP-directed-schedule-*` |
| `goal-tools.ts` | 创建目标组、依赖、里程碑与 202 变更；Web 读回确认 | `MCP-directed-goal-tools` |
| `tasks.ts` | 隔离空白空间创建两目标的共享任务，经 Web 记录一次历史投入，再核对生命周期和历史归属提议 | `MCP-directed-task-tools` |
| `rules.ts` | 完整世界维护规则和决策，区分即时写与待确认 | `MCP-directed-rule-tools` |
| `read-context.ts` | 完整世界读取复盘、复习轮次、统计及历史。逐例核对最终回答 | `MCP-directed-read-context`、`MCP-qa-01..10` |
| `adapter-errors.ts` | 隔离服务的参数、认证和版本冲突等明确拒绝 | `MCP-error-*` |
| `service-response.ts` | 真实 MCP stdio 与隔离服务的三种响应异常，以及升级后保留旧进程和重启后的健康结果 | `MCP-response-*` |
| `discovery.ts`、`context-cost.ts` | 从客户端原生状态查询工具发现。衡量大任务结果的实际大小与会话开销 | `MCP-discovery`、`context-cost-*` |
| `resume.ts`、`world-check.ts`、`installed-journey.ts` | 验证会话续接、真实 API 种子与独立克隆，以及源码 MCP 与正常审批下的目标和正式首版 | `resume-*`、`world-*`、`installed-journey` |

运行各入口需 Node 24、Java 25、Codex 0.169.0、已构建的 MCP 和后端 JAR。支持按入口选择场景。发布入口与正式客户端审批在独立目录联验。

从仓库根目录运行 `node local/evals/service-response.ts known-failures` 验证通用读取失败、旧版作息字段缺失与写入结果待核实。此入口直接使用 MCP stdio，Java 服务独立读回，无需 Codex 凭据。`health-reload` 另外需要将 `PLANLOOM_EVAL_LEGACY_MCP` 指向 `898a70ad^` 构建的 `local/dist/planloom-mcp.js`，在隔离目录用同一入口模拟产品升级。历史重放的命令和证据见 [目标规划工单 02](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/goal-planning-and-goal-detail/issues/02-diagnose-invalid-service-response.md#comments)。

# 明日方案的历史评估

`node local/evals/plan-tomorrow.ts` 保留只读预览、未配置作息、事实查询、Web 导航和非规划请求的独立场景。

依赖候选保存、比较和 Web 发布的场景实跑器及快照已随 [#50](https://github.com/coco2listen/planloom/issues/50) 退役。历史评估可从 `2e12ff37` 查阅。适用于正式计划的对话场景保留在 [Plan Tomorrow 场景定义](../../../skills/plan-tomorrow/evals/evals.json)，供按正式入口组织后续评估。
