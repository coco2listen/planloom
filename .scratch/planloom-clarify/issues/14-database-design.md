# 14: 数据库设计

Type: grilling
Status: resolved
Blocked by: 02, 03, 04, 05, 06, 07, 13

## Question

用 database-schema-designer 设计实体、关系、表结构与 ER 图，落在 docs/design/database/schema.md。必须覆盖版本号与幂等键、跨午夜计划项按开始日期归属、未记录与零的区分、历史版本不可追溯覆盖、操作来源追溯（F86）。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q3、Q5、Q8、Q10、Q12、Q13、Q16：需覆盖待确认变更（状态 `pending`/`applied`/`rejected`/`invalidated`/`superseded`、目标版本绑定、每个主目标对象最多一条 `pending`、失效原因、拒绝理由、确认渠道与方式）、随草稿及正式计划版本保存的 AI 取舍理由、初始化步骤状态。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q1、Q2、Q4–Q7、Q9–Q11：显式保存业务日期、IANA 时区与必要的时间信息；草稿状态（活动、`published`、`rejected`，过期为派生）与每日期最多一份活动草稿；草稿修订历史与稳定计划项标识；草稿与首个正式计划版本的关联；计划层逐次保存的版本（变更字段、前后值、时间、来源）与执行层分离；日界与业务时区的配置生效历史。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q5–Q7、Q13、Q16、Q19、Q20、Q22、Q24：计划项四态执行状态；执行时段（属于一个计划项或一条计划外活动、开始时刻属于该业务日期、前闭后开、所有有效时段不重叠、同一时刻最多一个运行中计时，由事务与持久化层约束保证）；执行事实修订记录与作废；永久删除须清除修订历史中的原始内容，只留无内容元数据；计划外活动（可关联一个任务）；估计进度、执行位置、问题；快捷反馈（每种最多一条有效记录）；按计划项保留历史的处置意愿；复盘首次确认时间；统计聚合区分计划预计、计划内、计划外与总投入，按执行时段去重、按开始业务日期归属。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q1–Q5、Q9、Q13、Q14：目标、阶段、里程碑、任务状态枚举与归档标记；阶段先后关系（允许并行）、父子关系、任务依赖均须无环，依赖不得指向自己、祖先或后代；里程碑直接属于目标、可选归入同目标的一个阶段；任务归属多对多（每个目标最多一条，可指定阶段和/或里程碑且须一致），子任务继承根任务归属；投入按执行时段发生时的归属统计，支持经确认的历史归属更正并保留审计（[ADR 0002](../../../docs/adr/0002-task-goal-attribution.md)）；成果条件与逐条成果证明（文字、链接、本地路径、已完成任务引用，可标记失效与达成后修改）；目标、阶段、里程碑、任务的字段修订历史；永久删除的关联检查与删除在同一事务中完成。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q16、Q17、Q20：历史归属更正按业务日期区间与「原目标 → 新目标」记录，不改执行时段；取消前驱阶段时须保存用户确认的「跳过」以便后继判定进入；删除目标时内部结构删除与任务归属解除同一事务。
- 来自 [作息、规则与复习](06-schedule-rules-review.md) Q1、Q3、Q14、Q16–Q18、Q26：作息含周模板（七天）、整日作息例外、「未配置」状态、全局专注与休息时长、生效历史；时段按本地时刻定义，按业务日切分后须连续、无重叠、无缺口；活动标签有稳定标识、任务类/生活类属性不随改名变化、已使用只能停用；生活类标签的「纳入计划与记录」开关与不关联任务的生活计划项。Q5、Q26：规则适用范围为目标集合 × 业务日期区间（均可空），目标删除时移除并在集合变空时停用，同一事务。Q7–Q11、Q19–Q25、Q27–Q29：任务「需要复习」标记；每次完成确认最多一个复习序列（进行中/已暂停/已结束/已作废），开启时快照间隔、单序列可调剩余间隔；复习达标按轮唯一、可撤销仅限最近一次，引用承载它的计划项或计划外活动（计划外活动需「复习」标记与序列、轮次关联）且不得悬空；复习完成日期取承载记录的业务日期。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md) Q5、Q3、Q2、Q14：启动方式不入库（以系统配置为准）；需保存「包含备注与反馈」开关、快照最近成功与失败的时间及原因；请求渠道（Web 或 MCP）由服务端依据 MCP 令牌或 Web 同源校验判定，作为 F86 来源追溯的依据，不采信客户端自报。
- 来自 [技术选型确认](13-tech-selection.md) 第一轮 Q3、全局约束：数据访问用 MyBatis-Plus（`mybatis-plus-spring-boot4-starter`，优先 `3.5.18.1`）+ SQLite + Flyway。常规 CRUD 用 `BaseMapper`/`IService`/`LambdaQueryWrapper`，复杂统计用 Mapper/XML；表结构的主键策略、乐观锁版本列、分页、审计字段填充须对齐 MyBatis-Plus 的现成机制，不另造通用层；永久删除等业务规则不得因框架的逻辑删除等默认能力而改变。数据库文件为 `<规划空间>/planloom.db`，保留 WAL、外键、`busy_timeout` 与写事务一致性。迁移脚本放在 Flyway 默认位置，由服务在 `/setup` 完成或启动时以编程方式执行；动态初始化的可行性验证见该 ticket 第二轮。
- 来自 [技术选型确认](13-tech-selection.md) 第二轮 Q15–Q17：依赖栈为 SQLite + `sqlite-jdbc`（驱动）+ MyBatis-Plus + Flyway；乐观锁版本列须配合 `OptimisticLockerInnerInterceptor`；分页插件显式用 `DbType.SQLITE`，`mybatis-plus-jsqlparser` 只在业务分页需要时引入。本 ticket 经技术选型确认间接被 [MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md) 阻塞，表结构设计以探针结论为准（例如 `IMMEDIATE` 写事务与只读事务的区分方式）。
- 来自 [技术选型确认](13-tech-selection.md) 第二轮 Q23 与第三轮 Q24：entity 放在各业务模块的 `model/entity/`，用 Lombok `@Getter`、`@Setter`、`@NoArgsConstructor` 等必要注解；复杂查询的 Mapper XML 放 `resources/mapper/<模块>/`；Flyway 迁移放 `resources/db/migration/`。表的归属模块与 API tag 一致（见 [代码结构与复用规范](../../../docs/engineering/code-structure.md)）。
- 来自 [技术选型确认](13-tech-selection.md) 第六轮 Q32、Q34：与本 ticket Q6.2、Q7.2 一致；补充：批量修改须在同一事务内写入全部变更后，对变更后的完整关系做无环校验，有环整体回滚；校验与写入位于同一 `IMMEDIATE` 写事务，不重复执行 `BEGIN IMMEDIATE`。待本 ticket 确认：F09「避免循环决策依赖」是否建模为决策之间的关系，若是则同样适用该校验方式。

## Answer

> 部分已被取代（2026-11-21）：与 `/setup`、初始化、初始化接续、接入已有规划空间或 `NOT_INITIALIZED` 有关的结论已由 [ADR 0015](../../../docs/adr/0015-planning-space-auto-provisioning.md) 与 [加减法讨论](../../planloom-trim/issues/01-trim-grilling.md) 需求 1 取代。

已结案：三轮（Q1–Q25）全部确认，正式结构说明为 [docs/design/database/schema.md](../../../docs/design/database/schema.md)（49 张表、73 个索引、33 个触发器、86 个外键，按模块的 ER 图、关键机制、数据库与 Service 分工、需求覆盖对照表与验证状态），完整 DDL 草案为 [schema-draft.sql](../assets/schema-draft.sql)，数据库级验证脚本在 [schema-checks/](../assets/schema-checks/)。Flyway `V1` 与 `server/` 代码属于后端第一个切片；Spring、MyBatis 与 Service 行为未验证，作为实现切片的验收项。`docs/design/database/schema.md` 在全部轮次确认后撰写；Flyway `V1` 与 `server/` 代码属于后端第一个切片，不在本 ticket 产出。

### 第一轮（Q1–Q7，已确认）

1. **主键：雪花 ID**（选方案 2）。
   1. 需要代理主键的表统一用 SQLite `INTEGER PRIMARY KEY`（不加 `AUTOINCREMENT`），Java 类型 `Long`，`@TableId(type = IdType.ASSIGN_ID)`，使用 MyBatis-Plus 内置生成器，不自行实现雪花算法。
   2. OpenAPI、Web、MCP 中的雪花 ID 一律为十进制 `string`（请求、响应、路径参数与嵌套引用），避免 JavaScript 精度丢失。
   3. 保留必要的自然主键，例如 `business_day.business_date`、`idempotency_record.idempotency_key`。
   4. 保留独立的 `plan_item` 身份表：草稿各修订与正式计划各版本的快照行都引用 `plan_item_id`，发布后标识不变，执行事实挂在它上面。
   5. 生成器实例：只有 Spring Boot 进程打开数据库（[ADR 0005](../../../docs/adr/0005-backend-runtime-and-persistence.md)；CLI 与 MCP 经 REST），因此只有一个生成器实例。显式注册 MyBatis-Plus 内置的 `new DefaultIdentifierGenerator(1, 1)` 作为 `IdentifierGenerator` bean，固定节点位，避免默认实现按本机网卡与 PID 推导节点。测试各用独立数据库，不存在跨进程共用同一库的情况；以后若出现多进程写同一库，须先为各进程分配不冲突的节点标识。
   6. 时钟回拨：生成器在回拨不超过 5 ms 时等待重试，超过时抛 `RuntimeException`（`Clock moved backwards. Refusing to generate id for %d milliseconds`），所在写事务回滚，不会产生重复 ID。服务停止期间时钟回拨导致重启后撞上已有 ID 时，主键约束拒绝插入、写入失败，不会覆盖数据（理论情形，**Unverified**）。
   7. 雪花 ID 只用作标识，不用于业务排序。
2. **时间表示与业务日物化**（选方案 1）。
   1. 时刻用 `INTEGER` 存 UTC 毫秒，字段以 `_at` 结尾，Java `Instant`；业务日期用 `TEXT` `YYYY-MM-DD`，Java `LocalDate`；均用 MyBatis 内置 TypeHandler，无需自定义。
   2. `day_boundary_setting(effective_from_date, boundary_time, zone_id, ...)` 保存日界与业务时区的生效历史。
   3. `business_day(business_date PK, start_at, end_at, zone_id, boundary_time, published_at)` 固化业务日：日期首次被草稿、正式计划、执行时段、计划外活动或作息例外引用时固化，之后区间不再改变。
   4. **连续性**：固化行始终从初始化日期起连续、无空缺；固化日期 D 时，同时按配置历史固化上一个已固化日期与 D 之间的所有日期。`start_at(D)` 恒等于 `end_at(D−1)`；`end_at(D)` 按 D 适用的配置，解析 D+1 的本地日界时刻。因此相邻区间首尾相接、不重叠，过渡日长度由新旧配置共同决定（ADR 0001 示例：11-17 为 04:00 至 11-18 02:00）。
   5. **配置变更的生效日期 E** 须同时满足：E 及之后没有已固化日期（E−1 可以已固化，它的结束时刻就是 E 的开始时刻）；E 的开始时刻晚于当前时刻；按新配置算出的 E 区间 `end_at > start_at`，且不是零长度或倒序。不满足时延后 E，无法安全衔接时拒绝。不能只检查「E 晚于最后一个已固化日期」，还要校验 E 自身区间的有效性。
   6. **夏令时解析**：本地日界时刻用 `ZonedDateTime.of(LocalDateTime, ZoneId)` 解析：落在 Gap 时按跳变时长向后调整，落在 Overlap 时取较早偏移，与 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md) 一致。用户输入时刻的 Gap 拒绝与 Overlap 显式偏移规则不变。
3. **修订历史：操作记录 + 字段修订，日计划用快照**（选方案 1），写入 [ADR 0011](../../../docs/adr/0011-operation-record-and-field-revision.md)。
   1. `operation_record`：每次逻辑写入一行，只含元数据（`channel` 取 `WEB`/`MCP`/`SYSTEM`，由服务端判定；`client_label` 为 MCP `initialize` 自报名称，只作标签；`operation_type`；`occurred_at`）。与待确认变更的关联由 `pending_change.proposed_operation_id`、`resolved_operation_id` 表达（第三轮修正，避免循环外键）。
   2. `field_revision`：字段级前后值（JSON 文本），按 `entity_type + entity_id` 多态引用，无外键。
   3. 草稿修订与正式计划版本是整份快照，单独建表。
   4. 永久删除时，同一事务内删除实体行及其全部 `field_revision` 行（只清除单个字段内容时按字段名删除），并写不含内容的 `deletion_record(entity_type, entity_id, field_name, operation_id, deleted_at)`（`field_name` 为 NULL 表示整行删除，非空表示只清除该字段内容，第三轮修正）；`operation_record` 保留。可被快照引用的对象按既定阻断规则拒绝永久删除，快照中不会残留应删除的内容。
4. **同字段冲突：行版本保护 + 字段级冲突检测**（选方案 1）。
   1. 请求携带 `baseVersion` 与要修改的字段；服务端取 `field_revision` 中该实体 `entity_version > baseVersion` 的字段，与本次提交的字段取交集。
   2. 交集为空时合并写入，但合并后的整行仍须通过全部业务校验，否则按对应业务错误拒绝；交集非空时返回 `VERSION_CONFLICT`，包含当前值、拟写入值、当前版本与取自 `operation_record` 的来源。
   3. 写入时行级 `@Version` 仍按当前版本做条件更新。
   4. 草稿整份替换维持严格规则：任何版本变化都冲突（[日计划生命周期](03-daily-plan-lifecycle.md) Q7.6）。
5. **幂等记录：轻量记录**（选方案 1）。
   1. `idempotency_record(idempotency_key TEXT PRIMARY KEY, channel, request_fingerprint, http_status, resource_type, resource_id, operation_id, created_at)`，与业务写入在同一 `IMMEDIATE` 事务中插入；写入串行，不需要「处理中」状态。
   2. 只记录成功提交的请求；被拒绝的请求不记录，重试时按最新状态重新判断。
   3. 同一个键配不同的请求指纹时返回 `422`。
   4. 重放：不重新执行业务写入，返回原状态码与资源的当前表示；资源已被永久删除时，返回明确的「资源已删除」结果（依据 `deletion_record`），不返回原成功状态码，也不恢复任何内容。
   5. 不存响应体；保留 30 天，服务启动时清理过期记录。
6. **约束分层：数据库、服务、外键**（选方案 1）。
   1. 数据库层：上游要求的唯一性用部分唯一索引，写法为 `CREATE UNIQUE INDEX uq_xxx ON t(cols) WHERE ...`；执行时段重叠与「同时最多一个运行中计时」用 INSERT/UPDATE 触发器（`RAISE(ABORT, 'SEGMENT_OVERLAP')`）兜底，另建部分唯一索引表达后者。两个未结束时段必然重叠，所以实际先触发的是触发器。
   2. 服务层：写事务内先查重叠，以便返回具体的冲突时段；阶段先后、任务父子与依赖的无环校验用递归 CTE，在 `IMMEDIATE` 事务中执行。
   3. 外键默认 `RESTRICT`，只有纯组成关系用 `CASCADE`；永久删除由服务显式执行。所有连接（读池、写池、Flyway 用的原始数据源）都显式启用外键检查。
   4. 约束违例的翻译：经 Spring + MyBatis 后统一抛 `UncategorizedSQLException`，不会是 `DuplicateKeyException` 或 `DataIntegrityViolationException`。业务错误翻译须沿 cause 链找到 `SQLiteException`，按 `getResultCode()`（`SQLITE_CONSTRAINT_TRIGGER`、`SQLITE_CONSTRAINT_UNIQUE`、`SQLITE_CONSTRAINT_FOREIGNKEY`、`SQLITE_CONSTRAINT_CHECK`）及消息中的标记映射为业务错误码，例如触发器标记 `SEGMENT_OVERLAP`、唯一约束列 `draft.business_date`。这只是兜底，正常路径由服务层预检返回业务错误。
   5. **「每个业务日期最多发布一次」**是历史唯一性：`day_plan.business_date` 唯一；正式计划没有物理删除路径（[用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q2 禁止撤回或覆盖正式计划，[目标与任务模型及可改字段](05-goal-task-model.md) Q14.2 阻止删除被计划版本引用的任务）。此外在不含业务内容、永不删除的 `business_day` 上记录 `published_at`，发布事务要求它为空，即使以后新增删除路径，也不能再次发布。
7. **通用约定**（选方案 1，主键按 Q1）。
   1. 不使用 `@TableLogic`；作废用 `voided_at` 列；永久删除为物理删除，另写 `deletion_record`。
   2. 枚举存大写 `TEXT`，并加 `CHECK`。
   3. 表名用单数 snake_case，不加模块前缀；`schema.md` 按 [代码结构与复用规范](../../../docs/engineering/code-structure.md) 第 2 节的模块清单标注每张表的归属模块。
   4. 可变实体带 `version INTEGER NOT NULL DEFAULT 0`，实体字段初始化为 0（应对 `insert` 不回填默认值）。
   5. `created_at`、`updated_at` 由 `MetaObjectHandler` 填充。

### 第一轮验证

验证工程是探针副本（会话临时目录，未入库），环境为 JDK `25.0.4.1`、Spring Boot `4.1.2`、MyBatis-Plus `3.5.18.1`、`sqlite-jdbc` `3.53.4.0`、MyBatis `3.5.19`。

- **Verified**：
  - `IdType.ASSIGN_ID` + `INTEGER PRIMARY KEY` + `Long`：连续插入 2000 行，id 均不重复；样例 id `2122166030167212034` 大于 2^53，`typeof(id) = integer`，读回值相等，`@Version` 初始为 0。
  - 未注册 `IdentifierGenerator` bean 时，MyBatis-Plus 使用默认生成器。`Sequence` 的时钟回拨处理从 `mybatis-plus-core` `3.5.18.1` 字节码读得：回拨不超过 5 ms 时 `Thread.sleep` 后重取，超过时抛 `RuntimeException`。
  - `Instant` 存为 `INTEGER` UTC 毫秒、`LocalDate` 存为 `TEXT`，经内置 TypeHandler 往返无损；JVM 时区为 `Asia/Shanghai` 与 `America/New_York` 时结果一致，含纽约夏令时重叠时刻。
  - 写事务开始即持有写锁：在空的 `@Transactional` 方法内，另一连接 `BEGIN IMMEDIATE`（`busy_timeout=0`）立即得到 `SQLITE_BUSY`；在 `@Transactional(readOnly = true)` 内则成功。这与 [MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md) 第 9 项堆栈结论一致。
  - 写事务连接、只读事务连接与 Flyway 式原始数据源的 `PRAGMA foreign_keys` 均为 1。
  - 约束违例的异常形态：执行时段重叠的 INSERT、UPDATE（延长到重叠区间）与撤销作废，均得到 `UncategorizedSQLException` ← `SQLiteException` `SQLITE_CONSTRAINT_TRIGGER`，消息含 `(SEGMENT_OVERLAP)`；部分唯一索引冲突为 `SQLITE_CONSTRAINT_UNIQUE`（`UNIQUE constraint failed: draft.business_date`），状态为 `REJECTED` 的同日草稿不受限制；外键为 `SQLITE_CONSTRAINT_FOREIGNKEY`；`CHECK` 为 `SQLITE_CONSTRAINT_CHECK`。
  - `ZonedDateTime.of` 的夏令时解析：纽约 `2026-03-08 02:30`（Gap）解析为 `03:30-04:00`；`2026-11-01 01:30`（Overlap）取 `-04:00`，即较早偏移。
  - 部分唯一索引单独生效：没有触发器时，它会拒绝第二个运行中计时（`sqlite3` CLI `3.54.0`）。
- **Unverified**：服务停止期间时钟回拨导致的 ID 碰撞（理论情形）；更大写入量下的生成性能（单用户场景不构成需求）。

### 第一轮对其他 ticket 的影响

- [API 草案与 MCP 工具映射](15-api-draft.md)：雪花 ID 在契约中一律为十进制 `string`；写入请求携带 `baseVersion` 与 `Idempotency-Key`；`VERSION_CONFLICT` 响应含当前值、拟写入值、当前版本与来源；幂等键对应的资源已被永久删除时返回「资源已删除」；同一个键配不同请求体时返回 `422`。
- [自主实现规则与交付切片](22-afk-rules-and-slices.md)：后端第一个切片显式注册 `DefaultIdentifierGenerator(1, 1)`；约束违例的翻译须沿 cause 链按 `SQLiteException.getResultCode()` 判断；所有数据源都启用外键。

### 第二轮（Q8–Q13，已确认，均选方案 1）

本轮只确定数据库模型与正确性约束；事务逻辑、Mapper 与迁移尚未实现，均未验证。

8. **历史目标归属：区间表 + 物化 + 更正记录**，同步到 [ADR 0002](../../../docs/adr/0002-task-goal-attribution.md)。
   1. `task_goal_period(task_id, goal_id, valid_from_at, valid_to_at)` 保存每个任务已解析继承关系后的有效目标，区间前闭后开；执行时段按开始时刻 `started_at` 落入的区间确定归属。
   2. 任务归属或父子关系变更时，同一事务内为全部受影响任务（整棵子树）关闭旧区间、写入新区间。
   3. `execution_segment_goal(segment_id, goal_id)` 是物化结果，统计只读它。时段新建或开始时刻被修改时，先按区间表重新计算，再应用已确认的更正。补录历史时段使用当时的有效归属，不使用当前归属。
   4. `attribution_correction(task_id, date_from, date_to, from_goal_id, to_goal_id, operation_id)` 按业务日期范围与「原目标 → 新目标」表达，不改变当前任务归属。多目标共享时只改指定的那一条归属，不影响其他目标。
   5. 更正后目标归属已存在时，不重复插入，也不重复累计（`execution_segment_goal` 主键为 `(segment_id, goal_id)`）。
   6. 更正对范围内的业务日期持续有效：以后补录到该范围、且原归属匹配的执行时段同样被改写；确认更正时须向用户明确说明这一点。
   7. 多次更正按确认顺序应用，每次只匹配当时的原目标，不产生矛盾或重复归属。
   8. 更正、物化结果更新与审计记录在同一事务中完成。
9. **日计划：计划层与执行层分表，各自管理版本**。
   1. `plan_item` 提供稳定身份；草稿修订与正式计划版本各自保存计划项快照。
   2. 从当前正式计划中删除计划项，只表现为新版本中不再包含它；历史版本中的引用不受破坏。
   3. 执行状态、备注、进度等存于 `plan_item_execution`，使用独立的版本号；执行事实修改不生成计划版本。
   4. 正式计划的 AI 理由经 `day_plan.published_draft_revision_id` 从原草稿修订读取，不复制进版本表；发布后由 Web 新增的计划项没有 AI 理由，不生成虚假理由。
   5. 已被正式计划引用的草稿修订不能被删除；快照表外键一律 `RESTRICT`，不使用级联删除。
   6. 活动草稿唯一、每个日期只发布一次、版本号顺序递增，均由数据库约束与事务校验共同保证。
   7. 冻结时刻取 `business_day.end_at`，即该业务日按当时配置固化的真实结束时刻，符合 ADR 0001 的历史日界与夏令时规则。
   8. 计划项类型（`TASK`、`REVIEW`、`LIFE`）与关联任务、复习序列的组合用 `CHECK` 与复合外键约束；活动标签的分类与计划项类型是否匹配（例如生活计划项必须用生活类标签）由服务层校验，数据库不约束。
10. **执行事实**：单值存在执行行或计划外活动行上，可以有多条的另建表。
    1. 每个计划项只有一份有效的执行备注、估计进度、执行位置与问题。
    2. 执行时段可以有多条，所有有效时段全局不重叠；同时最多一个运行中计时。
    3. 开始、停止、补录、修正、作废与恢复，统一做时间区间与并发一致性校验；恢复作废记录时同样检查唯一性与时间冲突。
    4. `quick_feedback` 用部分唯一索引约束同类有效记录唯一；「时间不够」与「时间太长」的互斥由业务层校验。
    5. 计划外活动关联任务后才能记录处置意愿。
    6. 永久删除执行备注等内容时，清理 `field_revision` 中对应字段的历史内容，只留不含文本的删除元数据。
    7. 不存储可由有效执行时段算出的实际耗时总数；不为每个单值字段单独建表。
11. **统计：Mapper XML 实时聚合**，不建统计缓存表。
    1. 实际耗时只取有效且已结束的执行时段。
    2. 全局总投入按执行时段 ID 去重，不能把各目标投入相加；多目标共享任务在各目标中分别展示，全局只计一次。
    3. 计划内与计划外分别统计，合并展示总投入时才相加。
    4. 原计划预计时长取 `day_plan.current_version_no` 对应版本：已冻结日期即冻结时的最终版本，未冻结日期即当前版本；不得关联同一计划的全部历史版本后求和。
    5. 补录、修改、作废、永久删除与归属更正后，统计读取最新有效事实。
    6. 业务日期、周一开始的统计周期与跨午夜归属遵守既定规则；只为实际查询建立必要索引。
12. **待确认变更：单表 + 结构化 JSON**。
    1. 每个 `change_type` 对应一个明确的 Java `record`；反序列化后按类型做完整的字段与业务校验，不只依赖类型声明。
    2. 校验 `target_type` 与 `target_id` 对应的目标真实存在、类型正确；部分唯一索引保证同一主目标对象最多一条 `PENDING`。
    3. 状态转换遵守 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q12、Q13。
    4. `bound_versions` 记录确认所依赖的对象版本；确认时在同一事务中重新检查版本、目标状态、相关对象状态与业务约束。
    5. 最新业务状态使实际影响与原 `preview` 有实质差异时，不得执行旧提议：转为 `INVALIDATED` 并说明原因，须重新提议、生成新预览，再由用户确认。
    6. 业务操作与待确认变更的状态更新在同一事务中完成。
    7. 终态提议随其主目标对象被永久删除时一并删除（遵守 F83 内容清除），不保留可能含被删内容的 JSON。
    8. 不为每种重大变更单独建表，不引入通用审批框架。
13. **决策：`decision`、`decision_link`、`decision_dependency` 三张表**。
    1. 状态取已确认、跳过、待处理；可关联多个业务对象（目标、阶段、里程碑、任务、规则）。
    2. 依赖关系无环，禁止自依赖与重复依赖。
    3. 多态关联由服务层校验目标是否存在、类型是否正确及删除后的引用完整性；永久删除被关联对象时，在同一事务中解除对应的 `decision_link`，决策本身保留。
    4. 决策的字段修订进入 `field_revision`。
    5. `CONFIRMED` 只表示规划结论已确认，不等于重大操作的真实确认，不能替代 `pending_change` 的确认机制。
    6. 「决策」已写入 `GLOSSARY.md`。

### 第二轮补充验证

- **Verified**（`sqlite-jdbc` `3.53.4.0`、MyBatis `3.5.19` 的 `LocalTimeTypeHandler`）：`LocalTime.of(23, 0)` 存为 `TEXT` `23:00`；直接写入的 `'07:30'` 可以读回为 `07:30`。作息模板的本地时刻可直接用 `LocalTime`。

### 第三轮（Q14–Q23，已确认，Q20–Q23 按修正采纳）

本轮只确认数据库模型与正确性约束；事务逻辑、Mapper 与服务层校验均未实现，标为 **Unverified**。完整 DDL：[schema-draft.sql](../assets/schema-draft.sql)（评审草案，不是迁移文件）。

**第一轮记录的三项修正（同意）**：`operation_record` 不保存 `pending_change_id`；`deletion_record` 增加 `field_name`；单行配置表（`planning_space`、`schedule_setting`、`repetition_setting`、`snapshot_state`）用固定主键 `id = 1`，不用雪花 ID。已同步第一轮 Q3 与 [ADR 0011](../../../docs/adr/0011-operation-record-and-field-revision.md)。

14. **创建时写字段修订**：为需要审计的非空初始业务字段各写一行 `field_revision`（`entity_version = 0`、`old_value = NULL`，关联创建操作），与实体初始版本号 0 一致；不记录 `version`、`created_at` 等内部字段，不把密码、令牌等凭据写入修订历史；永久删除时同样清理。已同步 ADR 0011。
15. **新增 `audit`、`decision` 模块**：已更新 [代码结构与复用规范](../../../docs/engineering/code-structure.md) 的唯一模块清单。`audit` 管操作记录、字段修订、删除记录、幂等记录及修订历史读取；`decision` 管决策、关联与依赖。`execution_segment_goal` 归 `task`，`review_pass` 归 `repetition`。审计逻辑不放 `common`。
16. **优先级**：目标与任务统一 `priority TEXT CHECK IN ('HIGH','MEDIUM','LOW')`，默认 `MEDIUM`，不建字典表。
17. **任务类型 = 任务类活动标签**：`task.activity_tag_id` 可空，有外键；后端校验标签为任务类；计划项与计划外活动可默认取该标签，未设置时不推断；已停用标签的历史引用保持有效，新增安排不得使用停用标签。
18. **软移除**：成果条件用 `retired_at`（移除须遵守重大路线变更权限），成果证明用 `withdrawn_at`；当前有效性与「达成后有修改」由后端派生；撤回证明不自动撤销里程碑或阶段的完成状态。
19. **补录初始化之前的业务日**：`business_day` 可向过去连续固化，使用最早已确定的日界与时区配置作为确定性规则，不宣称它等于用户过去实际所在时区；已固化业务日不因后来的配置修改而重新解释；补建遵守时区、夏令时与连续性约束；不限制补录窗口。
20. **普通清除与永久删除是两种操作**：
    1. 估计进度、执行位置、问题的普通清除保留原有 `field_revision`。
    2. 处置意愿的清除写 `disposition.cleared_at`，保留行与修订历史；清除后不参与「最近一次有效处置意愿」查询；之后可新建一条有效记录（两个部分唯一索引只约束 `cleared_at IS NULL` 的行）。
    3. 永久删除只针对执行备注、执行时段、计划外活动与快捷反馈，清理对应修订内容，只留不含原始内容的删除元数据。
21. **作废计划外活动**：
    1. 同一事务中作废其当时仍有效的全部时段，标记 `execution_segment.void_source = 'ACTIVITY'`；此前单独作废的时段为 `SELF`，不被连带恢复。
    2. 恢复活动时只恢复 `void_source = 'ACTIVITY'` 的时段，逐段检查重叠与运行中计时，任一冲突则整个恢复事务失败。
    3. 活动作废期间，其时段不能单独恢复（触发器 `ACTIVITY_VOIDED` 兜底）。
    4. 承载复习达标的活动须先合法撤销达标；已作废活动承载的处置意愿与执行事实不参与有效统计或后续规划（查询联表排除）。
22. **各模块表结构**按草案采纳，并做以下修正：
    1. **远期作息例外不再固化业务日**：`schedule_exception.business_date` 只做日期格式校验，不引用 `business_day`；时段按本地日期时刻保存（`start_local`、`end_local` 为 `YYYY-MM-DDTHH:MM`，夏令时重叠需取较晚偏移时另填 `*_offset_minutes`，否则取较早偏移），读取与校验时用该业务日的区间与时区解析。业务日只在被草稿、正式计划、执行时段、计划外活动或复习达标引用时固化。日界或时区变更预览时，对生效日期及之后的作息例外按新配置重新解析；能恰好覆盖新区间的保持不变，不能覆盖的列入预览，须用户先修改或删除才能保存，不静默裁剪或丢弃时段。已同步 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md)。
    2. **默认十类标签**：只禁止改名与删除（06 Q26.5），允许停用；任何标签的分类与内置代码不可改（06 Q26.4）。去掉了草案中「内置标签不可停用」的 `CHECK`。
    3. **`task_goal_period`**：除「最多一个开放区间」外，同一任务与目标的全部区间互不重叠（INSERT/UPDATE 触发器 `ATTRIBUTION_PERIOD_OVERLAP`）。
    4. **`task.activity_tag_id`** 有外键，分类合法性由后端校验。
    5. **`disposition`**：改为两个部分唯一索引，`WHERE plan_item_id IS NOT NULL AND cleared_at IS NULL` 与 `WHERE unplanned_activity_id IS NOT NULL AND cleared_at IS NULL`，并加 `cleared_at`。
    6. `repetition`、`dayplan`、`goal`、`dayreview`、`pendingchange`、`setup`、`snapshot`、`decision`、`audit` 保持草案结构。
    7. `TEXT` 日期的 `CHECK (date(col) IS col)` 只防格式错误，日历合法性仍由 Java 时间解析与服务层校验。
23. **永久删除规则**：
    1. 所有外键显式 `ON DELETE RESTRICT`（共 86 处），不使用 `CASCADE`；合法删除范围由服务层在同一事务中显式执行，删除检查与删除位于同一事务，数据库约束兜底。
    2. 删除前检查全部实际引用。自定义活动标签的阻断引用：`task.activity_tag_id`、`week_template_slot`、`schedule_exception_slot`、`draft_revision_item`、`plan_version_item`、`unplanned_activity`（均有外键）。
    3. 已作废的执行时段保留 `execution_segment_goal`，因为作废可撤销；因此作废时段同样阻止删除目标，须先永久删除这些时段（同时删除其物化归属）。
    4. 删除目标前检查历史归属（`execution_segment_goal`、`attribution_correction`）、成果验收、待确认变更与关联规则；任务实体一律保留，只按已确认规则解除归属。
    5. 永久删除清理对应 `field_revision`；系统生成的 JSON（关联字段修订、`pending_change` 的 `payload` 与 `preview`）引用其他实体时只存标识，名称在读取时解析，因此删除被引用实体后不残留其内容；用户或 AI 填写的自由文本不做扫描。`deletion_record` 只存不含内容的元数据。受管理 HTML 快照继续遵守永久删除后的刷新与残留处理规则。
    6. 应用层永久删除不代表 SQLite 文件空闲页、WAL 或外部副本中的历史字节已被物理擦除。

删除矩阵（每个被删除实体都写 `deletion_record` 并删除自身 `field_revision`；「同时删除」由服务层显式执行）：

| 对象 | 阻断条件（任一存在即拒绝） | 同一事务内同时删除 |
|---|---|---|
| 执行时段 | 无 | 其 `execution_segment_goal` |
| 计划外活动 | 未作废；承载有效复习达标 | 其执行时段（连同物化归属）、处置意愿（含已清除的）、已撤销的达标行 |
| 快捷反馈 | 无 | 无 |
| 执行备注（字段级） | 无 | 清空该列与 `note_voided_at`，删除该字段修订行，写 `deletion_record(field_name='note')` |
| 任务 | 执行时段（经计划项或计划外活动）、快照与未安排原因引用、子任务、任一方向依赖、成果证明引用、复习序列、历史归属更正 | `task_goal_link`、`task_goal_period`、`decision_link`、以其为主目标对象的终态提议 |
| 目标（含内部结构） | `execution_segment_goal`（含作废时段）、历史归属更正、完成确认历史、成果证明、阶段切换或里程碑达成历史；自身或其阶段、里程碑存在 `PENDING` 提议 | 阶段、阶段先后、里程碑、成果条件；`task_goal_link` 与该目标的 `task_goal_period`；`rule_goal`（规则失去全部目标时自动停用）；`decision_link`；终态提议 |
| 阶段、里程碑 | 成果证明、任务归属、退出条件引用、`PENDING` 提议、验收历史 | 成果条件、阶段先后、`decision_link`、终态提议 |
| 自定义活动标签 | 22.2 所列任一引用（被引用后只能停用） | 无 |

无删除路径：业务日、草稿及其修订、正式计划及其版本、计划项身份、复盘确认、规则、决策、操作记录。

### 第三轮验证

- **Verified**（Flyway `12.4.0` + `sqlite-jdbc` `3.53.4.0`，探针副本 `/setup`）：修正后的草案（含下文「第三轮补充」）作为 `V1` 完整加载，49 张表、71 个索引、33 个触发器，触发器体未被拆分，`PRAGMA foreign_key_check` 为空，重叠触发器生效，远期作息例外无需业务日即可写入。
- **Verified**（`sqlite3` CLI `3.54.0`，场景脚本）：
  - 业务日：向前、向后连续固化；跳日拒绝；只能发布一次；区间不可改。
  - 作息例外：远期写入不产生业务日；本地时刻格式错误或倒序且未指定偏移时拒绝。
  - 活动标签：内置标签改名、删除拒绝，停用允许；分类变更拒绝；被任务引用的自定义标签删除拒绝。
  - 归属与结构：跨目标的阶段先后、任务归属与退出条件引用拒绝；同一任务与目标的归属区间重叠（INSERT、UPDATE）拒绝，另一目标不受影响。
  - 日计划：活动草稿唯一；复习计划项任务不匹配、生活计划项带任务均拒绝；快照不可删。
  - 执行：承载记录业务日期不一致拒绝；作废缺来源拒绝；活动作废时单独恢复时段拒绝；恢复活动只恢复 `ACTIVITY` 来源的时段，单独作废的保持作废；同一计划项两条有效处置意愿拒绝，清除后可新建。
  - 复习、提议、复盘：同一轮重复达标拒绝；达标日期与承载记录不一致拒绝；`PENDING` 唯一；复盘确认不可删改。
  - 删除与统计：逐条执行确认，作废时段的物化归属仍阻止删除目标，删除物化归属后目标可删除；被计划版本引用的任务删除拒绝；多目标共享时全局 60 分钟、两个目标各 60 分钟；两个计划版本下按当前版本计 90 分钟（关联全部版本会错算为 150 分钟）。
- **Verified**（`java.time`，作息例外重新解析的算法示意）：2027-06-01 的例外（本地 04:00 至次日 04:00）在原配置 04:00 `Asia/Shanghai` 下恰好覆盖；时区改为 `America/New_York`、日界不变时仍恰好覆盖；日界改为 02:00 时检测出不能覆盖。
- **Unverified**：作息例外重新解析、归属区间维护、物化与更正应用、作废与恢复、删除检查等服务层事务逻辑与 Mapper 均未实现；部分唯一索引与触发器经 MyBatis 后的业务错误映射只在第一轮验证过代表性用例。

### 第三轮补充（待确认）

对照本 ticket Question 的必须覆盖项复核后补充：

1. **跨午夜计划项按开始日期归属**：`draft_revision_item`、`plan_version_item` 插入时，由触发器 `PLAN_ITEM_OUTSIDE_BUSINESS_DAY` 校验开始时刻落在所属业务日区间内，结束时刻可以越过日界；执行时段原有同类触发器。
2. **未记录与零的区分**：不存储耗时总数；实际耗时只由有效、已结束的执行时段聚合，没有这类时段时返回 `NULL`，表示「未记录耗时」，查询不得用 `COALESCE(..., 0)` 把它变成 0；`estimated_progress` 为 `NULL` 表示未填写，不等于 0。
3. **历史版本不可追溯覆盖**：
   - `operation_record`、`deletion_record` 只追加，不可改、不可删；
   - `field_revision` 不可改，只允许在永久删除时整行删除；
   - `draft_revision`、`plan_version` 的表头行与快照行不可改、不可删；
   - `attribution_correction`、`day_boundary_setting` 不可改。
   
   以上都由触发器 `HISTORY_IMMUTABLE`、`SNAPSHOT_IMMUTABLE` 兜底。
4. **作息例外时段唯一**：原 `UNIQUE (schedule_exception_id, start_local, start_offset_minutes)` 含通常为 NULL 的列，与 `disposition` 是同一类缺陷，已改为表达式唯一索引 `(schedule_exception_id, start_local, IFNULL(start_offset_minutes, -100000))`。复查其余复合 `UNIQUE`：`milestone (id, phase_id)` 只作复合外键的父键，`id` 本身唯一，不受影响。
5. 第二轮 Q9.8 的措辞已更正：活动标签分类与计划项类型是否匹配由服务层校验。

验证（`sqlite3` CLI `3.54.0`，**Verified**）：

- 同一例外同一开始时刻的第二个 NULL 偏移时段被拒绝，指定较晚偏移的时段可以写入。
- `field_revision`、`operation_record`、`plan_version` 与 `draft_revision` 表头、`attribution_correction`、`day_boundary_setting` 的 UPDATE 被拒绝；`field_revision` 可以整行删除。
- 开始时刻在业务日之外的草稿快照行被拒绝；在当日开始、跨过日界结束的快照行可以写入。
- 前面各节的用例全部重跑，无回归。

### 第三轮定稿（Q24、Q25，已确认）

24. **作息例外锚定业务日起止**（选方案 1）：
    1. 首段 `start_local` 可为 NULL（业务日起点），末段 `end_local` 可为 NULL（业务日终点），单时段可首尾都为 NULL 覆盖全天；部分唯一索引保证每份例外最多一个起点锚定、一个终点锚定；锚定端不能带显式偏移；非锚定开始时刻唯一（表达式索引处理 NULL 偏移）。
    2. 日界或时区变更时重新解析业务日起止，锚定端随之伸缩，内部时段保留原本地日期时刻；Service 校验锚定只在首末段，全部时段连续、无重叠、无缺口、时长大于零并恰好覆盖新区间，否则在预览中列出具体例外与原因并拒绝保存。
    3. 解析遵守 ADR 0001（IANA 时区，Gap 向后调整，Overlap 取较早偏移或显式偏移），不假设业务日为 24 小时；未被业务事实引用的未来作息例外不固化业务日；已固化业务日与业务事实不因调整例外而重算；不引入日历服务、排程引擎或版本框架。已同步 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md)。
25. **定稿**：撰写 `docs/design/database/schema.md`，保留 DDL 草案与验证脚本，同步 ADR 引用与索引，关闭本 ticket。

**同步「技术选型确认」第六轮 Q32–Q34、Q36**（不重新讨论选型）：任务依赖、任务父子、阶段先后与决策依赖的无环及祖先、后代校验用 Mapper XML 中的 SQLite 递归 CTE，单条变更检查新边两端可达性，批量变更写入后对完整关系校验、有环整体回滚；校验与写入在同一 Spring `IMMEDIATE` 写事务中，不重复 `BEGIN IMMEDIATE`，无法按此实现时先报告阻塞，不退化为有竞态的校验；依赖满足与阶段进入只看直接关系，只有前置任务实际为「已完成」才满足依赖，同日先后安排不例外；七类排程冲突用 `java.time` 与 Service 校验，Web 与 MCP 共用入口与报告结构，发布时重新校验；状态为大写 `TEXT` + `CHECK`，转换由 Service 显式校验。Comments 中「F09 避免循环决策依赖是否建模为决策间关系」的待确认项：是，即 `decision_dependency`，适用同一校验方式。

**第三轮补充约束（确认保留）**：快照开始时刻落在所属业务日内；历史表不可改写；「未记录耗时」返回 NULL；作息例外唯一性处理 NULL；标签分类与计划项类型的匹配由 Service 校验；处置意愿 `cleared_at`；`void_source`；归属区间不重叠；默认标签只禁止改名与删除；外键全部显式 `ON DELETE RESTRICT`。与最终 DDL 一致。

### 定稿验证

- **Verified**（Flyway `12.4.0` + `sqlite-jdbc` `3.53.4.0`，探针副本 `/setup`）：最终 DDL 加载为 49 张表、73 个索引、33 个触发器，触发器体完整，`PRAGMA foreign_key_check` 为空。
- **Verified**（`sqlite3` CLI `3.54.0`，[constraints.sh](../assets/schema-checks/constraints.sh) 共 78 个场景，全部符合预期）：此前各轮回归用例；Q24 锚定约束（首末锚定写入、第二个起点或终点锚定拒绝、单时段全天、锚定端带偏移拒绝、锚定例外不产生业务日）；递归 CTE（单条成环、自环 `CHECK`、依赖指向祖先或后代、父子成环、批量两条边逐条检查旧图均无环但写入后整图成环并回滚、跨目标成环、阶段先后成环与并行捷径不成环、决策依赖成环）。
- **Verified**（`java.time` 执行的算法示意 [exception-anchor.jsh](../assets/schema-checks/exception-anchor.jsh)，16 个用例）：只改时区、日界提前到 02:00、推后到 06:00 通过；推后到 08:00 首段无效、提前到 01:00 末段无效、提前到 00:30 末段无效且越界均被检出；内部缺口、内部重叠、锚定不在首段、显式偏移对时区无效均被检出；单时段全天在改日界与时区后通过；纽约夏令时开始日（23 小时，内部时刻落在 Gap）与结束日（25 小时，重复时刻用显式偏移区分，再提前日界）通过。这是算法示意，不是 Service 实现。
- **Verified**：`schema.md` 中 14 张 Mermaid ER 图经 `mmdc`（`@mermaid-js/mermaid-cli`，本机 Chrome）全部渲染成功；第 6 节字段与约束由最终 DDL 生成。
- **Unverified**（实现切片验收项）：全部 Service 与 Mapper 逻辑；递归 CTE 经 MyBatis XML 在 Spring `IMMEDIATE` 事务中的原子性、并发与回滚；触发器与部分唯一索引违例的业务错误映射；服务停止期间时钟回拨的 ID 碰撞。清单见 `schema.md` 第 8 节。

### 结案说明

需求覆盖对照表（`schema.md` 第 7 节，73 行）的核对方法：用脚本抽取本 ticket Comments 引用的全部上游 Q 编号（73 个），与对照表各行的编号比对。初稿遗漏 7 个，已补行：02 Q3、04 Q5、06 Q7、Q10、Q17、Q19、Q25。剩余两个比对差异「13 Q6、Q7」实为 Comments 中「与本 ticket Q6.2、Q7.2 一致」的引用，指本 ticket 第一轮条目，已由「13 Q32」「13 Q34」两行覆盖。此外逐项列入 Question 的 5 项必须覆盖内容、F09、ADR 0001、0005、0011。凡由 Service 或 Mapper 实现的规则都标为 Unverified。

### 第三轮对其他 ticket 的影响

- [API 草案与 MCP 工具映射](15-api-draft.md)：日界与时区变更的影响预览须列出不能覆盖新区间的作息例外；永久删除与普通清除是不同 operation；计划外活动的作废与恢复须返回冲突时段；目标删除的预览须包含作废时段造成的阻断。
- 与 [技术选型确认](13-tech-selection.md) 第六轮 Q32、Q34 的待确认项：决策依赖已在第二轮 Q13 建模为 `decision_dependency`，与任务依赖、父子、阶段先后相同，用递归 CTE 在同一 `IMMEDIATE` 写事务中对变更后的完整关系做无环校验。

### 补记：永久删除的自由文本残留（结案后，已确认选方案 1）

结案后复查发现：ADR 0011 中「用户或 AI 填写的自由文本不做内容扫描」这条例外，在第三轮汇报中没有单独提出供确认。现已确认如下，不改表结构，不重新打开本 ticket：

1. 接受残留例外：永久删除不自动改写或清理其他记录中的自由文本（决策正文、AI 说明与理由、规则正文、执行备注等），以保留草稿快照、决策等历史的完整性。
2. 删除前做有限匹配：用被删对象的当前名称及删除前从其 `field_revision` 读到的历史名称，在其他记录的用户或 AI 文本字段及其 `field_revision` 前后值中做子串匹配（Mapper XML，`instr`）。预览列出匹配到的记录、字段与必要的文本片段。
3. 不宣称扫描完整：预览必须说明名称子串匹配可能遗漏简称、旧称、代称或间接引用，未发现匹配不代表不存在残留。
4. 提示不阻断删除：用户确认后照常删除，并被明确告知部分历史记录只读、删除后其中的文字仍可能显示。
5. 该操作在界面与契约中称为「删除对象及其关联数据」；领域术语仍为「永久删除」。

已同步：[schema.md](../../../docs/design/database/schema.md) 第 4.8、5、7、8 节；[ADR 0011](../../../docs/adr/0011-operation-record-and-field-revision.md)；[API 草案与 MCP 工具映射](15-api-draft.md) Comments。验证：`instr` 对中文名称的子串匹配在 `sqlite3` 上可用，区分大小写（`Java 后端` 匹配不到 `java 后端`），这是「可能遗漏」的又一个例子；Service 与 Mapper 的匹配与预览为 **Unverified**。
- 2026-11-17 根据 [schedule 设计](36-schedule-design.md) 的用户决定，`activity_tag` 增加 `color_key`：自定义活动标签复用十种 `color/label-*` 令牌，默认十类由 `builtin_code` 决定、`color_key` 为 NULL；表级 CHECK 保证两者互斥且自定义标签必须有合法颜色键。[schema.md](../../docs/design/database/schema.md)、`schema-draft.sql` 与 `schema-checks/constraints.sh` 已同步（新增 4 个颜色键场景，共 82 个场景；DB Verified，Service Unverified）。
- 2026-11-18 根据 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 第一轮用户决定：Q5 `draft_revision` 增加 `capacity_status`、`capacity_allocatable_minutes`、`capacity_scheduled_minutes`，AI 修订写入事务内由后端计算，快照缺失、作息未配置与已配置三态由表级 CHECK 互斥（用 `IS` 比较，避免 NULL 放行），剩余派生可为负；Q4 处置意愿并入承载对象的版本域（计划项执行层或计划外活动），写入、清除、重设时承载对象版本加 1 并写 `field_revision(field_name = 'disposition')`，不改表结构；Q3 计划时段以 `timeRange` 作为一个逻辑字段比较。[schema.md](../../../docs/design/database/schema.md) 第 4.4–4.6、6、7、8 节、`schema-draft.sql` 与 `schema-checks/constraints.sh` 已同步（新增 8 个容量快照场景，共 90 个场景，原 82 个场景输出不变；DB Verified（`sqlite3` CLI），未重新经 Flyway 加载；Service Unverified）。
- 2026-11-18 根据 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 第二轮用户决定（不改表结构）：执行备注的普通清除（Q25）、开始计时与补录或恢复时段时的执行状态联动（Q22、Q23、Q34）、永久删除的幂等重放返回原成功状态（Q31）、草稿写入同时绑定草稿 ID 与版本（补充约束）。[schema.md](../../../docs/design/database/schema.md) 第 4.4–4.6 节已同步。修改后的 `schema-draft.sql` 已用锁定版本重新经 Flyway 加载（Flyway `12.4.0` + `sqlite-jdbc` `3.53.4.0`，mp-probe 副本）：49 张表、73 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空，`draft_revision` 三态 CHECK 拒绝 3 种非法组合；`constraints.sh` 90 个场景回归通过。DB Verified；Service Unverified。
- 2026-11-18 根据 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第一轮用户决定：Q10 `task_dependency` 增加 `unmet_reason`、`unmet_reason_at`（同为空或同不为空），只由 MCP `update_task` 在依赖条目上写入，时刻由服务端生成，变化计入任务版本与 `field_revision(field_name = 'dependencies')`，依赖是否满足仍实时判定；Q13 `outcome_evidence` 增加部分唯一索引 `uq_outcome_evidence_current`（每条成果条件最多一条未撤回证明），重新记录在同一事务内先撤回旧证明，撤回为独立的 Web 操作；Q12 撤销完成回到进行中、未达成、待办，不增加「完成前状态」列。[schema.md](../../../docs/design/database/schema.md) 第 6、7、8 节、`schema-draft.sql` 与 `schema-checks/constraints.sh` 已同步（新增 7 个场景，共 97 个，原 90 个场景输出不变；旧场景中 `task_dependency` 的位置式插入改为显式列名）。DB Verified（`sqlite3` CLI）；未重新经 Flyway 加载，Service Unverified。
- 2026-11-18 根据 [契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md) 第一轮用户决定 Q5：`pending_change.target_id` 改为可空，只允许尚未确认的 `RULE_CREATE`（新建长期规则提议）为 NULL，确认时在同一事务内创建规则并写入其 ID，表级 CHECK 保证其他类型与已执行的提议都有目标；SQLite 唯一索引中 NULL 互不相等，多条新规则提议互不冲突。[schema.md](../../../docs/design/database/schema.md) 第 4.7、6、8 节、`schema-draft.sql` 与 `schema-checks/constraints.sh` 已同步（新增 4 个场景，共 101 个，原 97 个场景输出不变）。DB Verified（`sqlite3` CLI）；未重新经 Flyway 加载，Service Unverified。
- 2026-11-19 根据 [契约草案：stats 与 audit](51-contract-stats-audit.md) 第二轮用户决定：Q15 `deletion_record` 增加 `owner_entity_type`（`GOAL`/`TASK`）、`owner_entity_id`（同为空或同不为空，无外键）与索引 `ix_deletion_record_owner`，记录删除阶段、里程碑与子任务时的所属对象；Q17 `review_pass` 增加 `revoked_operation_id`（撤销达标的操作，与 `revoked_at` 同为空或同不为空）；Q22 `field_revision` 增加部分索引 `ix_field_revision_parent_old`、`ix_field_revision_parent_new`（`entity_type = 'TASK' AND field_name = 'parent'`），`parent` 修订值为带引号的十进制 ID 字符串；Q16 子任务永久删除后其移入、移出条目随修订一起删除；Q21 删除作息例外为普通配置删除（写 `slots` 删除修订、保留历史、不写删除记录）。[schema.md](../../../docs/design/database/schema.md) 第 4.6、4.8、6、8 节、`schema-draft.sql` 与 `schema-checks/constraints.sh` 已同步（新增 11 个场景，共 111 个，原 101 个场景输出不变），新增 [query-plans.sh](../assets/schema-checks/query-plans.sh) 实测统计与变更历史主查询的访问路径。已用锁定版本重新经 Flyway 加载（Flyway `12.4.0` + `sqlite-jdbc` `3.53.4.0`，mp-probe 副本，离线）：49 张表、77 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空。Service 与 Mapper Unverified。
- 2026-11-19 根据 [契约草案：stats 与 audit](51-contract-stats-audit.md) 第三轮用户决定：`review_pass` 增加索引 `ix_review_pass_sequence (review_sequence_id)`，复习序列的变更历史按序列读取全部达标（含已撤销）；`pending_change.resolved_operation_id` 暂不加索引。[schema.md](../../../docs/design/database/schema.md) 第 4.11 节同时补写不完整周期的统计规则。`constraints.sh` 112 个场景的输出除索引数（77→78）外不变；`query-plans.sh` 确认走新索引；Flyway 重新加载为 49 张表、78 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空。
- 2026-11-19 根据 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第一、二轮用户决定：`snapshot_state` 的 `last_failure_reason` 改为 `last_failure_code`（枚举）与 `last_failure_detail`，增加 `stale_since_at`、`stale_by_deletion`、`stale_by_notes_excluded`（两项失效原因可并存）、`invalidation_seq`、`old_file_removed_at`、`residue_at` 及成对与互斥 CHECK，状态规则写入 `schema.md`；快照文件为 `<规划空间>/snapshot/planloom-snapshot.html`。`planning_space` 补写初始化第 4 步的单事务内容、恢复依据与已有空间的数据结构升级保护，不增列。永久删除可能出现在快照中的数据时在同一事务中标记失效（§4.8）。
- 2026-11-19 根据 [契约对账与冻结](20-contract-freeze.md) 第一轮用户决定 Q2：`draft_revision_item`、`plan_version_item` 增加 `life_title`，表级 CHECK 保证 `LIFE` 时非空且非空白、其他类型为 NULL；生成时优先复制作息活动名、没有时复制标签名，修订与版本原样继承，只在更换活动标签或重新生成计划项时重新确定；契约 `title` 读取固化名称。`schema.md` 第 4.4 节、两张表与第 7 节需求覆盖对照表、`schema-draft.sql`、`constraints.sh`（新增 7 个场景：缺失、空串、仅含制表符与换行、仅含全角空格与不换行空格、非 `LIFE` 带名称、计划版本缺失名称被拒，合法名称被接受）已同步。`trim` 默认只去空格，CHECK 显式列出空白字符（ticket 20 第二轮补充）。
