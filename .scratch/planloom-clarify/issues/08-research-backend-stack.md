# 08: 后端技术栈检索

Type: research
Status: resolved
Blocked by: None

## Question

按一手资料检索：当前稳定的 Spring Boot 版本线；单人本地优先场景下的数据库选项（SQLite、H2、嵌入式 PostgreSQL 等）在事务、并发、乐观锁、备份与 Spring 支持方面的比较；迁移工具（Flyway、Liquibase）；乐观锁（版本号）与幂等键的常见实现方式。按业务适配度、维护活跃度、社区成熟度、引入成本比较，给出推荐与理由，不做最终决定。

## Answer

详情见分支 `research/backend-stack` 上的 `.scratch/planloom-clarify/research/backend-stack.md`（提交 `4b03362`）。推荐（待技术选型确认 ticket 决定）：

- Spring Boot `4.1.x`（当前 `4.1.2`，开源支持至 2027-07-31，要求 Java 17–27）；`4.2.x` 仍为 RC。
- SQLite（`sqlite-jdbc`，WAL）+ Flyway（Boot 管理版本）+ `JdbcClient` 手写 SQL。只有 Spring Boot 进程打开数据库文件，单写者限制不构成问题；备份用 `VACUUM INTO`。
- 耦合：选 SQLite 基本只能用 `JdbcClient`（Spring Data JDBC 无 SQLite 方言）；要用 Spring Data JDBC 则改 H2，代价是引擎升级需导出再导入。
- 排除 Derby（已退役）、HSQLDB（不活跃）、zonky embedded-postgres（仅测试用途）、Liquibase 5.x（FSL 许可证）。
- 乐观锁用 `version` 列条件 `UPDATE`；幂等键单表唯一约束，参考 IETF `Idempotency-Key` 草案 -08（处理中重试 409，同键不同请求体 422）。
- 未验证：未实际跑通 Boot 4.1 + SQLite + Flyway。待后续设计：「同字段冲突」无法靠行级 `version` 区分，交数据库设计与 API 草案 ticket。
