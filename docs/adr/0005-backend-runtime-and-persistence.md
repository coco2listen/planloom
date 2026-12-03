# 后端采用 Spring Boot 4.1 + Java 25 + SQLite + MyBatis-Plus，数据库在运行期初始化

状态：「数据库在运行期初始化」部分已由 [ADR 0015](0015-planning-space-auto-provisioning.md) 取代；技术栈、读写分池与事务规则仍有效。

后端是单机、单用户的本地服务，数据是一个放在规划空间里的 SQLite 文件。决定：Spring Boot 4.1 稳定版本线（当前 `4.1.2`，不采用未 GA 的 4.2）、Java 25 LTS（不因本机装有 Java 27 而采用非 LTS）、SQLite + `sqlite-jdbc` 存储、Flyway 迁移、**业务数据访问一律用 MyBatis-Plus**（`mybatis-plus-spring-boot4-starter` `3.5.18.1`），不引入 `JdbcClient`、JPA、Spring Data JDBC 或普通 MyBatis Starter。`sqlite-jdbc` 是 MyBatis-Plus 与 Flyway 共用的驱动，两者不能互相替代。精确版本与依赖清单见 [技术选型确认](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/13-tech-selection.md) 第二轮 Q15；探针依据见 [MyBatis-Plus 动态初始化与 Java 25 组合探针](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/25-mybatis-plus-dynamic-init-probe.md)。

> 已被取代：本段「运行期初始化」的决定已由 [ADR 0015](0015-planning-space-auto-provisioning.md) 取代（服务启动时自动建库，删除 `/setup` 与 `NOT_INITIALIZED`，读写分池路由保留）。以下保留原决策供追溯。

服务启动时用户可能尚未完成 `/setup`，此时没有数据库。决定：Spring `AbstractRoutingDataSource` 作为唯一 `DataSource` bean，`/setup` 前没有实际目标，关闭 Boot 的 Flyway 自动配置；`/setup` 用不经路由的独立数据源建库并执行 Flyway，成功后才设置路由目标并开放业务 API，全程不重启 Spring Boot。未初始化时业务请求返回 HTTP 409 `NOT_INITIALIZED`。该方案已由探针在真实 SQLite 文件与正式迁移上实测成立，因此不引入 `dynamic-datasource-spring-boot4-starter`。

## Consequences

- 写事务使用 `transactionMode=IMMEDIATE`，开始时即取得写锁，避免 DEFERRED 事务读升级写时立即失败的 `SQLITE_BUSY`（探针实测 0 ms 失败，不受 `busy_timeout` 约束）。每个连接都带 WAL、外键约束与 `busy_timeout`。
- 读写分池：只读事务进入带 `PRAGMA query_only=ON` 的读池，写事务进入写池。默认路由无法区分只读事务（取连接时只读标志尚未设置），因此用自定义 `DataSourceTransactionManager` 在 `doBegin` 前后传递 `definition.isReadOnly()`，路由键优先读它。不采用 `LazyConnectionDataSourceProxy`：它在 `SQLITE_BUSY` 之后泄漏池连接，连续发生会耗尽连接池。
- `SQLITE_BUSY` 使 `BEGIN IMMEDIATE` 失败后，连接会保持 `autoCommit=false` 却无活动事务，被 Hikari 交给下一个借用者，随后提交报 `cannot commit - no transaction is active`。Hikari 须配置 `exceptionOverrideClassName`，对 `SQLITE_BUSY` 返回 `MUST_EVICT`（实现类上写 `@java.lang.Override`，因该接口内嵌枚举 `Override` 会遮蔽 `java.lang.Override`）。
- [草稿退役](https://github.com/coco2listen/planloom/issues/50)后，只有正式计划版本列表使用 `PaginationInnerInterceptor`（`DbType.SQLITE`）及 `mybatis-plus-jsqlparser`。按[存储清理票据](https://github.com/coco2listen/planloom/issues/51)，该列表将改用按计划 ID、排他游标、版本倒序和绑定的 SQLite `LIMIT` 查询，并移除分页插件与依赖。乐观锁用 `OptimisticLockerInnerInterceptor` 与 `@Version`；`insert` 不回填数据库默认值，实体的 `version` 须初始化为 0 或重新查询。
- （已被取代：`NotInitializedException` 随运行期初始化删除，见 [ADR 0015](0015-planning-space-auto-provisioning.md)）异常翻译须遍历 cause 链：经 MyBatis 与 `@Transactional` 后 `NotInitializedException` 会被包装，只看顶层异常会漏判。
- 构建须显式选定 JDK 25（Maven Toolchains 或固定入口）：本机 jenv shim 的 `mvn` 会无视 `JAVA_HOME` 使用 JDK 21。JVM 启动参数加 `--enable-native-access=ALL-UNNAMED`，否则 Java 25 加载 `sqlite-jdbc` 本地库时输出警告；launchd plist 须同步（[ADR 0008](0008-local-service-launchd-and-request-protection.md)）。
- 若以后引入 `spring-boot-starter-flyway`，须排除 `FlywayAutoConfiguration`；该排除写法 **Unverified**。
- 语义匹配时优先使用 Hutool（至少 `hutool-core`），替换前核对空值、时间和边界行为；其余按需使用 JDK 或 Spring 的现成能力。样板成员使用 Lombok 或 record。
- 常规 CRUD、存在性和计数使用 BaseMapper；按主键调用 `selectById`，单表条件统一使用 `Wrappers.<实体类型>query()` 与字符串列名。每条业务查询最多读取两张表，计入子查询、CTE 和集合分支。复杂两表查询可保留 Mapper XML 并记录原因。超限查询由 ServiceImpl 在同一事务内拆分，收集关联键后用 IN 批读，合并时保持缺失关联、排序、去重和分页语义。
- **Unverified**：进程被杀或断电时迁移中途的恢复、SQL 迁移中途失败后的重试；更高并发与更长事务下 `SQLITE_BUSY` 的频率；启动时已存在 `planloom.db` 的自动激活流程（交给后端第一个切片设计；已由 [ADR 0015](0015-planning-space-auto-provisioning.md) 的启动时幂等建库取代）。
- （已被取代：改为启动时自动升级、不需用户确认，失败时降级，见 [ADR 0015](0015-planning-space-auto-provisioning.md)）接入或启动时数据库版本落后于程序：须经用户确认后升级，迁移前用 `VACUUM INTO` 生成临时备份并做完整性检查，Flyway 只 `validate` 与 `migrate`，不自动 `clean`、`repair` 或改写迁移历史，迁移后做完整性、外键与结构检查，成功后移除临时备份；版本高于程序或无法读取时拒绝（[契约草案：setup、settings、snapshot 与 integration](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/52-contract-setup-settings.md) 第二轮 Q16，启动时的落地见 [自主实现规则与交付切片](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/22-afk-rules-and-slices.md)）。**Unverified**。

## Considered Options

- `JdbcClient` 手写 SQL（检索 ticket 的原推荐）：依赖最少、行为透明，但通用 CRUD、分页与条件构造都要自己写。用户要求优先成熟框架、不重复造轮子，因此改用 MyBatis-Plus。
- `dynamic-datasource-spring-boot4-starter` `4.6.0`：主方案失败时的备选。主方案实测成立，不需要。
- 以重启 Spring Boot 作为 `/setup` 后的必要步骤：被明确否决。（`/setup` 已由 [ADR 0015](0015-planning-space-auto-provisioning.md) 删除。）
- JPA、Spring Data JDBC：与手写 SQL 控制写锁与事务模式的需求不匹配，且与 MyBatis-Plus 重复。
