# 后端逐项修复与验收

这里的测试均运行于隔离工作区或隔离 SQLite。后端整体回归使用 JDK 25 和 Maven。根 `scripts/verify.sh` 的 Java 测试阶段通过 80 项，含新增的 `LaunchConfigurationTest` 两项故障注入。F-011 和 F-099 的原始记录均落在 Web，见 Web 验收表。

| 编号 | 优先级 | 去向 | 改动位置与验收证据 |
| --- | --- | --- | --- |
| F-004 | <a id="f-004"></a>P2 | 修复，迁移验收通过 | `V12__schedule_exception_slot_revision.sql` 建立复合外键并迁移原记录。 `ExecutionMigrationTest` 从 V11 升级，快照核对已存在时段保留、有效版本写入成功、未知版本写入失败、已引用修订无法删除及 `foreign_key_check` 无残留。若旧库已有孤立时段，复制阶段的外键拒绝会让迁移回滚并保留源数据。 |
| F-007 | <a id="f-007"></a>P2 | 修复，故障注入通过 | `LaunchConfiguration.awaitRuntimeLock` 在握手失败后销毁子进程并关闭写管道，保留原异常和清理异常。`LaunchConfigurationTest` 注入无效握手与关闭异常，快照记录销毁和关闭两步均发生。 |
| F-009 | <a id="f-009"></a>P2 | 修复，事务和规模检查通过 | `TaskGraphMapper.xml` 的父路径只检查新依赖两端、实际受父变更影响的依赖以及变更的父节点。真实 SQLite 对无关的 10、500 节点链观察到非自指中间路径从 45、124,750 降到 0、0，合法请求仍接受。用固定随机种子在有效初始图上执行 6,000 次基线对照，2,239 次接受、3,761 次拒绝，所有决定和首个错误的关系类型一致。`TaskTransactionTest` 的写事务和并发拒绝快照通过。 |
| F-010 | <a id="f-010"></a>P2 | 修复，HTTP 验收通过 | `GlobalExceptionHandler`、`ProblemCode` 与 OpenAPI 统一保留 MVC 405、415 和协议响应头。`WelcomeContractTest` 经实际请求过滤器观察到 `405 application/problem+json METHOD_NOT_ALLOWED Allow=GET` 与 `415 application/problem+json UNSUPPORTED_MEDIA_TYPE Accept=application/json`。 |
| F-024 | <a id="f-024"></a>P3 | 修复，编译通过 | 按 `record-map.json` 对照 124 条记录对应的 15 个 Java 文件和 63 处独立导入，逐处核对当前引用后删除。JDK 25 的 Maven 编译使用 `-Werror`，后端测试通过。 |
| F-025 | <a id="f-025"></a>P3 | 修复，事务回归通过 | 目标、阶段和里程碑三个归属投影迁入 `GoalAttributionService`，`GoalAttributionMapper` 和三个任务调用方使用它们。`TaskTransactionTest` 的目标任务聚合、归属移动与事务回滚快照通过。 |
| F-026 | <a id="f-026"></a>P3 | 修复，事务回归通过 | `PhaseSwitchExecutor` 拥有统一阻断优先级和批量证据读取，`PendingChangeServiceImpl` 使用 `PendingChangeExecutor.displayBlocks` 的类型化投影。`GoalTransactionTest` 的待确认创建、审核及回滚快照通过。精确的阶段切换业务回归由现有 `pending-change-http.spec.ts`、`pending-change-browser.spec.ts` 和 `outcome-evidence-http.spec.ts` 覆盖。 |
| F-027 | <a id="f-027"></a>P3 | 修复，事务回归通过 | `TaskRouteAttributionService` 提供按阶段和里程碑索引的任务引用，`RouteDeletionServiceImpl` 消费业务接口。保留批量读取、标识顺序与引用投影。`GoalTransactionTest` 的阶段删除、回滚、重试与历史快照通过。 |
| F-028 | <a id="f-028"></a>P3 | 修复，HTTP 验收通过 | `PendingChangeController` 为缺失配对值和异常状态列表分别提供字段详情。`WelcomeContractTest` 以 `targetType=GOAL` 调用两个公开列表，均观察到 `400 VALIDATION_FAILED targetId`。 |
| F-029 | <a id="f-029"></a>P3 | 修复，说明已核对 | `ExecutionController` 和 OpenAPI 对齐 Q8 中两条 MCP 专属处置意愿入口。核对两个实际处理器都标注 `mcpOnly = true`。设计覆盖记录在 `quality-report-mvc-errors.md`。 |
| F-030 | <a id="f-030"></a>P3 | 修复，编译与日计划回归通过 | `DayPlanIds` 聚合日计划控制器和服务的 ID 解析。两个调用方共用相同的溢出状态码、错误码与消息。`DayPlanContractTest` 通过。 |
| F-031 | <a id="f-031"></a>P3 | 修复，目标和任务回归通过 | `ListQueryParameters` 归并两个 Controller 的标量、日期、枚举和字段错误逻辑。两类查询仍各自持有排序默认值、标识和任务布尔三态。`GoalTransactionTest` 与 `TaskTransactionTest` 通过。 |
| F-032 | <a id="f-032"></a>P3 | 修复，契约说明与回归一致 | `DayPlanService.replaceDraft`、`publish` 写明仅生活或空闲冲突可保存与发布前必须解决。`DayPlanContractTest` 的排程、冲突、发布快照通过。 |
| F-033 | <a id="f-033"></a>P3 | 修复，契约说明已核对 | `DayPlanService` 的四个结果方法明确只有幂等键不存在才返回空。核对实际调用委托 `AuditService.replay`，已使用键的渠道、目标或请求不匹配返回 `IDEMPOTENCY_KEY_REUSED`。日计划回归通过。 |
| F-034 | <a id="f-034"></a>P3 | 修复，证据业务回归通过 | `GoalMapper.EvidenceTaskRow` 直接映射 `TaskStatus`，`OutcomeEvidenceReadService` 使用 `COMPLETED` 常量。`GoalTransactionTest` 的证据读写事务回归通过。 |
| F-035 | <a id="f-035"></a>P3 | 修复，冲突序列回归通过 | `SegmentConflict` 直接使用执行领域的 `SegmentState`、`SegmentOwnerType`，执行服务传入枚举实例。`ExecutionContractTest` 的重叠冲突、计时和恢复快照通过。 |
| F-036 | <a id="f-036"></a>P3 | 修复，HTTP 验收通过 | `GlobalExceptionHandler` 从方法参数校验、约束路径及缺失参数识别字段。`WelcomeContractTest` 对相同历史入口分别传入 `no` 和 `201`，均观察到 `400 VALIDATION_FAILED limit`。 |
| F-037 | <a id="f-037"></a>P3 | 修复，注入故障日志已观察 | `GlobalExceptionHandler` 日志包含 HTTP 方法、路由模板、异常类、根异常类和代码位置。`DayPlanContractTest` 注入发布 SQLite 失败时观察到 `POST`、`/api/drafts/{draftId}/publish`、`UncategorizedSQLException`、`SQLiteException` 和 JDBC 代码位置。客户端错误与回滚快照通过。 |
| F-038 | <a id="f-038"></a>P3 | 修复，编译与执行回归通过 | `ExecutionWriteOperation` 将 11 个原写入标识、作用范围及 DTO 类型绑定。实际写入和结果核实共用这一组常量，原幂等指纹名称保留。`ExecutionContractTest` 通过，既有 `execution-in-progress.spec.ts` 含已提交、未提交和请求错配快照。 |
| F-039 | <a id="f-039"></a>P3 | 修复，删除事务回归通过 | `AuditService.requireCurrentPreview` 统一目标、任务确认的过期检查。保留幂等、版本、预览和可删除性检查的原顺序。`GoalTransactionTest` 的目标及任务删除回滚和重试快照通过。 |
| F-040 | <a id="f-040"></a>P3 | 修复，目标回归通过 | `GoalService.milestone` 聚合里程碑读视图，生命周期、成果证明和目标编辑共用该入口并各自传入原调用渠道。`GoalTransactionTest` 通过。 |
| F-041 | <a id="f-041"></a>P3 | 修复，审计回归通过 | `AuditService.initialRevision` 统一有值初始字段的版本 0 修订。两类目标路线写入复用原字段名和空值规则。目标创建、追加、历史及回滚的 `GoalTransactionTest` 快照通过。 |
| F-042 | <a id="f-042"></a>P3 | 修复，渠道业务回归通过 | `MajorActionFields` 聚合目标生命周期和任务历史归属更正的字段校验，两端显式传入 DTO 字段。目标及任务事务套件通过，保留各 DTO 自身的 JSON null 约束。 |
| F-043 | <a id="f-043"></a>P3 | 修复，环路及写锁回归通过 | `PhaseGraphService.cycleError` 是阶段增量与整图路线上共用的错误构造，保留两种查询与事务入口。`GoalTransactionTest` 通过，包括竞争写入在第二条边会成环时拒绝。 |
| F-044 | <a id="f-044"></a>P3 | 修复，执行读回归通过 | `QuickFeedbackConverter` 为执行、任务历史统一投影。任务历史查询继续只选择有效反馈。`ExecutionContractTest` 快捷反馈写入及删除、`TaskTransactionTest` 任务执行聚合回归通过。 |
| F-045 | <a id="f-045"></a>P3 | 修复，实际控制器回归通过 | `RecordIds.recordId` 归并执行与两个删除控制器的记录标识失败映射，保留 `id` 字段和原文。`ExecutionContractTest`、`GoalTransactionTest` 通过。 |
| F-091 | <a id="f-091"></a>P3 | 修复，并发回归通过 | `GoalTransactionTest` 等待确认第一请求已持有 SQLite `IMMEDIATE` 写锁，随后等待第二连接的 busy handler。`SqlObservation` 以 Mapper 语句标识区分阶段图校验，快照保持同一事务连接、单次锁碰撞和最终路线关系。 |
| F-092 | <a id="f-092"></a>P3 | 修复，作息回归通过 | 从 `ScheduleContractTest` 移除没有调用者的 `confirmBoundary`；17 项作息测试通过。 |
| F-100 | <a id="f-100"></a>P2 | 已有修复验收通过 | 保留原 `BaseVersionDeserializer`、DTO 注解和浏览器预览版本快照。本轮 `WelcomeContractTest` 验证真实确认写入对 `0.5` 返回 `400 MALFORMED_REQUEST`，复用同一幂等键按版本 `0` 重试返回 `200 SUCCESS` 并首次推进到版本 1。 |
| F-104 | <a id="f-104"></a>P3 | 修复，超时故障注入通过 | `LaunchConfiguration.awaitCommand` 在外部命令超时处记录固定可执行文件名、动作和限时。`LaunchConfigurationTest` 观察到 `launchctl`、`print-disabled`、2 秒与 `TimeoutException`。读与写的命令共用此边界。 |
| F-105 | <a id="f-105"></a>P3 | 修复，搬迁入口验收通过 | `PlanningSpaceServiceImpl.scheduleRelocation` 将无法读取源库身份转换为含原位置排查建议的稳定详情，同时在本机日志记录原因类型。`PlanningSpaceStartupTest` 临时移走隔离库，经真实入口观察 `422 PLANNING_SPACE_LOCATION_INVALID`，目标目录未创建且无待处理搬迁。 |

首轮全量浏览器回归中，`history-business-sources.spec.ts` 两例仍定位旧任务历史卡片。测试已转到当前「更多任务信息 → 变更历史」内联入口，保留操作来源、删除隐私和占位文案快照，并在 1440 × 900 与 1366 × 768 两种视口核对占位可见和横向溢出为 0。旧卡片截图比较已移除，现有业务快照无需更新。使用实际打包 JAR 与 JDK 25 定向运行 Playwright，`--update-snapshots=none` 下两例均通过，耗时 21 秒。

F-004 的实际发行迁移也由启动恢复快照核对。新建、从 V6 升级及两种引导路径的 SQLite 迁移历史均包含 V12。完整观察结果与原快照仅有这四个迁移版本字段不同，复核后同步了预期文件 `server/src/test/runtime/workspace-startup.expected.json`。
