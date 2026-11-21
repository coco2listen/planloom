# 17: 变更历史核心与入口

Status: ready-for-agent
Blocked by: 06

## What to build

用户从任务、目标和规则页面打开某个对象的变更历史，看到每次操作发生的时间、真实渠道和内容变化。历史按对象白名单读取，使用操作发生时的关系，按 `occurredAt` 和操作 ID 降序分页，默认 50 条，最多 200 条。`total`、页面上的近期记录与完整查询使用同一口径。同一操作的多个来源合并为一条，按 `operationId` 去重。字段值的类型与 `HistoryField` 对齐，引用名称批量读取。不写变更历史的写入不产生条目。规划客户端经 MCP 读到相同的历史。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`listEntityHistory` 覆盖分页游标、默认 50 条和上限 200、非法 `entityType` 或 ID 被拒、`current` 只用于 `SCHEDULE_SETTING` 和 `REPETITION_SETTING`。同一操作的操作记录和字段修订只出现一次。S1 的执行补录、作废、恢复，以及 S2 的任务完成，分别读回对应的条目和渠道。
- [ ] 真实 HTTP + 打包 JAR（G5）：逐一核对 `HistoryField` 与 `FieldValueType` 的全部对应关系和序列化后的字段块。
- [ ] 真实 HTTP + 打包 JAR（G6）：`saveWeekTemplate`、`updateBusinessDaySettings` 和同版本的 `useExistingPlanningSpace` 写入后，读不到对应条目。其余已交付的写入都能映射到 `HistoryOperationType`。
- [ ] MockMvc + 真实 SQLite（G4、J11）：在真实数据量下采集历史分页的查询计划、索引使用和查询数量，验证无 N+1。根据 `pending_change.resolved_operation_id` 的实测结果决定是否加索引；需要加索引时，按正式迁移流程提交。
- [ ] 真实 HTTP 渠道矩阵：Web 和 MCP 返回相同的业务事实。
- [ ] Playwright + 打包 JAR：从任务、目标和规则页面打开历史、翻页并读回来源。任务详情侧栏补上画板中的「变更历史」卡片（当前缺少）。按 OpenPencil 画板比对历史浮层。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-17-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 22（渠道与内容部分）、25（历史部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) G2（同一操作多数据源不重复）、G4（历史部分）、G5、G6（S1 → S3 部分）、J11（历史）、J13（跨片历史聚合）、E3（历史读回）。
- [S3 spec](../spec.md) 实现决策「变更历史」「跨片交付」 · [统计与变更历史](../../planloom-clarify/issues/51-contract-stats-audit.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `listEntityHistory`。
