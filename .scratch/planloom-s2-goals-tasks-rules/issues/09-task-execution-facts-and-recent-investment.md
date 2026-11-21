# 09: 记录任务执行事实并在任务详情查看近期投入

Status: ready-for-agent
Blocked by: 08

## What to build

本票修改 S1 已有的 `execution` 模块。用户可以对 `TASK` 计划项计时、补录和快捷反馈，也可以把计划外活动关联到任务。任务是否已开始由以下事实派生：任务自身及后代的有效执行时段、关联计划外活动的有效时段、相关计划项处于进行中或已完成的执行状态。任务详情区分本身累计、含子任务累计、近期执行记录与估计进度：`getTaskDetail` 返回最近 7 个有执行记录的业务日期，以及基于全部有效记录的摘要。

## 验收条件

- [x] 真实 HTTP + 打包 JAR（C2）：在 `TASK` 计划项上做互斥的快捷反馈切换，被替换记录的版本已变化或已作废时，整笔事务回滚，并读回原有反馈。
- [x] 真实 HTTP + 打包 JAR：对子任务计时、为关联任务的计划外活动补录并作废其中一段，读回父任务与子任务的开始情况，以及 `listTasks` 开始情况筛选的结果变化。
- [x] 真实 HTTP + 打包 JAR（E5）：用隔离业务时钟构造超过 7 个有执行记录的业务日期，`getTaskDetail` 只返回最近 7 天的记录。摘要按全部有效记录计算，且区分本身累计与含子任务累计。记录响应的字节量与形状，完整历史分页交 S3。
- [x] MockMvc + 正式 Flyway + 真实 SQLite：任务详情的投入聚合在同一只读快照内完成，执行记录增多时查询次数不变。
- [ ] Playwright + 打包 JAR：在任务详情查看本身累计、含子任务累计、近期执行记录与估计进度，按同状态同数据的画板比对。

## 验收追踪

- 用户故事 20。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) C2（`TASK` 部分）、E5（`getTaskDetail` 近期聚合）。
- [S2 spec](../spec.md) 实现决定 4、8、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `execution`、`task` · [S1 计时票](../../planloom-s1-core-loop/issues/11-timer-lifecycle.md) · [S1 补录票](../../planloom-s1-core-loop/issues/12-backfill-and-correct-execution.md)。
- 11 交付组合完成，14 交付执行时段的归属物化。


## Comments

- 开始状态沿用 04 的任务树聚合，计划项状态与有效时段只在事实读回时派生。估计进度、备注和快捷反馈不会将任务标为已开始。任务本身无有效结束时段时累计为 `null`。
- `CurrentItem` 提供正式计划当前版本的 `kind` 和稳定 `taskId`。任务名称按该引用取当前名称，与 `DayPlanItemVO.title` 的 OpenAPI 口径一致。生活标题继续从历史快照读取。没有新增迁移。
- 11 可复用计划项身份及既有执行状态事务、全局计时读取；14 的执行时段新增统一经过 `insertSegment`，开始时刻更正经过 `updateSegment`。保留 S3 历史分页、复习标记和处置意愿写入。
- [画板与验收对账](../../planloom-clarify/assets/api-coverage/s2-09-task-execution.md)。同状态同数据的功能及零横向溢出已验证，双视口严格整页像素门禁仍超限，保留原门槛。
- 对齐默认详情的页头、字段行、关系行、执行历史、投入和归属间距，并恢复「确认任务完成」次按钮的文字对比度。合入 15 后，打包 JAR 的 14 项相关 Playwright 用例通过，两种视口横向溢出均为 0。严格比较从合入 11 后的 56,849／46,118 像素降至 20,579／13,653 像素（1440×900／1366×768），仍高于 7,000 像素门槛。保留本项验收待办。
