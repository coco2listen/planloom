# 09: 记录任务执行事实并在任务详情查看近期投入

Status: ready-for-agent
Blocked by: 08

## What to build

本票修改 S1 已有的 `execution` 模块。用户可以对 `TASK` 计划项计时、补录和快捷反馈，也可以把计划外活动关联到任务。任务是否已开始由以下事实派生：任务自身及后代的有效执行时段、关联计划外活动的有效时段、相关计划项处于进行中或已完成的执行状态。任务详情区分本身累计、含子任务累计、近期执行记录与估计进度：`getTaskDetail` 返回最近 7 个有执行记录的业务日期，以及基于全部有效记录的摘要。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR（C2）：在 `TASK` 计划项上做互斥的快捷反馈切换，被替换记录的版本已变化或已作废时，整笔事务回滚，并读回原有反馈。
- [ ] 真实 HTTP + 打包 JAR：对子任务计时、为关联任务的计划外活动补录并作废其中一段，读回父任务与子任务的开始情况，以及 `listTasks` 开始情况筛选的结果变化。
- [ ] 真实 HTTP + 打包 JAR（E5）：用隔离业务时钟构造超过 7 个有执行记录的业务日期，`getTaskDetail` 只返回最近 7 天的记录。摘要按全部有效记录计算，且区分本身累计与含子任务累计。记录响应的字节量与形状，完整历史分页交 S3。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：任务详情的投入聚合在同一只读快照内完成，执行记录增多时查询次数不变。
- [ ] Playwright + 打包 JAR：在任务详情查看本身累计、含子任务累计、近期执行记录与估计进度，按同状态同数据的画板比对。

## 验收追踪

- 用户故事 20。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) C2（`TASK` 部分）、E5（`getTaskDetail` 近期聚合）。
- [S2 spec](../spec.md) 实现决定 4、8、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `execution`、`task` · [S1 计时票](../../planloom-s1-core-loop/issues/11-timer-lifecycle.md) · [S1 补录票](../../planloom-s1-core-loop/issues/12-backfill-and-correct-execution.md)。
- 11 交付组合完成，14 交付执行时段的归属物化。
