# 11: 格式化、警告修复与门禁正式启用

**What to build:** 后端代码按阿里巴巴格式化配置统一格式：单行不超过 120 列，长调用与长签名按完整实参换行，Service 接口方法之间空行分隔，通配符导入改为显式导入。弃用 API 换成替代写法（`HttpStatus.UNPROCESSABLE_CONTENT`、`JsonNode.asString()`）；“可能为 null”的警告逐条确认，真实风险修代码，确定不为 null 的改写为编译器能识别的写法；`-Xlint:all` 与 p3c 报出的其余问题修复。最后把 Spotless check 与 p3c-pmd check 改为不通过即阻断 `verify`。

**Blocked by:** 02, 10

**Status:** resolved

- [x] `mvn verify` 在门禁阻断模式下通过，无 `-Xlint` 警告
- [x] 用 02 的 ECJ 命令复查，结果中只剩逐条说明了原因的条目，与基线的对比记录在本工单 `## Comments` 中
- [x] 后端全量测试通过，Contract Test 基线无差异

## Comments

2026-11-20 验收通过。

- Java 25 下运行 `mvn -B -Dstyle.color=never clean verify` 得到 `BUILD SUCCESS`。305 个 Maven Java 源文件通过 Spotless，p3c XML 无违规、解析错误或配置错误。p3c 2.1.1 会在旧规则的数据流分析中输出 `aktStatus is NULL: maximum Iterations exceeded`，并报告部分旧 XPath 属性弃用。唯一的规则豁免位于 `ExecutionContractTest.concurrentStarts`，旧 p3c 把 `Executors.newVirtualThreadPerTaskExecutor()` 识别为通用线程池工厂。保留虚拟线程与竞态测试语义。初始化后台任务继续串行执行，并命名工作线程 `planloom-setup` 以便定位日志。
- 在隔离目录实际执行三个反向用例。格式错误使 `spotless:check` 阻断 `verify`，格式化后未指定回滚类型的事务触发 p3c，恢复弃用的 `HttpStatus.UNPROCESSABLE_ENTITY` 使 javac 以 `warnings found and -Werror specified` 阻断编译。
- javac 主源码及测试均无源码警告。保留 `-Xlint:all` 与 `failOnWarning`，仅用 `-Xlint:-processing` 排除 `No processor claimed any of these annotations`。这些 Spring、MyBatis、Jackson、JUnit 等注解由框架在运行时读取，编译期间仍使用 Lombok。日志中的 Maven Compiler `compilerVersion` 参数弃用，以及 Lombok `Unsafe`、Byte Buddy 动态加载与 SQLite 原生访问提示，分别来自 Maven 插件或 JVM。
- 全部 306 个后端 Java 文件均不超过 120 列且没有通配符导入，含由打包版测试单独运行的 JDI 辅助源码。Service 方法间有空行，5 个 Controller 的 58 条业务映射源文件保持工单 09 的布局。
- Surefire 13/13 通过，其中 12 个 Contract Test。13 个测试用例和编译器解析后的 17 个内联 Expect 期望与工单 10 逐一一致，外部期望文件字节相同。工单 09 的 43 个打包版 HTTP 媒体类型回放用例逐条一致。打包版初始化、恢复和业务时钟三个运行时测试与已有期望一致。

### ECJ 对比

以工单 02 的两条原命令分别运行。使用 VS Code 扩展 `redhat.java 1.58.0` 自带的 ECJ `3.46.200.v20261008-1115`，两次均无错误。下表 INFO 与警告分开计数。

| 配置 | 02 警告 | 11 警告 | 11 INFO |
| --- | ---: | ---: | ---: |
| 共享配置 | 5,235 | 0 | 1 |
| `--include-unchecked-nulls` | 5,305 | 65 | 1 |

02 的 5,196 条生成源码警告已随生成目录移除。去除生成源码后原有的 33 条弃用、4 条潜在空指针、2 条未使用局部变量诊断均已清除。两种配置唯一的 INFO 位于 `BusinessException.java:21` 的 `@SuppressWarnings("serial")`。ECJ 的 `missingSerialVersion` 检查按工单 02 设置为忽略，报告该警告组未完全分析。此字段级标记用于 javac 的 `serial` 检查，保留进程内、按需生成 HTTP 错误详情的回调。

额外开启未检查空值转换后，65 条警告均为 `nullUncheckedConversion`。ECJ 无法从函数式接口描述符保证接收器或拆箱参数非空。下面列出报告中的每处调用，括号里的数字表示同一方法引用的参数诊断次数。共享编辑器仍保留对潜在空指针的检查。

- `AuditServiceImpl.java`（1 条）。流元素是 MyBatis 返回的实体，按行主键收集。`112 OperationRecord::getId`。
- `DayPlanItemLookupServiceImpl.java`（2 条）。流元素是 Mapper 返回的投影，按条目标识和标题建表。`48 DayPlanMapper.ItemTitle::id`、`48 DayPlanMapper.ItemTitle::title`。
- `DayPlanServiceImpl.java`（17 条）。Mapper、排程计算和请求校验提供已有条目、修订和分组列表。计数使用 `Map.merge`，合并函数只接收非空值。`205 Item::planItemId`、`205 Item::lifeTitle`、`215 Integer::sum`（2）、`387 ReplaceDraftItemDTO::activityTagId`、`765 Draft::getId`、`768 List::stream`、`770 Revision::draftId`、`803 PlanVersion::getId`、`808 List::stream`、`813 PlanVersion::getOperationId`、`1256 DayPlanMapper.DraftSnapshot::revisionId`、`1257 DayPlanMapper.DraftSnapshot::item`、`1313 Item::startAt`、`1429 Item::activityTagId`、`1493 PlanVersionItem::getPlanItemId`、`1497 DraftRevisionItem::getPlanItemId`。
- `ExecutionServiceImpl.java`（15 条）。执行记录、活动和冲突来源于查询返回的行或已构造的视图。变更列表只收集实际构造的条目。`171 PlanItemExecution::getPlanItemId`、`175 ExecutionSegment::getPlanItemId`、`214 UnplannedActivity::getId`、`218 ExecutionSegment::getUnplannedActivityId`、`220 UnplannedActivity::getActivityTagId`、`313 Change::changed`、`791 ExecutionSegment::getStartedAt`、`793 ExecutionSegment::getEndedAt`、`810 ExecutionSegment::getPlanItemId`、`812 ExecutionSegment::getUnplannedActivityId`、`816 UnplannedActivity::getId`、`816 UnplannedActivity::getName`、`831 SegmentConflict::startedAt`、`831 SegmentConflict::segmentId`、`942 Change::changed`。
- `ScheduleServiceImpl.java`（26 条）。Mapper 和已校验请求提供行、时段及分组列表。分钟数由基本类型计算后写入 `Map.merge`，合并及求和只处理非空值。`251 ScheduleException::getBusinessDate`、`254 List::stream`、`255 List::stream`、`283 List::stream`、`283 ScheduleExceptionSlot::getActivityTagId`、`313 ActivityTag::getId`、`319 ActivityTag::getId`、`623 ActivityTag::getId`、`679 WeekTemplateSlot::getActivityTagId`、`680 ScheduleExceptionSlot::getActivityTagId`、`696 Integer::sum`（2）、`722 ActivityTag::getId`、`912 WeekTemplateSlot::getActivityTagId`、`934 Integer::intValue`、`964 Integer::sum`（2）、`991 WeekTemplateSlotDTO::activityTagId`、`1001 WeekTemplateSlot::getWeekday`、`1001 WeekTemplateSlot::getStartTime`、`1021 ActivityTag::getId`、`1255 ExceptionSlotDTO::activityTagId`、`1329 WeekTemplateVersion::getId`、`1331 WeekTemplateSlot::getTemplateVersionId`、`1339 ScheduleException::getId`、`1341 ScheduleExceptionSlot::getScheduleExceptionId`。
- `ScheduleSlots.java`（2 条）。排序输入是解析流程构造的 `ResolvedSlot` 实例。`103 ResolvedSlot::start`、`103 ResolvedSlot::end`。
- `BusinessDayServiceImpl.java`（1 条）。调用方从已解析的业务日期及变更涉及日期构建查询键集合。`104 LocalDate::toString`。
- `DayPlanContractTest.java`（1 条）。并发响应通过 `List.of` 构造，列表元素均非空。`251 Reply::status`。

2026-11-20 审查复核。`server/lombok.config` 增补技术选型 Q23 约定的作用域和生成代码标记。修复 `UNPROCESSABLE_CONTENT` 与旧 422 枚举归并后产生的标题回归。执行服务原先已使用 `UNPROCESSABLE_CONTENT` 的 8 个分支保留「服务内部错误」，从旧枚举迁移的其他 422 链路继续使用「无法处理请求」。新增标题观测在修复前捕获到错误差异，修复后通过。Java 25 严格 `clean verify` 通过，13 个测试通过，p3c 无新增违规，306 个 Java 文件均不超过 120 列。迁移前 JAR 的 43 个 HTTP 媒体类型回放场景逐条一致。

两条 ECJ 命令复跑结果与前次统计一致。共享配置报 0 条警告和 1 条 INFO，另开启未检查空值转换时报 65 条该类警告和同一条 INFO。
