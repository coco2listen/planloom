# 19: 联验 S2 并对账验收清单

Status: ready-for-agent
Blocked by: 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 18

## What to build

从新的隔离规划空间出发，在同一个打包 JAR 中跑通 S2 的主链路：规划客户端经 MCP 提交目标路线与任务，用户在 Web 审核待确认变更，把可排程任务放进日计划并发布，执行后确认任务完成并开启复习序列，再在规则页读到当日有效规则与决策。汇合前序票的验收证据，使 S2 交付的场景与跨片联验位置都可以追溯。

## 验收条件

- [x] Playwright + 打包 JAR：从独立 `PLANLOOM_HOME` 启动 JAR，核对 PID 与规划空间。经真实 HTTP 使用 MCP Bearer 调用 `createGoal`（含任务）与 `switchPhase`，作为数据准备步骤；随后在浏览器中确认阶段切换、把任务排进次日草稿并发布，用隔离业务时钟推进到该日，计时后组合完成任务，读回复习序列、目标进度与导航计数。用同一个用例记录完整路径。
- [x] 真实 HTTP 渠道矩阵收口：汇总本片全部新增 operation 的认证与渠道矩阵，补齐各票遗漏的组合。工具输入 schema 的限制交 S4。
- [x] 真实 Spring 容器（E4）：打包服务启动时 Bean 依赖图无环。在打包服务中复核待确认变更确认、任务完成开启序列、撤销完成与组合完成的事务结果。完整 Bean 图交 S5。
- [ ] 浏览器视觉与交互：按 S1 标定的环境与容差，比对目标、任务、规则页及含 `TASK` 的日计划与草稿的同状态画板，两个视口各保存横向溢出 `0` 的快照。审阅期望快照的变化、最终集成 diff 与工程结构。
- [x] 验收对账：按[实现阶段验收清单](../../planloom-clarify/assets/implementation-acceptance.md)逐项登记主入口、结果与证据，S2 范围内的每项标记 Verified、Failed 或 Unverified，并附具体结果或缺口。DDL 与 SQL 探针的结果只作参考。

## 验收追踪

| 清单 | S2 主证据所在票 |
|---|---|
| C2 | 09 |
| C3 | 11 |
| D1–D4 | 13 |
| D5、D7、D10 | 05 |
| D6、D8 | 06 |
| D9 | 16 |
| E1 | 14 |
| E3 | 11（序列作废）、12（证明失效） |
| E4 | 05、11 提供进程内回滚证据，本票验证真实容器 |
| E5 | 09 |
| F6 | 10 |
| F7 | 11 |
| G2 | 14（三个目标只计一次）、16（规则 `CURRENT`）、18（删除后的隐私） |
| I1 | 01、03、17（图约束），05（待确认变更），07、08（`TASK` 排程），04、06（状态转换），14、15（归属），18（删除） |
| I2 | 01、03、17 |

- S3 接续复习达标、`REVIEW` 计划项、完整执行历史分页、跨片历史与统计；S4 接续 MCP 工具暴露与真实 Codex；S5 接续目标与任务的永久删除、快照和全量容器。
- [S2 spec](../spec.md) · [切片决定](../../planloom-clarify/issues/22-afk-rules-and-slices.md#answer) · [OpenAPI](../../../docs/contracts/openapi.yaml) · [页面布局与滚动](../../../docs/design/frontend/page-layout.md)

## Comments

- 同一隔离打包 JAR 的全链路使用 [Playwright](../../../web/tests/s2-journey.spec.ts) 与 [期望快照](../../../web/tests/expected/s2-packaged-journey.json)。Web HTTP 设置完整周模板，MCP 依契约创建空草稿；用户经浏览器加入任务、发布、开始计时和组合完成。规则的当日筛选使用合同参数 `date`，浏览器另验证临时规则分组和已确认决策结论。
- 79 项新增及扩展 operation 采用独立手写清单进行真实请求防护与两渠道探针。合法凭据通过初始化前的渠道层后命中 `NOT_INITIALIZED`，业务成功及字段隔离使用各票的已初始化打包服务快照。受控回滚继续用正式 Spring 容器、Flyway 和 SQLite；真实 JAR 回读事务业务结果，完整产品 Bean 图归 S5。
- [验收对账](../verification.md)记录严格视觉实测、已通过的子场景和混合 `REVIEW` 所需后续入口。视觉验收仍有 Failed 和 Unverified，本票保持待完成。验收阈值和视觉预期保留。
