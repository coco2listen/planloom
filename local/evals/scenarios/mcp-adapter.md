# MCP 定向验证、异常与隔离

所有 Codex 调用使用实际 stdio 进程和隔离安装，调用轨迹与读回保存在运行目录。除主动构造传输故障的代理外，业务请求发送到实际打包服务。隔离时钟和种子遵循 [种子与场景定稿](../../../.scratch/planloom-clarify/issues/53-mcp-eval-seed-data.md)。

| 入口（位于 `local/evals/`） | 世界与观察重点 | 快照 |
| --- | --- | --- |
| `run.ts` | 新建规划空间前后读取健康状态。可指定预检条件和主 Skill | `MCP-directed-get_health`、`PRE-*` |
| `plan-tools.ts` | 平日与例外、默认与 35/15、研究开关、草稿修订与执行计划意愿。使用完整或空白世界 | `MCP-directed-plan`、`MCP-directed-schedule-*` |
| `goal-tools.ts` | 创建目标组、依赖、里程碑与 202 变更；Web 读回确认 | `MCP-directed-goal-tools` |
| `tasks.ts` | 隔离空白空间创建两目标的共享任务，经 Web 记录一次历史投入，再核对生命周期和历史归属提议 | `MCP-directed-task-tools` |
| `rules.ts` | 完整世界维护规则和决策，区分即时写与待确认 | `MCP-directed-rule-tools` |
| `read-context.ts` | 完整世界读取复盘、复习轮次、统计及历史。逐例核对最终回答 | `MCP-directed-read-context`、`MCP-qa-01..10` |
| `adapter-errors.ts` | 隔离服务的业务拒绝和版本冲突，以及代理注入的丢失响应、重放和结果待核实 | `MCP-error-*` |
| `discovery.ts`、`context-cost.ts` | 从客户端原生状态查询工具发现。衡量大草稿和大任务结果的实际大小与会话开销 | `MCP-discovery`、`context-cost-*` |
| `resume.ts`、`world-check.ts`、`installed-journey.ts` | 验证会话续接、真实 API 种子与独立克隆，以及脚本安装与正常审批下的目标和首稿 | `resume-*`、`world-*`、`installed-journey` |

运行各入口需 Node 24、Java 25、Codex 0.169.0、已构建的 MCP 和后端 JAR。支持按入口选择场景。发布入口与正式客户端审批在独立目录联验。
