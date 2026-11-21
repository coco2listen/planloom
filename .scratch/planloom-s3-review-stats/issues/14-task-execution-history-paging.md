# 14: 任务执行历史分页

Status: resolved
Blocked by: None (can start immediately)

## What to build

用户在长期任务的详情页按业务日期继续加载更早的执行历史，完整查看某一天的执行记录。历史按业务日期倒序排列，默认每页 14 日，最多 30 日。游标不透明且稳定，一日不拆到两页，翻页不重复也不跳过日期。任务详情的近期 7 日和累计投入沿用 S2 的实现，这一票用长期数据验证这两项读取和分页读取。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`listTaskExecutionHistory` 覆盖默认页大小、上限 30、越界参数被拒、跨页游标，以及同一日有多条事实，确认翻页不重复、不跳日。翻页过程中补录一条记录，后续翻页仍稳定。任务不存在返回 404。
- [x] MockMvc + 真实 SQLite（E5）：在有大量执行事实的长期任务上，采集 `getTaskDetail` 与 `listTaskExecutionHistory` 的响应体积、实际查询耗时、查询数量、索引使用和 N+1 证据，并记录观察结果。
- [x] 真实 HTTP 渠道矩阵：只接受 Web。
- [x] Playwright + 打包 JAR：从日计划跳到任务详情后，可以继续加载历史，加载过程与 OpenPencil 画板一致。
- [x] 设计与 API 对账记录在 `api-coverage/s3-14-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 15、16。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) E5（完整历史与性能；MCP 上下文交 S4）。
- [S3 spec](../spec.md) 实现决策「执行历史」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `listTaskExecutionHistory`。

## Comments

- **Verified** · JDK 25.0.4.1 下先构建 Web 再打包 JAR。真实 HTTP 的默认首 14 日、上限 30 日、继续 14 + 14 + 2 日依次读回 44 个唯一日期。11 月 3 日两条事实完整保留。翻页过程中在新日期补录，历史总量升为 45，原游标边界保持。越界 0/31、非法游标均为 400 `VALIDATION_FAILED`，未知任务为 404，MCP 合法 Bearer 为 403 `CHANNEL_FORBIDDEN`。详情最近 7 日、44 日期及本身累计 34,800 秒与夹具一致。见 `s3-task-execution-history.json`。
- **Verified** · E5，MockMvc 和真实 Flyway SQLite，20 个业务日 4,800 条有效时段，详情返回 7 日、累计 144,000 秒，历史分页完整返回 14 日、首日 240 个时段。JDK 25 打包测试中分别为 20 ms / 431,615 字节 / 33 条 SQL、25 ms / 857,323 字节 / 9 条 SQL。240 → 4,800 个时段时，两条入口都增加 0 条 SQL，始终各用 1 个连接。实查 `EXPLAIN QUERY PLAN` 命中 `ix_unplanned_activity_task` 和 `ix_execution_segment_started`。单机耗时为该次请求观测。见 `DayPlanContractTest#taskHistoryReadsLargeSamplesWithoutQueriesPerDateOrSegment`。
- **Verified** · Chromium 从日计划进入任务详情。加载时禁用按钮，失败后保留已有 7 日并提示重试，通过真实请求重试返回 21 日。1440×900、1366×768 横向溢出各为 0。加载额外日期的普通交互通过；严格视觉单列。完成 [四源对账](../../planloom-clarify/assets/api-coverage/s3-14-task-execution-history.md)。
- **自主决定** · 画板示例为已显示 4 / 6 日。按 S3 spec 和契约先显示最近 7 日，用正式画板中的计数加按钮布局。使用任务绑定的不透明日期游标，翻阅时补录最近日期不会移动旧游标。请求失败由用户主动用当前游标重试。历史页仅 Web；MCP 最近及累计的上下文成本由 S4 验。
- **Failed，视觉放行** · 严格开关下正式「加载更多」画板首屏为 1440×900 **44,623**、1366×768 **35,953** 像素，门槛 **7,000**。调整计数、加载与错误控件后仍有底页关系区及历史条目的字号、间距、内容差异。画板示例为 4 / 6 日，接口固定 7 个近期有事实的日期。保留严格预期及未勾选状态，后续由 [14 严格视觉复测](../visual-follow-ups/14-task-execution-history.md) 修复。
- **Verified** · 集成普通回归审阅了已有快照的两项行为变化。长期任务详情现在有继续加载的游标，期望只记录是否可翻页。加入复习和历史卡后，1366×768 的收起态侧栏会按真实长栏吸底，双视口滚动约束、边界和横向溢出检查均无违例。两个旧入口定向重跑 2/2。
- **Verified（评审复核）** · 打包 JAR 的 `getTaskDetail` 和 `listTaskExecutionHistory` 读回仅有有效达标的第 1 轮计划项，状态仍为 `NOT_STARTED`、实际时长仍为空。计划内和明确关联复习轮次的计划外承载记录均返回确认时刻。撤销后只有达标事实的计划项退出列表，原计划外活动仍存在且确认时刻为空。Chromium 在任务执行历史显示「第 1 轮 · 已达标」，机器可读时间与 HTTP 一致。见 `s3-undo-review-pass.json`。
