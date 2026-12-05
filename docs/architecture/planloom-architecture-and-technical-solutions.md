# Planloom 架构与技术方案分析

> 事实基线：`74c3e91f`（2026-12-04），工作区只有 `GLOSSARY.md`、`docs/design/frontend/DESIGN.md`、`docs/product/requirements.md` 三处未提交文档修改，未改动源码。本文只做静态检索与架构归纳，未执行构建、测试或运行期验证；涉及“已验证”的表述均指仓库中已有测试与期望快照，而不是本次重新执行的结果。

> 发行打包、launchd 和独立 AI 集成安装器已按 [#87 T03](https://github.com/coco2listen/planloom/issues/91) 退役。源码运行与通知构建步骤见 [README](../../README.md)。

## 0. 结论摘要

Planloom 的技术含量集中在三条主线，而不是模块数量本身：

1. **本地单文件数据的安全生命周期**：启动时自举 SQLite、升级前备份与原子发布、失败降级、空间搬迁、launchd 托管。
2. **可解释、可追溯的时间事实链**：业务日界与 DST、有效作息、正式计划快照、执行时段、按发生时归属的目标投入、复习达标。
3. **跨渠道受控写入**：Web 同源 CSRF、MCP Bearer Token、`@McpTool` 路由级渠道声明、MCP 重大变更只能生成待确认提议、字段级修订与写入结果读回。

技术栈基线：Spring Boot `4.1.3`、Java 25、MyBatis-Plus `3.5.18.1`、SQLite（WAL + 外键 + `busy_timeout`）、Flyway、Spring Security，前端 React 19 + Vite + TanStack Router/Query，MCP 使用 `@modelcontextprotocol/server` + stdio。

从实现规模看，当前是“**小型单体 + 重业务内核 + 强测试资产**”的形态：后端约 641 个 Java 源文件、29 个 Flyway 迁移；前端 97 个 Playwright spec、37 张期望视觉 PNG（`web/tests` 共 69 张 PNG）、485 个 JSON 期望快照；MCP 暴露 70 个工具，HTTP 契约 181 个 operation。复杂度不在 Spring Boot 本身，而在业务规则和时间模型。

初步判断：

- **应保留**：规划空间事务性升级、业务日固化、正式计划整份快照、执行时段全局不重叠、历史归属物化、审计与预览依据、Web/MCP 渠道隔离。
- **应简化**：MCP 70 个工具的工具面、`toResult` 同时返回文本与结构化内容的重复、作息自动保存的六状态恢复机、`pending_change` 与 `previewBasis` 两套确认协议的重叠、Java 与 CLI 两份 launchd/plist 管理。
- **应修正或验证**：单连接池与 `busy_timeout`/Hikari 超时不匹配导致的长事务阻塞；MyBatis-Plus 乐观锁在大量 `UpdateWrapper` 写入中实际未生效；`BusinessDayService.fix` 的无界回填；跨进程写入没有工作区级排他锁；`EXPECTED_SKILLS = 2` 与三项 Skill 不一致；文档与源码的少量漂移。

本文的取舍标准不是“机制看起来是否高级”，而是它是否对应一个可验证的业务不变量：业务日归属不漂移、历史版本不被改写、执行时段不重叠、目标投入可按发生时还原、AI 不能绕过用户确认、失败写入不产生半成品。不能对应到这些不变量的配置、抽象和状态，都应优先考虑删除或简化。

## 1. 系统全景

### 1.1 运行形态

```mermaid
flowchart LR
  B[浏览器 SPA] -->|同源 /api + CSRF| S[Spring Boot 本地服务]
  C[Codex / Claude Code] -->|MCP stdio| M[MCP 适配进程]
  M -->|HTTP /api + Bearer| S
  L[launchd] -->|RunAtLoad / bootstrap| S
  S -->|MyBatis-Plus| D[(planloom.db)]
  S -->|读取/写入| H[~/Library/Application Support/Planloom]
  S -->|轮询到期边界| N[Planloom Notifications.app]
```

- 服务只监听 `127.0.0.1`，端口与规划空间位置来自应用目录的 `config.json`，不是 `application.yml`。见 [LocalEnvironment.java](../../server/src/main/java/com/planloom/config/LocalEnvironment.java#L39)。
- Web、MCP、定时任务共享同一个 Spring 上下文和同一个业务连接池。
- MCP 是纯协议适配层，不直接访问数据库；所有业务校验仍在 Spring 服务中。
- launchd 只负责进程生命周期；手动启动与登录后启动通过 plist 是否位于 `~/Library/LaunchAgents` 区分，不使用 `KeepAlive`。见 [LaunchConfiguration.java](https://github.com/coco2listen/planloom/blob/74c3e91f/server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java#L51)。

### 1.2 一条完整调用链：创建正式计划首版

1. `DayPlanController.createDayPlan` 接收下一业务日期的完整计划项。
2. `DayPlanServiceImpl.createDayPlan` 校验日期只能是 `currentDate + 1`，且该日没有正式计划，见 [DayPlanServiceImpl.java:310](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java#L310)。
3. `BusinessDayService.fix` 固化业务日区间；`ScheduleService.effectiveDay` 解析当日有效作息。
4. `conflicts(...)` 统一计算时间重叠、容量、固定占用、休息、依赖、可排程性等冲突。
5. `audit.operation("createDayPlan", true, now)` 写入操作记录。
6. `appendPlanVersion(...)` 在一个事务中写入 `day_plan` 当前版本号、`plan_version` 表头和整份 `plan_version_item` 快照，见 [DayPlanServiceImpl.java:1643](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java#L1643)。
7. `ExecutionService.initialize` 为每个计划项建立独立的执行状态行。
8. 任一步失败，业务日固化、计划、快照、审计、执行状态一起回滚。

这条链体现了整个系统的核心设计：**计划是版本化快照，执行是另一条独立事实链，审计与业务写入同事务**。

### 1.3 模块职责与数据所有权

| 模块 | 主要职责 | 关键表 |
|---|---|---|
| `setup` | 规划空间定位、建库、升级、搬迁、降级 | `planning_space` |
| `settings` | 业务时区、日界、业务日固化、启动方式、健康 | `day_boundary_setting`、`business_day`、`day_boundary_revision` |
| `schedule` | 基础模板、星期覆盖、单日例外、活动标签 | `schedule_template_version`、`schedule_template_slot`、`schedule_exception*`、`activity_tag` |
| `dayplan` | 正式计划、计划项身份、版本快照、排程冲突 | `plan_item`、`day_plan`、`plan_version`、`plan_version_item` |
| `execution` | 执行状态、执行时段、计划外活动、计时、处置意愿 | `plan_item_execution`、`execution_segment`、`unplanned_activity`、`quick_feedback`、`disposition` |
| `task` | 任务、依赖、归属、历史归属更正、条目集合 | `task`、`task_goal_link`、`task_goal_period`、`execution_segment_goal`、`attribution_correction` |
| `goal` | 目标、阶段图、里程碑、成果条件与证明 | `goal`、`phase`、`phase_precedence`、`milestone`、`outcome_condition`、`outcome_evidence` |
| `repetition` | 复习序列、轮次、达标、学习完成 | `review_sequence`、`review_pass` |
| `pendingchange` | MCP 重大变更提议、确认、失效 | `pending_change` |
| `rule` / `decision` | 长期规则及范围、决策及依赖 | `rule`、`rule_goal`、`decision*` |
| `audit` | 操作记录、字段修订、删除记录、历史读取 | `operation_record`、`field_revision`、`deletion_record` |
| `stats` | 按计划版本、执行时段、历史归属实时聚合 | 无自有表，Mapper XML 聚合 |
| `integration` | AI 集成状态与安装子进程 | 无自有表，以客户端实际配置为准 |

### 1.4 数据库设计基线

- **迁移是唯一结构事实**：29 个 Flyway 迁移，历史脚本不重写；升级时先校验已应用迁移的校验和，再追加新版本。[schema.md](../design/database/schema.md) 与迁移同步维护。
- **外键全部 `ON DELETE RESTRICT`**：不使用级联删除；删除顺序与阻断条件由 Service 在同一写事务中显式处理，数据库约束兜底。
- **状态用 `TEXT + CHECK`，不用状态机框架**：枚举值由 `CHECK` 锁定，转换由 Service 的显式方法校验。
- **不可变与不变量交给触发器**：`plan_version` / `plan_version_item` 禁止 UPDATE/DELETE；`business_day` 固化区间连续；`execution_segment` 全局不重叠且最多一个运行中计时；`review_pass` 同轮最多一条有效达标。
- **审计是业务表而不是影子库**：`operation_record` + `field_revision` + `deletion_record` 与业务写入同事务；正式计划用整份快照，不重复写入字段修订。
- **多态引用没有外键**：`field_revision`、`deletion_record`、`pending_change` 通过 `entity_type + entity_id` 关联；完整性由写入服务保证，读取时按 `deletion_record` 标记已删除。

## 2. 技术方案逐项分析

### 2.1 规划空间自举、升级、降级与搬迁

**业务需求。** 用户双击安装后应直接打开可用页面，不经历 `/setup` 引导；已有数据库必须安全升级，失败不能破坏原库；位置不可用时要能进入设置页恢复；更换数据目录不能丢数据。

**设计方案。** 用 `SmartInitializingSingleton` 在 Web 服务器开始接收请求前完成同步准备，而不是在首个请求时懒加载。准备流程分三种情况：空目录建库、已有库校验后升级、异常时降级。升级采用“候选文件”策略：先 `VACUUM INTO` 备份，再在候选库上 Flyway `validate + migrate`，检查完整性、外键和必要配置，最后原子替换原文件；原库在成功前不被改写。空间搬迁通过 `config.json` 中的待处理记录与启动时状态机完成，避免运行期热切换数据源。

**具体实现。** [PlanningSpaceServiceImpl.java:68](../../server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java#L68) 是入口；[prepare](../../server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java#L146) 决定建库/升级/降级。[WorkspaceDatabase](../../server/src/main/java/com/planloom/setup/service/impl/WorkspaceDatabase.java) 负责 `inspect`、`migrate`、`backup`、`verifyUpgrade`、`enable`；[WorkspaceUpgrade](../../server/src/main/java/com/planloom/setup/service/impl/WorkspaceUpgrade.java) 负责 staging、候选库、原子 `createLink`/`move`；[WorkspaceRelocation](../../server/src/main/java/com/planloom/setup/service/impl/WorkspaceRelocation.java) 负责搬迁与清理。数据库不可用时，`WorkspaceDataSource.available()` 为假，[SecurityConfig](../../server/src/main/java/com/planloom/config/SecurityConfig.java#L159) 仍放行少量设置/健康路由，其余业务 API 返回 503。

**实现效果。** 现有测试资产包括 [PlanningSpaceStartupTest](../../server/src/test/java/com/planloom/setup/PlanningSpaceStartupTest.java)、[PersistenceRoutingTest](../../server/src/test/java/com/planloom/setup/PersistenceRoutingTest.java)、启动脚本 `server/src/test/runtime/workspace_startup.py` 及其期望 JSON，以及 `workspace-recovery`、`workspace-availability` 等浏览器用例。升级路径还由 29 个 Flyway 迁移和 `ExecutionMigrationTest` 覆盖。**本次未执行这些测试。**

**方案评估。** 这是必要复杂度，且实现质量高于普通本地项目：候选库、完整性检查、外键检查、原子发布、降级路由都不是装饰。需要讨论的点：

- `prepare` 对“目录非空”的判断是严格的，任何非 staging 文件都会导致降级；macOS 的 `.DS_Store` 也可能触发。见 [PlanningSpaceServiceImpl.java:157](../../server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java#L157)。可考虑只忽略已知元数据文件，或在设置页给出“非空目录”的具体文件名。
- `WorkspaceUpgrade.finish` 的清理失败会留下 staging/backup 并把路径显示到设置页，这是合理的安全策略，但状态字段较多，建议补一个状态迁移表测试。
- 搬迁、启动方式、集成安装都通过“重启后生效”绕开热切换，这是正确的简化；不要为了体验引入运行期数据源热替换。

### 2.2 SQLite 单连接持久化、事务与业务时钟

**业务需求。** 单人本地应用仍有多个并发来源：浏览器请求、MCP 请求、400ms 定时通知检查、健康探针。SQLite 只有一个写者，Web 与 MCP 可能同时写计划、执行和审计，必须避免 `SQLITE_BUSY`、部分提交和跨模块事务断裂。

**设计方案。** 业务数据源固定为 **HikariCP 最大连接数 1**，所有业务读写串行化；SQLite 开启 WAL、外键、1500ms `busy_timeout`；Spring `DataSourceTransactionManager` 管理 `DEFERRED` 事务，提交失败回滚；健康探针与通知使用 `ScopedValue` 标记的 100ms 短等待，避免长时间占住唯一连接。业务当前时刻统一来自注入的 `Clock`，请求内只采样一次。

**具体实现。** [SqliteDataSources.java:21](../../server/src/main/java/com/planloom/config/SqliteDataSources.java#L21) 配置 WAL/外键/忙等待，[SqliteDataSources.java:34](../../server/src/main/java/com/planloom/config/SqliteDataSources.java#L34) 设 `maximumPoolSize(1)`。[WorkspaceDataSource](../../server/src/main/java/com/planloom/config/WorkspaceDataSource.java) 把数据库文件与连接池作为一个 `Mount` 发布，[withShortConnectionWait](../../server/src/main/java/com/planloom/config/WorkspaceDataSource.java#L91) 通过 `HikariPool#getConnection(timeout)` 实现短等待；[healthy](../../server/src/main/java/com/planloom/config/WorkspaceDataSource.java#L101) 在唯一连接忙时沿用最近结果。事务管理器见 [PersistenceConfig](../../server/src/main/java/com/planloom/config/PersistenceConfig.java)。时钟见 [BusinessClockConfig.java:38](../../server/src/main/java/com/planloom/config/BusinessClockConfig.java#L38)，请求内复用见 [RequestClock](../../server/src/main/java/com/planloom/config/BusinessClockConfig.java#L71)。通知采样见 [ExecutionDeadlineNotification.java:67](../../server/src/main/java/com/planloom/execution/service/impl/ExecutionDeadlineNotification.java#L67)。

**实现效果。** 并发和事务一致性由单连接 + 同一事务保证；`DayPlanContractTest` 中的并发创建只成功一次、并发复习达标只推进一次、跨日执行回滚、永久删除审计失败回滚等用例，都是针对这条链的。`RequestClockContractTest` 验证一次请求只采样一次。**未执行。**

**方案评估。** 单写者是 SQLite 的正确选择，但“最大连接数 1”与 WAL 的能力并不匹配：SQLite 官方文档说明 WAL 允许读不阻塞写、写不阻塞读，只有单写者限制；当前实现把读也串行化了，代价是读请求会排在写事务之后。对单人工具通常可接受，但需要明确这是**有意牺牲读并发换取实现简单**，而不是“WAL 带来的并发”。

更值得讨论的是：

- `busy_timeout=1500ms` 与 Hikari `connectionTimeout=2500ms` 不是同一层超时：外部进程持锁超过 1.5s 时，业务语句会先抛 `SQLITE_BUSY`，而不是等 Hikari。需要明确失败语义并补一条外部竞争测试，或把 `busy_timeout` 调到与请求超时匹配。
- `withShortConnectionWait` 依赖 Hikari 内部 `HikariPool` 类型转换；这是对连接池实现的耦合。若保持单连接，可考虑把健康/通知改成“最近一次已知状态 + 低频探针”，或给探针单独一条只读连接，避免内部 API。
- MyBatis-Plus 的 `@Version` 只对 `updateById(entity)`、`update(entity, wrapper)` 等内置方法生效；仓库大量写入使用 `UpdateWrapper.set("version", ...)`，见 `grep` 统计的 16 处手动版本写入。此时 SQL 没有 `WHERE version = ?`，真正的并发保护来自单连接串行化。跨进程（例如用户绕过 launchd 直接跑第二个 JAR、或在外部用 SQLite 工具写入）时，读-改-写仍可能丢更新。建议二选一：所有受保护写入统一走带版本条件的 SQL；或在启动时对规划空间加进程级排他锁，明确只允许一个服务实例。
- `@Version` 目前只加在可变实体上，`Task`、`Goal`、`Rule` 等 record 用手工版本号，这是两套机制。可以保留，但应在代码结构文档中说明“SQL 乐观锁”和“业务版本号”的边界，避免后来者误以为 record 也受插件保护。

### 2.3 业务日期、有效作息与 DST 解析

**业务需求。** 晚睡用户在 00:30 仍应把活动归到“昨天”，跨午夜活动不能拆分耗时；日界和时区可配置且只对未来生效；周模板、星期覆盖、单日例外要能组合；夏令时的 23h/25h 业务日、缺失时刻和重复时刻都要有确定语义。

**设计方案。** 两层模型：

1. **业务日区间**：`day_boundary_setting` 保存日界/时区的生效历史；`business_day` 只在日期首次被正式计划、执行、计划外活动或复习达标引用时固化，保存实际 `start_at/end_at`。未固化日期按配置历史实时计算。修改配置时在事务内计算生效日期，检查区间连续、已固化日期不被改写、受影响的作息例外仍合法。
2. **有效作息**：按“单日例外 > 星期覆盖 > 基础模板”解析。基础模板以保存时刻作为版本生效点；当天例外从保存时刻生效，未来例外锚定到目标业务日起点，从而覆盖整日。一天内可能跨越多个模板/例外版本，所以按 `effective_at` 把业务日切成若干 slice，每个 slice 解析本地时段并裁剪到业务日边界。跨午夜的时段通过“continuedFrom/continuesUntil”和锚定端表达。

**具体实现。** [BusinessDayServiceImpl.java:68](../../server/src/main/java/com/planloom/settings/service/impl/BusinessDayServiceImpl.java#L68) 的 `currentDate` 先查已固化区间，未命中再按配置计算；[fix](../../server/src/main/java/com/planloom/settings/service/impl/BusinessDayServiceImpl.java#L128) 固化并补齐区间；[resolve](../../server/src/main/java/com/planloom/settings/service/impl/BusinessDayServiceImpl.java#L183) 用 `ZoneRules#getValidOffsets` 区分 Gap/Overlap。[BusinessDaySettingsServiceImpl.java:89](../../server/src/main/java/com/planloom/settings/service/impl/BusinessDaySettingsServiceImpl.java#L89) 在写事务中校验并保存新配置。作息主流程在 [ScheduleServiceImpl.java:204](../../server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java#L204) 的 `effectiveDay`、[effectiveDays](../../server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java#L260) 和 [effectiveDay(day,...)](../../server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java#L292)；本地时段解析、缺口与锚定在 [ScheduleSlots](../../server/src/main/java/com/planloom/schedule/service/impl/ScheduleSlots.java)。

**实现效果。** `ScheduleContractTest` 覆盖跨日界模板继续、空星期覆盖、日界变更重锚、DST 重复墙上时间、例外随保存时刻生效；浏览器测有 `schedule-dst.spec.ts`、`dayplan-schedule.spec.ts`。`business_day` 触发器保证固化区间连续；`plan_version_item` 触发器保证开始时刻落在所属业务日。**未执行。**

**方案评估。** 这是全项目最合理的复杂设计之一：业务日必须显式固化，不能事后用“时间戳减固定小时”推导；Java `ZonedDateTime` 的 Gap 前移、Overlap 取较早偏移与官方语义一致。需要关注：

- `fix(date)` 会从最早/最晚固化日逐日补齐到目标日期，没有范围上限。如果用户在计划外活动或复习达标中把日期回填到很早的日期，可能在一个事务里插入大量 `business_day` 行并长时间占用唯一连接。建议对可操作日期范围设业务上限，或把“补齐”改为区间批量插入 + 边界检查。
- 模板版本与例外修订都使用 `effective_at`，但模板还额外有 `superseded` 标志；两套“版本”语义相近但不同，建议在数据库设计文档中画一张“版本生效时序图”，避免后续把 `superseded` 误用到例外。
- `page()` 返回最近一次保存的模板，而 `effectiveDay()` 返回当前生效的模板；存在未来版本时，作息页与日计划可能显示不同内容。当前这可能是刻意设计（让用户看到刚保存的配置），但缺少显式提示，建议在页面上标注“自某时刻生效”。

### 2.4 正式计划版本快照与排程校验

**业务需求。** 用户和 AI 都会改计划；历史版本必须可追溯；执行事实不能因为改计划而丢失；删除计划项要能在历史中还原；跨午夜、固定占用、休息、依赖、任务可排程性等冲突必须在写入前统一校验。

**设计方案。** 采用“**稳定身份 + 整份快照**”：

- `plan_item` 只是计划项的稳定身份，不保存当前时间。
- 每次有实际变更的计划层写入生成新的 `plan_version` 和完整的 `plan_version_item` 快照；`day_plan.current_version_no` 指向当前版本。没有实际字段变化时只记录操作、不产生新版本。
- `plan_version` 与 `plan_version_item` 由触发器禁止 UPDATE/DELETE，历史不可改写。
- 当前计划不是一张可变的 `plan_item` 表，而是当前版本的快照；读取时按版本号取快照。
- 每次修改在同一个事务中写入计划版本、审计、执行初始化；失败整组回滚。

**具体实现。** 读取入口 [DayPlanServiceImpl.java:203](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java#L203)；首版创建 [createDayPlan:310](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java#L310)；单项变更 [applyPlanItemChange:373](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java#L373)；整天重排 [applyDayPlanReplan:386](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java#L386)；冲突计算 [conflicts:957](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java#L957)；当前快照 [currentItems:1582](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java#L1582)；快照写入 [appendPlanVersion:1643](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java#L1643)。表结构与不可变触发器见 [V1__initial_schema.sql](../../server/src/main/resources/db/migration/V1__initial_schema.sql) 和 [schema.md](../design/database/schema.md) 第 4.4 节。

**实现效果。** `DayPlanContractTest` 覆盖首版创建失败回滚、并发创建只成功一次、MCP/Web 基于最新计划修改并保留版本、冻结后拒绝修改、固定占用拒绝、跨日执行不产生计划版本、生活项标题在标签改名后保留、版本分页与差异。`create-formal-plan`、`plan-versions-visual`、`formal-plan-tasks` 等 Playwright 用例覆盖用户可见行为。**未执行。**

**方案评估。** 整份快照比“当前表 + 变更日志”更占空间，但对单人每日几十项的计划规模完全可接受，换来历史读取、差异计算和“删除即新版本不含它”的简单语义，是正确的取舍。注意事项：

- `FormalPlanSummaryVO` 同时有 `versionCount` 和 `versionNo`，当前 `summary` 把 `currentVersionNo` 同时赋给两者；这可能是历史字段遗留。建议在下次契约版本中合并，避免前端误解。
- `day_plan.draft_ai_generated`、`draft_web_edited_before_publish` 在草稿存储退役后仍保留，仅用于历史首版来源展示。这不是死代码，但会让人误以为草稿仍存在；建议在 schema 文档中明确“仅历史展示，不再写入新值”。
- 计划历史每次读取都要加载相邻两个版本的快照来算差异；当前规模没问题，但如果未来支持多月历史，建议把差异物化或只对当前页计算。

### 2.5 执行事实、计时、通知与永久删除

**业务需求。** 用户需要开始/暂停/继续/切换计时；跨午夜、补录、计划外活动都要保留真实起止；同一时刻不能有两个执行时段；执行状态、备注、快捷反馈、处置意愿要能分别作废/恢复；永久删除要能追溯到受影响的业务日期。

**设计方案。** 执行层与计划层完全分离：

- `plan_item_execution` 保存执行状态、版本、备注、自估进度等，修改不产生计划版本。
- `execution_segment` 保存每次实际起止、`timer_paused`、`timer_stopped_at`、`timer_deadline_at`、`voided_at`、`void_source`。
- 数据库层用部分唯一索引保证同一时刻最多一个运行中计时，用触发器保证有效时段全局不重叠；Service 在写事务内预检并返回冲突详情。
- 计时开始/停止由服务端当前时刻决定；停止时可用客户端提交的结束时刻，但必须通过 `checkEnd`。
- 原定结束通知由 `@Scheduled(fixedDelay = 400)` 采样，只对“到点时仍在计时”的时段领取一次通知，提交后调用 macOS helper。
- 永久删除按对象类型执行，级联删除执行时段、处置意愿等，并在同一事务写 `deletion_record` 和受影响的业务日期。

**具体实现。** 开始计时 [ExecutionServiceImpl.java:1086](../../server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java#L1086)；停止计时 [stopTimer:1171](../../server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java#L1171)；时段插入与归属物化 [insertSegment:1521](../../server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java#L1521)；重叠预检 [requireNoOverlap:1622](../../server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java#L1622)；有效耗时 [actualSeconds:1947](../../server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java#L1947)；通知 [ExecutionDeadlineNotification.java:67](../../server/src/main/java/com/planloom/execution/service/impl/ExecutionDeadlineNotification.java#L67)。数据库约束见 [schema.md](../design/database/schema.md) 第 4.5 节。

**实现效果。** `ExecutionContractTest` 覆盖计时切换与活动恢复、完成/回滚与复习序列同事务、永久删除只影响相关业务日、审计失败回滚、DST Overlap 两侧的本地时间解析；Playwright 有 `live-task-timing`、`timeline-timing`、`deadline-notification`、`unplanned-activity`、`permanent-execution-deletion` 等。**未执行。**

**方案评估。** 执行层是产品的核心价值，复杂度合理。需要明确的语义：

- `actualSeconds` 只统计“未作废且已结束”的时段；运行中的时间由前端根据 `startedAt` 和当前时刻计算。这是正确的口径（避免把未结束时间写入统计），但接口字段没有显式标注“这是已结束耗时”，建议在契约描述中写清。
- `void_source` 的恢复规则（ACTIVITY 连带恢复、SELF 不恢复、活动作废期间不能单独恢复）是必要的，但状态组合多；现有测试覆盖较好，建议补一张状态迁移表，列出允许的 `void/restore` 组合。
- 通知采样 400ms、唯一连接、100ms 短等待，是在“不新增消息队列/调度框架”的前提下合理的实现；如果未来要支持更多定时任务，建议统一为一个低频调度器，而不是每个功能各自 `@Scheduled`。

### 2.6 任务—目标历史归属与统计

**业务需求。** 一个任务可以服务多个目标；任务在目标中的归属会变；历史投入必须按“发生时”归属，不能因为后来改归属而重写过去；用户确认的历史更正只影响指定日期范围；共享任务的投入在各目标分别计入，全局只计一次。

**设计方案。** 四层模型：

1. `task_goal_link`：根任务当前归属（目标、阶段、里程碑）。
2. `task_goal_period`：解析继承后的有效归属区间，前闭后开；归属变化时关闭旧区间、打开新区间。
3. `execution_segment_goal`：执行时段的物化目标集合；时段新建或开始时刻修改时，按 `started_at` 落入的 `task_goal_period` 计算。
4. `attribution_correction`：用户确认的历史更正，按业务日期区间 + 原目标 → 新目标表达；物化时按 `confirmed_at` 顺序重放。

统计读取时，全局总投入按 `execution_segment` 去重；目标投入经 `execution_segment_goal` 分组；计划投入按当前计划版本的 `plan_version_item` 与任务归属区间关联。

**具体实现。** [TaskExecutionAttributionServiceImpl.java:38](../../server/src/main/java/com/planloom/task/service/impl/TaskExecutionAttributionServiceImpl.java#L38) 的 `materialize`；[AttributionCorrectionExecutor](../../server/src/main/java/com/planloom/task/service/AttributionCorrectionExecutor.java) 负责预览与执行；[StatsServiceImpl.java:142](../../server/src/main/java/com/planloom/stats/service/impl/StatsServiceImpl.java#L142) 的 `read` 批量装载；SQL 见 [StatsMapper.xml](../../server/src/main/resources/mapper/stats/StatsMapper.xml)。ADR 0002 的完整规则见 [0002-task-goal-attribution.md](../adr/0002-task-goal-attribution.md)。

**实现效果。** `GoalTransactionTest`、`TaskTransactionTest` 覆盖跨模块事务与归属路径；`stats-core`、`stats-analysis`、`task-attribution-correction` 等 Playwright 用例覆盖统计与更正；`DayPlanContractTest` 用固定查询次数验证大批量读取的 N+1 风险。**未执行。**

**方案评估。** 物化归属是必要的：统计要按历史区间还原，且更正需要可重放；如果每次查询都 join `task_goal_period + attribution_correction`，逻辑会散落到所有统计查询，性能也更差。需要验证一个口径问题：

- `StatsMapper.planGoals` 用 `plan_version_item.start_at` 去匹配 `task_goal_period`，而 `plan_version_item` 没有保存计划发布时的归属快照。若任务在“计划发布后、计划开始前”改了归属，历史计划投入会按读取时的最新归属区间计算。这是否符合“历史计划不被追溯覆盖”的产品原则，需要用需求确认。如果要求计划投入也稳定，应该在 `plan_version_item` 或计划版本层保存归属快照。

另外，`execution_segment_goal` 对作废时段保留物化行，用于阻止删除目标；统计查询再过滤 `voided_at`。这是正确的取舍：删除保护优先于统计口径。

### 2.7 复习序列、达标与复盘

**业务需求。** 学习任务完成后要按 1/3/7/14/30 天等间隔复习；复习按“实际完成日期”而不是“计划日期”计算；一轮复习可能由多个计划项或计划外活动承载；用户确认本轮完整范围后才推进；同一次投入只计一次。

**设计方案。** `review_sequence` 保存任务、学习完成日期、主题/内容、动态间隔数组（至少 5 个，可追加轮次）；`review_pass` 保存每轮达标，绑定计划项或计划外活动作为“载体”，并记录完成日期、实际完成日期、确认时刻和操作。到期查询由一个只读事务批量装配当前轮次、任务可排程性、实际投入和历史达标；确认时在同一事务中完成载体执行、达标写入、序列状态推进。

**具体实现。** 学习完成 [ReviewSequenceServiceImpl.java:74](../../server/src/main/java/com/planloom/repetition/service/impl/ReviewSequenceServiceImpl.java#L74)；达标确认 [ReviewPassServiceImpl.java:80](../../server/src/main/java/com/planloom/repetition/service/impl/ReviewPassServiceImpl.java#L80)；到期轮次 [ReviewRoundQueryServiceImpl.java:61](../../server/src/main/java/com/planloom/repetition/service/impl/ReviewRoundQueryServiceImpl.java#L61)；任务完成开启/作废序列 [TaskCompletionServiceImpl.java:71](../../server/src/main/java/com/planloom/task/service/impl/TaskCompletionServiceImpl.java#L71)。表结构见 [V27__learning_completion_and_review_rounds.sql](../../server/src/main/resources/db/migration/V27__learning_completion_and_review_rounds.sql) 和 [V28__review_actual_completion_date.sql](../../server/src/main/resources/db/migration/V28__review_actual_completion_date.sql)。

**实现效果。** `review-coverage`、`review-sequence`、`due-review-rounds`、`task-learning-completion`、`unplanned-review-link` 等用例覆盖多轮、载体、实际日期和范围确认；`DayPlanContractTest.concurrentReviewPassWritesAdvanceOnlyOnce` 验证并发达标只推进一次。**未执行。**

**方案评估。** 复习模型的复杂度来自产品本身，不是过度设计：动态间隔、多载体、实际完成日期、同轮多序列覆盖都是真实需求。需要留意：

- `additionalCoverage` 允许一次确认覆盖同一原任务的多个序列；这减少了用户重复确认，但确认入口的校验和错误信息会变复杂。建议在界面/技能层明确“一次确认覆盖哪些轮次”。
- `review_pass` 的载体既可以是计划项也可以是计划外活动；作废/删除载体的保护规则需要与执行模块的永久删除规则保持一致，建议补一组“载体删除/作废”交叉测试。

### 2.8 目标路线、阶段图与生命周期

**业务需求。** 长期目标需要阶段、里程碑、阶段先后、成果条件和证明；阶段路线可以调整；暂停/恢复/取消目标和里程碑是重大操作；任务依赖和阶段依赖都必须无环；目标删除要区分专属任务与共享任务。

**设计方案。** 目标是聚合根，阶段图用 `phase_precedence` 表达有向边；无环校验用 SQLite 递归 CTE 在数据库内完成，不把整张图载入 Java；批量修改先写后校验，失败整体回滚。生命周期动作由 `GoalLifecycleCore` 计算影响，Web 直接执行（带 `previewBasis`），MCP 只生成 `pending_change`；取消目标时同一事务失效其待确认提议，并按任务归属决定专属任务软删除、共享任务解除归属。

**具体实现。** [GoalLifecycleCore.java:70](../../server/src/main/java/com/planloom/goal/service/GoalLifecycleCore.java#L70) 目标生命周期；[milestone:112](../../server/src/main/java/com/planloom/goal/service/GoalLifecycleCore.java#L112) 里程碑；[GoalLifecycleExecutors.java:28](../../server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java#L28) 把同一套校验注册为六种提议执行器；路线变更见 [GoalRouteExecutor](../../server/src/main/java/com/planloom/goal/service/GoalRouteExecutor.java)；阶段图 CTE 见 [GoalMapper.xml:13](../../server/src/main/resources/mapper/goal/GoalMapper.xml#L13)；任务图 CTE 见 [TaskGraphMapper.xml:5](../../server/src/main/resources/mapper/task/TaskGraphMapper.xml#L5)；决策图 CTE 见 [DecisionMapper.xml:45](../../server/src/main/resources/mapper/decision/DecisionMapper.xml#L45)。

**实现效果。** `GoalTransactionTest`、`TaskTransactionTest`、`DecisionTransactionTest` 覆盖跨模块事务和环检测；`goal-lifecycle-*`、`goal-edit-*`、`goal-dependency-lock`、`planned-range-lock` 等用例覆盖用户可见行为。**未执行。**

**方案评估。** 用递归 CTE 做环校验是正确选择：数据量小、无需图库、校验与写入同事务。`GoalRouteExecutor` 已有 638 行，说明路线变更确实是复杂领域；但它被拆成 `GoalChangeSupport`、`GoalRouteTaskEdits`、`PreviewReferences` 等协作类，方向是对的。需要讨论：

- 暂停/恢复目标是否真的需要走 MCP 待确认提议。当前 Web 是“预览后直接执行”，MCP 是“生成提议”，这符合“AI 不能直接做重大操作”的边界；但如果产品认为暂停/恢复只是轻量状态，可能会让 AI 流程变重。
- 目标软删除后历史展示依赖 `deletion_record` 和 `field_revision`，而任务永久删除会清理自身修订。要确保“删除后仍能看到原任务/原目标名称”的路径都有测试，尤其是共享任务与专属任务的组合。

### 2.9 待确认变更、规则与决策

**业务需求。** AI 在外部对话中提出重大变更，用户需要在 Web 中看到提议、预览影响、确认或拒绝；提议可能过期、被取代、被目标取消失效；规则有全局/目标/日期范围，决策有关联和依赖；这些写入不能绕过权限、版本和事务校验。

**设计方案。** `pending_change` 单表保存类型、主目标、JSON payload、JSON preview、绑定版本、状态、提议/确认操作；每种变更类型实现 `PendingChangeExecutor`，提供 `prepare`（同事务模拟、不写库）、`prepareForReview`（确认时重算）、`store/display`（ID 持久化、名称读取时解析）、`Execution.apply`。确认时在同一事务内重算预览依据和绑定版本，不一致转 `INVALIDATED`；暂时不满足的条件返回 409 并保持 `PENDING`；每个主目标最多一条 `PENDING`，新提议可原子取代旧提议。

**具体实现。** 提议与审核 [PendingChangeServiceImpl.java:79](../../server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java#L79) 和 [review:209](../../server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java#L209)；执行器接口 [PendingChangeExecutor](../../server/src/main/java/com/planloom/pendingchange/service/PendingChangeExecutor.java)；观察与失效 [PendingChangeObservations](../../server/src/main/java/com/planloom/pendingchange/service/PendingChangeObservations.java)；目标执行器 [GoalLifecycleExecutors](../../server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java)；规则执行器 [RulePendingExecutors](../../server/src/main/java/com/planloom/rule/service/RulePendingExecutors.java)；任务归属更正 [AttributionCorrectionExecutor](../../server/src/main/java/com/planloom/task/service/AttributionCorrectionExecutor.java)。规则写入见 [RuleCoreService.java:76](../../server/src/main/java/com/planloom/rule/service/RuleCoreService.java#L76)。

**实现效果。** `pending-change-http`、`pending-change-browser`、`goal-pending-review`、`rules-http`、`rule-history`、`decisions` 等用例覆盖提议、确认、拒绝、失效、取代和规则范围；`GoalTransactionTest` 覆盖目标取消时提议失效。**未执行。**

**方案评估。** 这是全项目最值得讨论的复杂度热点：

- **合理部分**：MCP 提议必须持久化，因为用户可能在另一时间打开 Web 审核；提议必须保存“当时依据”并在确认时重算，否则会出现“预览的是 A，执行的是 B”；`previewBasis` + 绑定版本是必要的。
- **可疑部分**：已有一套通用的 `previewBasis`（Web 写入用），`pending_change` 又维护自己的 `preview`/`boundVersions`/`stale` 判断；两套机制在语义上高度重叠。可以统一为“提议 = 预览依据 + 版本 + 执行器”的单一协议，让 Web 直接写入也复用同一个预览对象，减少字段和失效分支。
- **类型数量**：14 种 `PendingChangeType`、多个执行器，其中暂停/恢复/取消目标和里程碑六种可以合并为“生命周期动作 + 动作参数”。如果保留独立类型是为了审计可读性，可以只在 `operation_record.operation_type` 区分，而不必让提议类型也一一对应。
- **规则/决策**：规则范围预览、规则启停、决策图校验都是必要的，但规则正文修改目前没有“待确认”而直接写；如果 AI 可以改规则正文，需要确认这是否符合“重大规则变更需确认”的产品边界。

### 2.10 审计、历史读取与写入结果核实

**业务需求。** 用户要追溯目标、任务、规则、执行等对象的字段变化；要看到某次操作的来源（Web/MCP/系统）和时间；写入结果不确定时要读回业务事实，而不是盲目重试；永久删除后不能残留被删内容。

**设计方案。** 三类通用表：

- `operation_record`：每次逻辑写入一行，记录渠道、客户端标签、操作类型、时间；渠道由服务端根据 MCP Token 或 Web 同源校验判定，客户端自报名称只作标签。
- `field_revision`：按 `entity_type + entity_id` 多态记录字段前后值（JSON），创建时写初始字段，之后每次变化写一行；不记录内部字段和凭据。
- `deletion_record`：永久删除或字段清除时记录类型、ID、字段名、操作、所属对象；不保存业务内容。
- 正式计划版本不走 `field_revision`，而是整份快照；历史读取按对象类型从多个来源合并（修订、提议、归属更正、复习达标、删除记录）。

**具体实现。** [AuditServiceImpl.java:55](../../server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java#L55) 的 `operation`、[revision:72](../../server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java#L72)；历史读取 [EntityHistoryServiceImpl.java:88](../../server/src/main/java/com/planloom/audit/service/impl/EntityHistoryServiceImpl.java#L88)；预览依据 [AuditServiceImpl.previewBasis](../../server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java#L136)；删除记录 [recordDeletion](../../server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java#L148)。ADR 见 [0011-operation-record-and-field-revision.md](../adr/0011-operation-record-and-field-revision.md)。

**实现效果。** `HistoryFieldMappingTest` 锁定公开字段顺序与类型；`entity-history`、`history-business-sources`、`goal-soft-deletion-history`、`permanent-goal-task` 等用例覆盖历史合并与删除；`write-recovery` 工程文档和 `GP-workflow-write-recovery-*` 评估快照覆盖写入不确定时的读回策略。**未执行。**

**方案评估。** 通用修订表避免了 15 张实体历史表，适合这个规模；同事务写入保证了“业务成功即有审计”。但需要正视两个成本：

- **覆盖成本**：主代码中有约 200 处 `audit.operation/revision/recordDeletion` 调用，靠人工在每个写路径补齐。`HistoryFieldMappingTest` 只锁字段枚举，不证明每个写入都调用了修订。建议增加“实体 × 字段”的覆盖测试，或在 Service 层用统一的 `FieldEdits` 入口减少遗漏。
- **读取成本**：`EntityHistoryServiceImpl` 要把多个来源按 `operation_id` 合并，逻辑很长（528 行）。如果未来只关心少量对象，考虑把历史读取拆成按对象的查询，而不是一个通用大 switch。

`previewBasis` 用 SHA-256 规范化事实生成不透明 token，不建预览表、不设过期，是正确的轻量方案；它不替代版本和权限校验，这一点文档已明确。

### 2.11 MCP 适配、渠道防护与工具面

**业务需求。** Codex/Claude Code 需要读取和写入权威业务数据，但 AI 不能绕过 Web 的审批边界；MCP 不能拿到浏览器 CSRF，也不能把 Token 写进项目配置；Web 和 MCP 对同一路由的可用性不同；所有调用必须可审计。

**设计方案。** MCP 进程用 TypeScript + stdio，不直接连数据库；每个 HTTP operation 用 `@McpTool("工具名")` 声明是否允许 MCP、是否只允许 MCP；Spring 启动时从 `RequestMappingHandlerMapping` 读取注解，构建“方法 + 路径模式 + Web/MCP 权限”表，在 CSRF 之前校验 Host、Origin、`Sec-Fetch-Site`、Bearer Token 和渠道；Token 每次服务启动轮换并写入 `0600` 文件，MCP 进程每次请求重读。MCP 工具输入用 Zod 手写，工具名与契约一一对应；工具清单有快照测试。

**具体实现。** MCP 入口 [planloom-mcp.ts](../../local/src/planloom-mcp.ts)；工具注册 [tools.ts](../../local/src/mcp/tools.ts)；HTTP 客户端与 Token 读取 [http.ts](../../local/src/mcp/http.ts)；工具权限注解 [McpTool.java](../../server/src/main/java/com/planloom/config/McpTool.java)；路由扫描与请求防护 [SecurityConfig.java:52](../../server/src/main/java/com/planloom/config/SecurityConfig.java#L52)；工具清单快照 [tools-list.snap](../../local/src/tools-list.snap)。

**实现效果。** `request-protection.spec.ts` 对全部契约 operation 验证无效 Token、错误 Host、跨源 Origin、跨站 Fetch Metadata、缺失 CSRF 和错误渠道；`mcp-discovery`、`MCP-qa-*`、`MCP-error-*` 等评估快照覆盖工具发现、错误和写入恢复。当前契约 181 个 operation、70 个 MCP 工具。**未执行。**

**方案评估。** 渠道隔离和 Token 轮换是必要的安全设计，`@McpTool` 从路由表生成权限也比手写白名单可靠。问题在工具面：

- `tools-list.snap` 为 152,133 字节，按 4 字符/token 粗估约 3.8 万 token；MCP 官方客户端最佳实践建议，当工具定义占上下文显著比例（示例阈值 1%–5%）时使用渐进发现。70 个工具对单用户规划工具偏大，实际 Codex 会话可能在读用户消息前就消耗大量上下文。建议合并为 20–30 个任务级工具（例如“读取某日上下文”“读取某任务上下文”“提交计划变更”），把细分读取放到工具参数或资源中。
- `toResult` 同时返回 `content: [{type:'text', text: JSON.stringify(data)}]` 和 `structuredContent: data`，见 [tools.ts:10](../../local/src/mcp/tools.ts#L10)。对对象结果，这会重复同一份数据；如果客户端同时展示两者，响应 token 约翻倍。建议只返回一种主表示，或文本只放摘要、结构化内容放完整对象。
- 工具没有 `outputSchema`；MCP 规范支持输出 schema，客户端可据此生成类型和做校验。当前只有输入 schema，结构化输出缺少契约，建议为关键读取工具补 `outputSchema`。
- 每个工具描述都追加 “Object IDs are decimal strings.”，这是有用的统一约定，但也说明工具 schema 没有把 ID 类型表达清楚；可以在 Zod 层用品牌类型/描述减少重复文本。

### 2.12 AI 集成安装器

**业务需求。** 用户不想手工编辑 `config.toml`、`.mcp.json` 或复制 Skill；安装器要把 MCP 和 Skill 安装到用户指定的项目目录，处理已有配置冲突，报告真实状态，且不能把 Token 写入项目配置。

**设计方案。** 唯一实现是 `local/` 下的 TypeScript `planloom-integrations`：Web 设置页由 Spring 以子进程调用，`.command` 脚本也调用同一入口。安装位置固定为项目级：Codex 写 `.codex/config.toml` + `.agents/skills`；Claude Code 用官方 `claude mcp add --scope project` 写 `.mcp.json` + `.claude/skills`。写入使用同目录临时文件 + 原子 rename，带文件锁、冲突检测、写后重读；状态以客户端实际配置为准，不另建数据库表。

**具体实现。** 安装器入口 [planloom-integrations.ts](https://github.com/coco2listen/planloom/blob/74c3e91f/local/src/planloom-integrations.ts)；发行清单与 Skill 文件校验 [integration-release.ts](https://github.com/coco2listen/planloom/blob/74c3e91f/local/src/integration-release.ts)；Spring 侧状态/安装 [IntegrationServiceImpl.java:91](https://github.com/coco2listen/planloom/blob/74c3e91f/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java#L91) 和 [install:104](https://github.com/coco2listen/planloom/blob/74c3e91f/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java#L104)。

**实现效果。** `integrations.spec.ts`、`integration-claude.spec.ts`、`integration-fixture.ts` 覆盖安装、冲突、状态和目录信任；ADR 0009 记录了 Codex 项目级 MCP 必须直接改 TOML 的原因。**未执行。**

**方案评估。** 安装器复杂度主要来自客户端差异，不是自找的。需要修正/验证：

- `IntegrationServiceImpl` 的 `EXPECTED_SKILLS = 2` 与当前发行三项 Skill（Goal Planning、Routine Setup、Plan Tomorrow）不一致，见 [IntegrationServiceImpl.java:79](https://github.com/coco2listen/planloom/blob/74c3e91f/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java#L79)；它只用于安装器不可用时的兜底状态，但会让用户看到错误的期望数量。建议从发行清单动态读取，而不是硬编码。
- Claude Code 在 ADR 0009 中标记为 **Unverified**，但 README 把它写成可用路径。建议在设置页明确兼容性状态，或完成一次真实隔离验收后再宣称支持。
- 安装器直接改 Codex TOML 是必要的例外，但建议把“只改 `mcp_servers.planloom` 表、其他字节不变”的约束做成可重复测试，而不是只靠实现约定。

### 2.13 前端架构、时间轴与自动保存

**业务需求。** 本地 SPA 要在服务断连、数据库降级、进程更换时给出正确状态；日期、筛选、统计范围要可分享/刷新保持；服务端状态缓存要避免旧页面写入新规划空间；日计划要有比例时间轴和可操作列表；作息编辑要自动保存且写入结果不明时可恢复。

**设计方案。** TanStack Router 文件路由 + 类型化 search params；TanStack Query 管理服务端状态，`networkMode: 'always'`、查询/变更都不自动重试；`lib/http.ts` 统一校验 `Result<T>`/`Problem`，区分 4xx 业务拒绝和 5xx/断连的“结果不确定”；`workspace-admission` + `X-Planloom-Service-Pid` 防止旧页面写入新进程/新规划空间；时间轴由 `DayFrame.Timeline` 按业务日实际毫秒比例定位，`OrderedDayTimeline` 提供按时间排序的列表；作息自动保存用逐格草稿 + 版本基线 + 会话存储 + 读回核对。

**具体实现。** HTTP 层 [http.ts:60](../../web/src/lib/http.ts#L60)；错误类型 [TransportError:22](../../web/src/lib/http.ts#L22)；QueryClient [providers.ts](../../web/src/app/providers.ts)；工作区准入 [workspace-admission.ts](../../web/src/app/workspace-admission.ts)；比例时间轴 [DayFrame.tsx:268](../../web/src/features/dayplan/components/DayFrame.tsx#L268)；有序列表 [OrderedDayTimeline.tsx:109](../../web/src/features/dayplan/components/OrderedDayTimeline.tsx#L109)；作息自动保存 [useScheduleTemplateDraft.ts:75](../../web/src/features/schedule/hooks/useScheduleTemplateDraft.ts#L75)。

**实现效果。** 97 个 Playwright spec、37 张期望 PNG 基线（测试目录共 69 张 PNG）、485 个 JSON 期望快照；`dayplan-visual`、`plan-versions-visual`、`schedule-visual` 等覆盖视觉，`workspace-recovery`、`request-protection`、`cross-site-consistency` 覆盖恢复与安全，`schedule-public-states` 覆盖未配置/空白作息。**未执行。**

**方案评估。** 前后端边界整体清晰：不引入全局 store，日期/筛选放 search params，服务端状态交给 Query，这是合适的。主要复杂度在作息自动保存：

- `useScheduleTemplateDraft` 有 `draft/saving/uncertain/observed/failed/conflict` 六种状态，加上 sessionStorage 的 pending write、逐格 undo、rebase、候选版本匹配，代码约 300 行。它解决的是“自动保存 + 断连 + 版本冲突 + 刷新恢复”的真实问题，但对单用户本地工具偏重。建议抽成通用的 `useRecoverableWrite`，或改为“服务端保存草稿 + 客户端只保留最后一次提交”，减少客户端状态机。
- `DayFrame.Timeline` 与 `OrderedDayTimeline` 两套时间视图同时存在：一个比例定位，一个列表定位。这不是重复实现，而是 ADR 0004 的“缩略轴 + 列表”组合；但两者对固定占用、生活项、空时段的处理需要保持同步，建议把“哪些时段可创建/可选中”的判断抽成共享函数。
- `http.ts` 把 5xx 写入统一视为“结果不确定”，这是正确的；但 4xx 中的 408/429 也被视为不确定，需要确认服务端是否真的可能在这两类状态后已提交（当前本地服务基本不会），否则会让用户做不必要的读回。

### 2.14 测试、契约与发布

**业务需求。** 时间、并发、DST、事务回滚这些 bug 很难靠手工发现；契约是三端并行开发的设计文档；本地项目没有 CI，需要一条可重复的发布前验证链。

**设计方案。** 后端用真实 SQLite 文件 + 同一套 Flyway + MockMvc，不用 mock 数据库；测试时钟由隔离目录中的文件控制，支持固定/走时；前端 Vitest + MSW，浏览器 Playwright 仅 Chromium，视觉用 pixelmatch；MCP 用 Vitest + 真实 stdio 冒烟；契约保留为设计文档，代码手写，发布前运行 `verify:contracts` 的 Redocly + 命名/错误码/渠道检查；`verify.sh` 串起构建、后端、前端、MCP、打包 JAR 冒烟、Chromium 回归、launchd 和启动恢复。

**具体实现。** 测试基线 ADR [0010](../adr/0010-test-baseline.md)；业务时钟 ADR [0013](../adr/0013-test-business-clock.md)；契约 ADR [0014](../adr/0014-openapi-as-design-document.md)；验证脚本 [verify.sh](../../scripts/verify.sh)；契约检查 [contract-checks.py](../../docs/contracts/contract-checks.py)；测试入口 [DayPlanContractTest](../../server/src/test/java/com/planloom/dayplan/DayPlanContractTest.java)、[ScheduleContractTest](../../server/src/test/java/com/planloom/schedule/ScheduleContractTest.java)、[ExecutionContractTest](../../server/src/test/java/com/planloom/execution/ExecutionContractTest.java)。

**实现效果。** 105 个后端 `@Test` 方法；97 个 Playwright spec；`Expect Test` 快照覆盖 HTTP 状态/响应体、视觉 PNG 和横向溢出 0；契约 181 operation / 70 MCP 工具，`contract-checks.py` 检查 DTO/VO 命名、`Result<T>`、ProblemCode 状态码、渠道声明等。**未执行。**

**方案评估。** 测试资产是本项目最强的工程证据之一，尤其是真实 SQLite、固定查询次数、并发写入、DST 和事务回滚。需要控制成本：

- `verify.sh` 顺序执行全部阶段，包含两次 Chromium 回归和一次打包 JAR 冒烟；对日常改动偏慢。建议拆成 `verify:fast`（后端 + 前端单元 + 核心 E2E）和 `verify:full`（视觉、打包、launchd、启动恢复），发布前跑 full。
- 538 个期望文件（37 PNG + 485 JSON + 16 TXT）的维护成本不低；建议为每个基线标注“覆盖的业务不变量”，删除只验证实现细节的快照。
- ADR 0014 说项目不设契约一致性自动门禁，但仓库仍有 `verify:contracts` 和较完整的契约检查。两者可以并存（发布门禁 ≠ 构建门禁），但文档应明确“什么时候必须跑”，避免读者误以为契约完全不受约束。

## 3. 方案之间的依赖关系

```mermaid
flowchart TD
  S1[规划空间生命周期] --> S2[持久化/事务/时钟]
  S2 --> S3[业务日与有效作息]
  S3 --> S4[正式计划快照]
  S4 --> S5[执行事实与计时]
  S5 --> S6[历史归属与统计]
  S5 --> S7[复习达标]
  S6 --> S8[目标路线与生命周期]
  S6 --> S9[待确认变更/规则/决策]
  S8 --> S9
  S10[审计/历史/写入核实] -.->|同事务横切| S1
  S10 -.-> S2
  S10 -.-> S3
  S10 -.-> S4
  S10 -.-> S5
  S10 -.-> S6
  S10 -.-> S7
  S10 -.-> S8
  S10 -.-> S9
  S11[MCP/渠道防护] -->|路由级权限| S3
  S11 --> S4
  S11 --> S5
  S11 --> S6
  S11 --> S7
  S11 --> S8
  S11 --> S9
  S12[AI 集成安装器] --> S11
  S13[前端] -->|HTTP API| S3
  S13 --> S4
  S13 --> S5
  S13 --> S6
  S13 --> S7
  S13 --> S8
  S13 --> S9
  S14[测试/契约/发布] -.->|验证| S1
  S14 -.-> S2
  S14 -.-> S3
  S14 -.-> S4
  S14 -.-> S5
  S14 -.-> S6
  S14 -.-> S7
  S14 -.-> S8
  S14 -.-> S9
  S14 -.-> S11
  S14 -.-> S13
```

依赖含义：

- **S2 是全局单点**：数据库不可用或连接池卡住，S3–S9 全部不可用；S1 的降级只保证设置页和健康检查可用。
- **S3 是时间语义的单点**：业务日或有效作息解析错误，会同时污染计划、执行、复盘和统计。
- **S4/S5 是事实链的核心**：S6、S7、S8、S9 都依赖计划版本或执行时段；S4/S5 的事务边界不能拆。
- **S10 是横切关注点**：它不是独立功能，而是所有写路径的审计与恢复基础；任何一个写路径漏掉 `operation/revision`，历史与写入核实都会失真。
- **S11 只做协议适配与渠道校验**，不替代 S8/S9 的业务校验；MCP 重大变更的安全性最终仍由 `pending_change` 和后端版本校验保证。
- **S13 不承担业务规则**：日期、冲突、可执行动作都以后端返回为准；前端只负责展示、输入和恢复。

## 4. 必要性矩阵

| 方案 | 主要需求/ADR | 必要性 | 复杂度 | 现有证据 | 初步结论 |
|---|---|---|---|---|---|
| S1 规划空间生命周期 | F01–F03、ADR 0015/0018 | 高（数据安全） | 高 | 启动/迁移/恢复测试、29 个迁移 | 保留；补非空目录与跨进程锁 |
| S2 持久化/事务/时钟 | F01、F03、ADR 0005/0008/0013 | 高（一致性） | 中高 | 并发、回滚、时钟测试 | 保留；修超时/乐观锁语义 |
| S3 业务日与有效作息 | F04、ADR 0001/0016/0017 | 高（时间语义） | 高 | DST/跨日/例外测试 | 保留；限制回填范围 |
| S4 正式计划快照 | 正式计划、ADR 0011 | 高（历史与 AI 改动） | 中高 | 版本/回滚/冻结测试 | 保留；清理重复字段 |
| S5 执行事实与计时 | F21 等、执行规则 | 高（核心价值） | 高 | 计时/删除/DST 测试 | 保留；补状态迁移表 |
| S6 历史归属与统计 | ADR 0002、F65/F68 | 高（多目标历史） | 高 | 归属/统计测试 | 保留；确认计划归属口径 |
| S7 复习序列 | F65/F68、ADR 0002 | 高（产品差异点） | 高 | 多轮/载体/到期测试 | 保留；补载体删除交叉测试 |
| S8 目标路线/生命周期 | F07、F15、ADR 0002/0011 | 高（长期规划） | 高 | 图校验/生命周期测试 | 保留；审视暂停/恢复提议 |
| S9 待确认变更/规则/决策 | F05/F06/F85、ADR 0011 | 中高（AI 审批） | 高 | 提议/失效/规则测试 | 保留；统一预览协议、减类型 |
| S10 审计/历史/写入核实 | F85/F86、ADR 0011 | 高（可追溯） | 高 | 字段映射/历史/恢复测试 | 保留；补覆盖测试 |
| S11 MCP/渠道防护 | F03/F85、ADR 0008/0009 | 高（AI 接入） | 中高 | 全 operation 渠道矩阵 | 保留；大幅收窄工具面 |
| S12 AI 集成安装器 | ADR 0009 | 高（可用性） | 中高 | 安装/冲突/状态测试 | 保留；修期望数量、验证 Claude |
| S13 前端架构 | ADR 0003/0004/0007/0010 | 高（交互） | 中高 | 97 spec、37 张期望 PNG | 保留；简化自动保存 |
| S14 测试/契约/发布 | ADR 0010/0013/0014 | 高（质量） | 高 | 105 后端测试、契约检查 | 保留；拆分快速/完整验证 |

## 5. 优化建议与讨论顺序

### 5.1 P0：先确认正确性与边界

1. **单连接池的超时与跨进程写入**
   - 现象：`busy_timeout=1500`、Hikari `connectionTimeout=2500`、唯一连接、100ms 探针短等待同时存在；跨进程没有工作区锁；`@Version` 在大量 `UpdateWrapper` 写入中不生成 SQL 版本条件。
   - 先验证：用两个进程/两个连接模拟“读-改-写”和长事务，观察是否出现丢更新、`SQLITE_BUSY`、健康误判。
   - 可选方案：启动时加工作区排他锁；或所有受保护写入使用 `WHERE version = ?`；至少把超时语义写进 ADR。

2. **`BusinessDayService.fix` 的无界回填**
   - 现象：从最早/最晚固化日逐日插入，用户可回填很早的日期。
   - 先验证：构造“1900 年执行记录/复习达标”的最坏路径，测量事务时长与连接占用。
   - 可选方案：限制可操作日期范围；区间批量插入；或对未固化日期保持懒计算，只在需要引用时固化。

3. **文档与源码漂移**
   - ADR 0005 写 `Spring Boot 4.1.2`，`pom.xml` 是 `4.1.3`；如果 ADR 只记录决策时点，应注明“非当前依赖版本”，否则会误读为现状。
   - `schema.md` 第 4.9 节仍写“Mapper XML 未实现”递归 CTE，但 `TaskGraphMapper.xml`、`GoalMapper.xml`、`DecisionMapper.xml` 已实现。
   - `IntegrationServiceImpl.EXPECTED_SKILLS = 2` 与三项 Skill/README 不一致。
   - `docs/product/requirements.md` 有未提交修改；本文以源码为准，但后续实现/评审需要把需求和文档一起收敛。

### 5.2 P1：降低复杂度，不改变业务能力

4. **收窄 MCP 工具面**
   - 目标：从 70 个工具降到 20–30 个任务级工具；对读取类工具合并“列表 + 详情 + 上下文”，对写入类保留明确的预览/确认语义。
   - 配套：为关键工具补 `outputSchema`；去掉 `toResult` 的重复文本/结构化内容；用 `context-cost` 评估量化 token 降幅。

5. **统一两套预览协议**
   - 现在 Web 写入用 `previewBasis`，MCP 提议用 `pending_change.preview + boundVersions`；两者都在做“事实哈希 + 版本校验”。
   - 可以把提议抽象成“预览对象 + 执行器”，让 Web 直接写入复用同一个对象；保留持久化提议，但减少字段/状态分支和 14 种类型。

6. **简化作息自动保存**
   - 把六状态机、sessionStorage pending、逐格 undo/rebase 抽成通用可恢复写入；或改为“服务端保存草稿 + 客户端只保留最后一次提交”。
   - 保留“写入不确定先读回”的原则，不要为了简化去掉版本冲突检测。

7. **合并 launchd 管理**
   - Java 的 `LaunchConfiguration` 与 TypeScript 的 `planloom.ts`/`launchd.ts` 都在读 plist、查 `launchctl print`、判断所属作业。
   - 可以让 Web 启动方式设置调用同一个 CLI，或把 plist 解析/校验抽成单一实现，避免两套状态机漂移。

8. **清理计划摘要与历史字段**
   - `FormalPlanSummaryVO.versionCount` 与 `versionNo` 重复；`day_plan.draft_*` 仅历史展示。
   - 在下一个契约版本合并字段，或在文档中明确保留理由。

### 5.3 P2：测试与产品边界

9. **测试分层**
   - 增加 `verify:fast`：后端关键 contract + 前端单测 + 核心 E2E；`verify:full` 保留视觉、打包、launchd、启动恢复。发布前仍跑 full。

10. **统计口径确认**
    - 计划投入的目标归属是否应在计划版本中固化？当前 `StatsMapper.planGoals` 按读取时的 `task_goal_period` 计算。若产品要求历史计划归属稳定，需要补快照；若不要求，应在文档中写清“计划投入随当前归属重算，实际投入按发生时归属”。

11. **非空目录与 macOS 元数据**
    - 初始建库时 `.DS_Store` 会导致“目录非空且不是规划空间”；建议只忽略已知元数据，或在设置页列出阻塞文件。

12. **Claude 集成状态**
    - ADR 0009 标记 Unverified，README 写成可用；建议在 UI 中显示兼容性状态，或完成隔离验收后再宣称支持。

## 6. 已废弃/被取代的历史方案

| 历史方案 | 取代者 | 当前状态 |
|---|---|---|
| `/setup` 运行期初始化、409 `NOT_INITIALIZED` | ADR 0015 | 已删除；启动时幂等建库 |
| OpenAPI 生成 DTO/VO/MCP、`oasdiff` 破坏性门禁 | ADR 0014 | 手写各端代码；契约保留为设计文档，发布前跑检查 |
| 周模板完整覆盖、保存时询问今天剩余时间 | ADR 0016/0017 | 基础模板 + 星期覆盖 + 单日例外；保存从保存时刻生效；单日调整移到日计划 |
| 首次引导 `/welcome` | ADR 0018 | 已移除；首页直接进入当前业务日 |
| V1 周模板 | V2 | 发现旧周模板时暂停升级并保留原库 |
| 草稿计划 `draft*` 表 | V20/V21 | 改为正式计划版本；`day_plan.draft_*` 仅保留首版来源展示 |
| 专用幂等键/回执表 | V29 | 移除；用操作记录 + 业务读回 |
| HTML 快照与离线只读入口 | F87 退出说明/设置改版决议 | 已移除；`snapshot` 包为空，相关页面与状态不再存在 |
| 用户级 MCP/Skill 安装 | ADR 0009 修订 | 项目级安装；旧的用户级条目不迁移、不清理 |

需要特别说明：`setup` 模块仍存在，但它是**规划空间**模块，不是已删除的 `/setup` 运行期初始化；`snapshot` 目录为空不代表代码里还有快照功能，`WelcomeContractTest` 也验证旧接口返回 404（它还覆盖通用错误响应）。

## 7. 待确认问题

1. 单连接池是否在可预见的数据量（例如 5 年、数万执行时段）下仍满足交互延迟？是否需要“一写多读”连接池，还是保持简单并接受串行？
2. 跨进程写入是否必须支持？如果只允许一个 launchd 实例，是否应该加工作区排他锁并在启动时明确拒绝第二个实例？
3. 计划投入的目标归属是否需要随计划版本固化？这直接影响历史统计口径。
4. MCP 70 个工具在真实 Codex 会话中的工具选择准确率和 token 成本如何？现有 `context-cost` 评估是否覆盖“首次发现 + 多轮调用”？
5. `pending_change` 的 14 种类型是否都能由业务必要性证明？暂停/恢复目标和里程碑能否合并为一种“生命周期动作”？
6. 审计是否覆盖所有业务字段？是否需要为“实体 × 字段”建立覆盖测试，防止新增写路径漏记？
7. `@Version` 的定位是“SQL 乐观锁”还是“业务版本号”？如果是前者，为什么大量写入走不带版本条件的 `UpdateWrapper`？
8. 作息自动保存的六状态机是否值得保留？能否用更简单的“服务端草稿 + 读回”达到同样的数据安全？
9. `.DS_Store` 等 macOS 元数据是否应被视为合法的工作区内容？
10. Claude Code 集成是否已达到可宣称支持的程度？如果未验收，UI 和 README 应如何表述？

## 8. 源码索引

| 主题 | 关键源码 |
|---|---|
| 启动/空间/升级 | [PlanningSpaceServiceImpl.java](../../server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java)、[WorkspaceDatabase.java](../../server/src/main/java/com/planloom/setup/service/impl/WorkspaceDatabase.java)、[WorkspaceUpgrade.java](../../server/src/main/java/com/planloom/setup/service/impl/WorkspaceUpgrade.java)、[WorkspaceRelocation.java](../../server/src/main/java/com/planloom/setup/service/impl/WorkspaceRelocation.java) |
| 数据源/事务 | [SqliteDataSources.java](../../server/src/main/java/com/planloom/config/SqliteDataSources.java)、[WorkspaceDataSource.java](../../server/src/main/java/com/planloom/config/WorkspaceDataSource.java)、[PersistenceConfig.java](../../server/src/main/java/com/planloom/config/PersistenceConfig.java) |
| 安全/渠道 | [SecurityConfig.java](../../server/src/main/java/com/planloom/config/SecurityConfig.java)、[McpTool.java](../../server/src/main/java/com/planloom/config/McpTool.java)、[LocalEnvironment.java](../../server/src/main/java/com/planloom/config/LocalEnvironment.java) |
| 业务时钟 | [BusinessClockConfig.java](../../server/src/main/java/com/planloom/config/BusinessClockConfig.java) |
| 业务日/日界 | [BusinessDayServiceImpl.java](../../server/src/main/java/com/planloom/settings/service/impl/BusinessDayServiceImpl.java)、[BusinessDaySettingsServiceImpl.java](../../server/src/main/java/com/planloom/settings/service/impl/BusinessDaySettingsServiceImpl.java) |
| 作息 | [ScheduleServiceImpl.java](../../server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java)、[ScheduleSlots.java](../../server/src/main/java/com/planloom/schedule/service/impl/ScheduleSlots.java) |
| 正式计划 | [DayPlanServiceImpl.java](../../server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java)、[DayPlanMapper.xml](../../server/src/main/resources/mapper/dayplan/DayPlanMapper.xml) |
| 执行/通知 | [ExecutionServiceImpl.java](../../server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java)、[ExecutionDeadlineNotification.java](../../server/src/main/java/com/planloom/execution/service/impl/ExecutionDeadlineNotification.java) |
| 归属/统计 | [TaskExecutionAttributionServiceImpl.java](../../server/src/main/java/com/planloom/task/service/impl/TaskExecutionAttributionServiceImpl.java)、[StatsServiceImpl.java](../../server/src/main/java/com/planloom/stats/service/impl/StatsServiceImpl.java)、[StatsMapper.xml](../../server/src/main/resources/mapper/stats/StatsMapper.xml) |
| 复习 | [ReviewSequenceServiceImpl.java](../../server/src/main/java/com/planloom/repetition/service/impl/ReviewSequenceServiceImpl.java)、[ReviewPassServiceImpl.java](../../server/src/main/java/com/planloom/repetition/service/impl/ReviewPassServiceImpl.java)、[ReviewRoundQueryServiceImpl.java](../../server/src/main/java/com/planloom/repetition/service/impl/ReviewRoundQueryServiceImpl.java) |
| 目标/路线 | [GoalLifecycleCore.java](../../server/src/main/java/com/planloom/goal/service/GoalLifecycleCore.java)、[GoalLifecycleExecutors.java](../../server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java)、[GoalRouteExecutor.java](../../server/src/main/java/com/planloom/goal/service/GoalRouteExecutor.java)、[GoalMapper.xml](../../server/src/main/resources/mapper/goal/GoalMapper.xml) |
| 待确认/规则 | [PendingChangeServiceImpl.java](../../server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java)、[PendingChangeExecutor.java](../../server/src/main/java/com/planloom/pendingchange/service/PendingChangeExecutor.java)、[RuleCoreService.java](../../server/src/main/java/com/planloom/rule/service/RuleCoreService.java) |
| 审计/历史 | [AuditServiceImpl.java](../../server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java)、[EntityHistoryServiceImpl.java](../../server/src/main/java/com/planloom/audit/service/impl/EntityHistoryServiceImpl.java) |
| MCP/安装 | [planloom-mcp.ts](../../local/src/planloom-mcp.ts)、[tools.ts](../../local/src/mcp/tools.ts)、[planloom-integrations.ts](https://github.com/coco2listen/planloom/blob/74c3e91f/local/src/planloom-integrations.ts)、[IntegrationServiceImpl.java](https://github.com/coco2listen/planloom/blob/74c3e91f/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java) |
| 前端 | [http.ts](../../web/src/lib/http.ts)、[providers.ts](../../web/src/app/providers.ts)、[DayFrame.tsx](../../web/src/features/dayplan/components/DayFrame.tsx)、[OrderedDayTimeline.tsx](../../web/src/features/dayplan/components/OrderedDayTimeline.tsx)、[useScheduleTemplateDraft.ts](../../web/src/features/schedule/hooks/useScheduleTemplateDraft.ts) |
| 契约/测试 | [openapi.yaml](../contracts/openapi.yaml)、[contract-checks.py](../contracts/contract-checks.py)、[verify.sh](../../scripts/verify.sh)、[DayPlanContractTest.java](../../server/src/test/java/com/planloom/dayplan/DayPlanContractTest.java) |

## 9. 外部参考

- SQLite WAL 的并发模型（读不阻塞写、写不阻塞读、单写者）：[SQLite Write-Ahead Logging](https://www.sqlite.org/wal.html)。用于评估“单连接池 + WAL”的实际收益。
- SQLite `busy_timeout` 的语义（累计睡眠后返回 `SQLITE_BUSY`）：[sqlite3_busy_timeout](https://www.sqlite.org/c3ref/busy_timeout.html)。用于评估超时分层。
- Spring Security 的 CSRF 与 SPA 配置：[Cross Site Request Forgery (CSRF)](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html)。当前 `.csrf(c -> c.spa())` 是官方推荐用法；自定义过滤器负责 Host/Origin/MCP 渠道，属于额外的本地威胁模型。
- MyBatis-Plus 乐观锁插件仅对内置更新方法生效：[Optimistic Lock Plugin](https://baomidou.com/en/plugins/optimistic-locker/)。用于核对 `UpdateWrapper` 写入的实际保护。
- MCP 客户端最佳实践：工具定义会占用上下文，工具多时应使用渐进发现：[Client Best Practices](https://modelcontextprotocol.io/docs/2026-07-28/develop/clients/client-best-practices)。用于评估 70 个工具的工具面。
- Java `ZonedDateTime` 的 Gap/Overlap 解析规则：[ZonedDateTime](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/ZonedDateTime.html)。当前 `resolve` 的语义与官方一致。
- Apple launchd 的 agent/job 模型：[Creating Launch Daemons and Agents](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/CreatingLaunchdJobs.html)。当前实现刻意不使用 `KeepAlive`，以保留“手动启动/登录启动”的产品语义。
- 同类本地优先产品：Actual Budget 以 SQLite 作为本地权威存储，并用迁移演进结构：[Database Details](https://actualbudget.org/docs/contributing/project-details/database/)；Super Productivity 是离线优先的任务、时间跟踪与每日计划工具：[GitHub](https://github.com/johannesjo/super-productivity)。两者说明 Planloom 的“本地 SQLite + 计划/计时”方向并不孤立，但 Planloom 的正式计划快照、全局执行时段不重叠和字段级审计比一般个人工具更严格。
- Hibernate Envers 的“每实体审计表”方案：[Hibernate Envers](https://docs.hibernate.org/core/4.0/devguide/en-US/html/ch15.html)。用于对比 Planloom 选择“通用操作记录 + 字段修订”的取舍：Envers 类型安全、可建外键，但需要为每个实体建表；Planloom 选择通用表，代价是多态引用无外键、读取逻辑更复杂。
