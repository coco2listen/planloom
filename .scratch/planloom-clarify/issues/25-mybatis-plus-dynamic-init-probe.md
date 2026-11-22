# 25: MyBatis-Plus 动态初始化与 Java 25 组合探针

> 已被取代（2026-11-21）：运行期动态初始化方案随 `/setup` 一并取消，见 [ADR 0015](../../../docs/adr/0015-planning-space-auto-provisioning.md)。探针中关于读写分池、`transactionMode=IMMEDIATE`、`SQLITE_BUSY` 与 Hikari 驱逐的结论仍有效。

Type: task
Status: resolved
Blocked by: None

## Question

AFK：在一次性的最小 Maven 工程（`assets/mp-probe/`，`target/` 不入库）中，用真实 SQLite 文件和正式 Flyway 迁移，验证 [技术选型确认](13-tech-selection.md) 第一轮 Q3、Q14 与第二轮 Q15–Q17 的技术假设。结论交给技术选型确认 ticket，作为 ADR 0005 定稿的依据；探针推翻假设时，先回到该 ticket 调整决策。

版本基线：Java 25（`/usr/libexec/java_home -v 25`）、Spring Boot `4.1.2`、`mybatis-plus-spring-boot4-starter` `3.5.18.1`、BOM 管理的 `sqlite-jdbc` 与 Flyway、`hutool-core` `5.8.48`、BOM 管理的 Lombok `1.18.48`。`mybatis-plus-jsqlparser` 只在业务分页确实需要时引入，并记录是否需要。依赖栈为 SQLite（存储）+ `sqlite-jdbc`（驱动）+ MyBatis-Plus（业务数据访问）+ Flyway（迁移），不引入 `JdbcClient`、JPA、Spring Data JDBC 或普通 MyBatis Starter。

主方案：唯一的 `DataSource` bean 为 Spring `AbstractRoutingDataSource`，`/setup` 前无实际目标；关闭 Boot 的 Flyway 自动配置；`/setup` 创建 `planloom.db`、用 Flyway API 迁移完成后，才设置路由目标并开放业务 API。主方案失败时再评估 `dynamic-datasource-spring-boot4-starter` `4.6.0`，不自行开发动态数据源框架；不接受以重启 Spring Boot 作为 `/setup` 后的必要步骤。

须逐项验证：

1. Java 25 + Boot 4.1.2 + MyBatis-Plus 3.5.18.1 能构建并启动。
2. 未初始化时 Spring 正常启动：路由数据源 bean 不因缺少 `targetDataSources` 而失败；`SqlSessionFactory`、Mapper 与事务管理器在没有真实数据库时完成必要初始化，且启动过程不取得数据库连接。
3. 未初始化时访问业务数据返回明确的 `NOT_INITIALIZED`。
4. `/setup` 后不重启即可用完整数据访问能力；迁移完成前，其他请求不能提前取得业务数据库连接；运行期切换路由目标的线程安全、可见性与连接使用时序须用并发请求实测。
5. Mapper CRUD、业务分页（分页插件显式指定 `DbType.SQLITE`）。
6. 乐观锁：配置 `OptimisticLockerInnerInterceptor` 并验证 `@Version` 冲突时更新 0 行，不能只加注解就宣称支持。
7. `@Transactional` 的真实回滚。
8. 每个连接上 `journal_mode=WAL`、`foreign_keys=ON`、`busy_timeout` 实际生效（`PRAGMA` 查询）。
9. SQLite `IMMEDIATE` 写事务与 Spring 事务管理器的兼容性，包括配置方式，以及只读事务是否也被串行化、能否区分。
10. 并发写入、写锁冲突（`SQLITE_BUSY`）与事务失败后的正确处理。
11. Hutool 在 Java 25 下的实际调用。
12. Lombok 在 Java 25 + Maven 下经 `annotationProcessorPaths` 正常生成代码（并记录不显式声明时的实际行为）；探针中的 MyBatis-Plus 实体与 Spring bean 用 Lombok 生成 getter、setter、构造器，CRUD 与乐观锁在此基础上通过。

结果严格区分 Verified、Unverified 与 Failed；没有执行的场景不得写成通过。不改动任何产品业务规则。

## Comments

## Answer

结论：主方案（`AbstractRoutingDataSource` 作为唯一 `DataSource` bean）成立，无需重启 Spring Boot，无需 `dynamic-datasource-spring-boot4-starter`；11 项逐项结果见下。探针推翻了技术选型确认两处隐含假设（只读事务能被路由区分、BUSY 失败后连接可安全复用），并给出已验证的修正做法。探针工程：[assets/mp-probe/](../assets/mp-probe/)（`mvn test` 的 16 个测试，`target/` 不入库）；执行环境：macOS，JDK `25.0.4.1`，Spring Boot `4.1.2`，MyBatis-Plus `3.5.18.1`，`sqlite-jdbc` `3.53.4.0`，Flyway `12.4.0`，HikariCP `7.0.2`（均由 BOM 管理），`hutool-core` `5.8.48`。

### Verified

1. **构建与启动**：Java 25 下 `mvn test` 全部通过；`package` 出的 fat jar 用 `java -jar` 启动，`/setup` 经嵌套 jar 内的 `classpath:db/migration` 完成 Flyway 迁移，业务接口可用，进程重启后对已有 `planloom.db` 再次 `/setup` 幂等成功。
   - 依赖：只加 `flyway-core`（BOM 管理）即可，Boot 4 的 Flyway 自动配置在独立模块 `spring-boot-flyway`，探针的依赖树里没有它，所以 `spring.autoconfigure.exclude` 在探针中是空操作。若以后引入 `spring-boot-starter-flyway`，须排除 `org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration`（该排除写法本身 **Unverified**）。
   - 构建环境坑：本机 `mvn` 是 jenv shim，会无视 `JAVA_HOME` 用 JDK 21，报 `release version 25 not supported`；探针用 `/opt/homebrew/bin/mvn` 加 `JAVA_HOME=$(/usr/libexec/java_home -v 25)`。构建需显式选定 JDK 25（Toolchains 或固定入口），不能依赖 shim。
2. **未初始化启动**：路由数据源 bean 以空 `targetDataSources` 创建成功；`SqlSessionFactory`、Mapper、事务管理器均创建；启动后数据源查找次数为 0、目录下没有任何 SQLite 文件；未初始化时被拒绝的请求也不会创建数据库文件。
3. **`NOT_INITIALIZED`**：路由数据源在 `determineCurrentLookupKey()` 抛 `NotInitializedException`，`@RestControllerAdvice` 沿 cause 链翻译为 HTTP 409 `{"code":"NOT_INITIALIZED"}`。经 MyBatis 与 `@Transactional` 后异常被包装（`CannotCreateTransactionException` 等），翻译必须遍历 cause 链，不能只看顶层。
4. **`/setup` 后无需重启**：`/setup` 先用独立的原始数据源（不经路由）建库并执行 Flyway，成功后才创建读写池、调用 `setTargetDataSources` + `afterPropertiesSet()`、最后写 `volatile ready`。6 个线程在 `/setup` 前后持续请求：共数千次请求，全部为 409 `NOT_INITIALIZED` 或 200，**无** `no such table`、500 或连接异常；3 个并发 `/setup` 恰好 1 个成功、其余 409 `SETUP_IN_PROGRESS`；成功后再调 409 `ALREADY_INITIALIZED`；`/setup` 失败（目标路径不可用）后保持未初始化，可重试。可见性依据是 `ready` 的 `volatile` 写在目标映射替换之后、路由键方法先读 `ready`（happens-before）；并发实测不能证明内存模型，只是未观察到违例。
5. **CRUD 与分页**：`BaseMapper` 的 insert、selectById、updateById、selectCount、deleteById、`selectPage`（30 万行种子数据，`DbType.SQLITE`）正常。**`PaginationInnerInterceptor` 不在 `mybatis-plus-extension` 里，业务分页必须引入 `mybatis-plus-jsqlparser`**（探针用 `3.5.18.1`，传递 `jsqlparser` `5.4`）；不引入时编译即失败。结论：业务分页需要，须在 ADR 0005 依赖清单中加入。
6. **乐观锁**：配置 `OptimisticLockerInnerInterceptor` 后，`@Version` 过期的 `updateById` 返回 0 行且数据未变；正确版本更新后版本加 1。注意 `insert` 不回填 DB 默认值：实体的 `version` 保持 `null`（库中为 0），调用方须重新查询或在实体上初始化为 0。
7. **事务回滚**：`@Transactional` 内抛异常，插入与计数更新均回滚；违反外键（`SQLITE_CONSTRAINT_FOREIGNKEY`）时整个事务回滚；外键确实生效。
8. **每连接 PRAGMA**：用 `SQLiteConfig`（WAL、`enforceForeignKeys`、`busy_timeout`、`transactionMode`）构造 `SQLiteDataSource`，再包 Hikari；读写两个池各取满 4 条连接逐条 `PRAGMA` 查询：`journal_mode=wal`、`foreign_keys=1`、`busy_timeout=5000`；读池另加 `connectionInitSql=PRAGMA query_only=ON`，4 条连接均为 `query_only=1`，写池为 0。
9. **`IMMEDIATE` 与 Spring 事务**：
   - sqlite-jdbc 在 `setAutoCommit(false)` 时执行 `BEGIN IMMEDIATE`（堆栈为 `SQLiteConnection.setAutoCommit`），所以 `transactionMode=IMMEDIATE` 的池里每个 Spring 事务（含只读事务）都在开始时抢写锁，被串行化。
   - 对照：持有 1000 ms 写事务时，同一写池里的只读事务被阻塞 876 ms；第二个写事务等待 871 ms，符合预期。
   - **默认路由无法区分只读事务**：`DataSourceTransactionManager.doBegin` 取连接时，`TransactionSynchronizationManager` 的只读标志尚未设置，只读事务被路由到写池。
   - **`LazyConnectionDataSourceProxy` 能区分，但不可采用**：它让只读事务进入读池，但 BUSY 之后会泄漏池连接（见 10 的 Failed 项）。
   - **采用方案**：自定义 `DataSourceTransactionManager`，在 `doBegin` 前后用 `ThreadLocal` 传递 `definition.isReadOnly()`，路由键优先读它、其次读 `TransactionSynchronizationManager`。结果：只读事务进入读池（`query_only=1`），写事务持锁 1000 ms 期间只读事务耗时 1 ms、非事务读 1 ms；读池内写入被拒，`SQLITE_READONLY`，数据未变；写事务之间仍串行。无事务的 Mapper 调用走写池的自动提交连接，不抢写锁。
10. **并发写与 `SQLITE_BUSY`**：
    - 写池 4 条连接、16 线程各 25 次读改写事务：400 次全部成功、计数精确增加 400、无异常（约 65–95 ms，`busy_timeout=5000`）。
    - `busy_timeout=200` 时写锁被占：失败请求约 240 ms 后抛 `CannotCreateTransactionException`，根因 `SQLiteException` `SQLITE_BUSY`（发生在开始事务时），数据无半写；持锁事务完成后连接池 `active=0`，后续 50 次写成功；应用层重试 2 次后成功。
    - **读升级写**：DEFERRED 事务先读、另一连接提交写入后，原事务再写，**0 ms 立即** `SQLITE_BUSY`，不受 `busy_timeout` 约束，这是写事务必须用 `IMMEDIATE` 的依据。扩展结果码未开启，只返回 `SQLITE_BUSY`，不是 `SQLITE_BUSY_SNAPSHOT`。
11. **Hutool**：Java 25 下 `StrUtil`、`CollUtil`、`Convert`、`IdUtil`、`DateUtil`、`BeanUtil.copyProperties/beanToMap`、`ReflectUtil.getFieldValue/setFieldValue`（对业务类）、`FileUtil` 读写中文，均无报错。

### Failed（已找到修正做法）

1. **BUSY 后连接带伤复用（`sqlite-jdbc` + HikariCP 默认行为）**：`BEGIN IMMEDIATE` 因锁超时失败后，连接保持 `getAutoCommit()=false` 却没有活动事务，Hikari 不知情，把它交给下一个借用者，随后任何提交都报 `SQLITE_ERROR cannot commit - no transaction is active`（纯 JDBC 与 Hikari 均复现，见 `PoisonTest`）。修正：Hikari 的 `exceptionOverrideClassName` 指向 `SQLExceptionOverride`，对 `SQLITE_BUSY`（`errorCode & 0xff == 5`）返回 `MUST_EVICT`，验证下一位借用者拿到新连接、`autoCommit=true`，`BusyIT` 通过。注意：该接口内嵌枚举叫 `Override`，会遮蔽 `java.lang.Override`，实现类上要写 `@java.lang.Override`，否则编译报 `Unresolved compilation problem`。
2. **`LazyConnectionDataSourceProxy` 泄漏连接**：同样的 BUSY 场景，失败调用后池的 `active` 不归零（`LazyLeakIT`：持锁者结束后 `active=1`），连续发生会耗尽连接池。结论：不采用该代理，改用上面的事务管理器方案。

### Unverified

- 进程被杀或断电时迁移中途的恢复行为，以及迁移失败后重试的行为（探针只测了「路径不可用」导致的 `/setup` 失败，没有测 SQL 迁移中途失败）。
- 4 条写连接、更高线程数或更长事务下的 `SQLITE_BUSY` 频率；探针的 400 次写只有约 70 ms，没有压力意义。
- 启动时已存在 `planloom.db` 如何自动激活：探针只测了重启后再次 `/setup`，产品层「启动即激活」的流程由后端第一切片设计。
- `spring-boot-starter-flyway` 并存时的排除写法（见上 1）。
- launchd 拉起的 JVM、MCP 进程等其余环境，属其他 ticket。

### 对其他 ticket 的影响

- [技术选型确认](13-tech-selection.md)：ADR 0005 须写入：主方案成立；业务分页依赖 `mybatis-plus-jsqlparser`；写事务 `IMMEDIATE`、读事务经事务管理器路由到只读的 DEFERRED 池；Hikari 在 `SQLITE_BUSY` 时驱逐连接；不采用 `LazyConnectionDataSourceProxy`；构建须显式选 JDK 25。启动命令建议加 `--enable-native-access=ALL-UNNAMED`：不加时 Java 25 在加载 `sqlite-jdbc` 本地库时输出 `WARNING: java.lang.System::load has been called by org.sqlite.SQLiteJDBCLoader`（`java -jar` 实测，加参数后警告为 0 行），launchd plist 的 JVM 参数需同步。
- [数据库设计](14-database-design.md)：版本列 `INTEGER NOT NULL DEFAULT 0` 可用，实体侧须处理 `insert` 不回填；写事务一律经 `@Transactional`，只读查询用 `@Transactional(readOnly = true)`。
- [自主实现规则与交付切片](22-afk-rules-and-slices.md)：后端第一个切片须带入上面的 Failed 项修正与 Unverified 项。
