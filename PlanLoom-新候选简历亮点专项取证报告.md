# PlanLoom 新候选简历亮点专项取证报告

2026-12-06（America/Denver）｜用途：Java 后端实习面试选材｜取证版本：`dev@fc04a029`

**建议先核实「复习进度推导与批量撤销」的个人贡献。** 它有一条面试官容易追问到底的链路：一次复习覆盖两个范围，如何只推进各自当前轮次，写第二条失败时如何回滚，之后又怎样撤销达标并留下真实投入。本次在临时数据库和实际 HTTP 服务上验证了中途失败、完整回滚与重新提交。**自定义业务日紧随其后**，有明确记录的用户取舍和一个曾经漏掉的边界样本，与 Dawnward 的三个案例重合最少。**复盘统计**最容易用几行数据自证；如果只讲 SQL 和索引，会和已有候选竞争相同的展示空间。

三个方案都能由项目事实支撑。能否写进正式简历，仍缺本人独立完成或验收关键步骤的证据。以下排序用于分配复核与学习精力，不决定最终组合。

## 版本、资料与判读方式

| 核对项 | 结果 |
| --- | --- |
| 代码与工作区 | 在项目根检查 `git status`、`git rev-parse HEAD`、远端 `refs/heads/dev`。本地 `dev`、跟踪分支和远端均为 `fc04a029835eac86d32f0cb135b76d23080f35d1`。开始时无已跟踪文件改动，已有未跟踪的《PlanLoom-简历亮点优化后复核报告.md》。此次仅交付本文。 |
| 运行边界 | 单用户本机 Spring MVC 单体，Java 25、Spring Boot 4.1.3，实测 JAR 含 Spring TX 7.0.11、MyBatis-Plus 3.5.18.1、sqlite-jdbc 3.53.4.0。Web 与外部 Agent 经同一业务后端读写。SQLite 开启外键和 WAL，应用业务连接池上限为 1。 |
| 资料层次 | 读取仓库规范、issue tracker、需求、术语、ADR、手写 API 契约、V30 DDL、控制器／服务／Mapper、回归测试及当前前端用例。历史交叉核对 Git、GitHub #87 的子票和 PR #117、`.scratch/spec87-l6-l8/issues` 阶段记录。旧《技术事实资料》取证于 `eea59668`，旧《优化后复核报告》取证于本次 SHA。旧需求与后续批准口径不一致处，在各节指出。 |
| 主要对照 | 计时调度专项与本报告使用同一 SHA，开始时相关源码也无本地差异，故无实现差异可补。数据库架构简化已从候选中移除。Dawnward 的支付幂等、分页与索引优化、Redis 浏览量累计与批量落库按委托方给出的题目比较，本次未审计 Dawnward。 |
| 证据标签 | **本次实测**指当前提交、合成数据的实际输出；**历史验证**指具体提交的工单、补丁或既有报告；**源码事实**指可以检查的实现；**推演**指有明确前提的反例或风险。测试证明样例中的行为，个人能力需另行归因。GitHub 仓库为私有，正文保留样本和结果，仓库内相对路径均以此 SHA 为准。 |

[固定版本](https://github.com/coco2listen/planloom/tree/fc04a029835eac86d32f0cb135b76d23080f35d1) · [项目配置](server/src/main/resources/application.yml) · [全局决策 #87](https://github.com/coco2listen/planloom/issues/87) · [合入 PR #117](https://github.com/coco2listen/planloom/pull/117) · [历史技术事实](PlanLoom-简历亮点技术事实资料.md) · [同版本复核报告](PlanLoom-简历亮点优化后复核报告.md)

## 评分与优先级

表中直接给出加权分，各列满分即委托权重。个人项只计已留痕且能归到用户的具体动作，独立掌握仍待当面核验；0 表示暂不计证据分。其余五项按机制与普通 Java 后端实习工作的关联、需求的直接性、可推导深度、证据可重复程度及准备成本独立评估。总分是当前证据下的优先级判断，分差很小，不宜当作能力测量。

| 核实顺序 | 岗位匹配 /25 | 独立掌握与贡献 /25 | 业务与必要性 /15 | 技术深度 /15 | 结果证据 /10 | 学习回报 /10 | 合计 /100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1　复习进度与撤销 | 24 | 0 | 15 | 14 | 10 | 8 | **71** |
| 2　业务日与跨日归属 | 21 | 3 | 15 | 14 | 10 | 7 | **70** |
| 3　复盘统计与 SQL | 23 | 0 | 14 | 12 | 10 | 9 | **68** |

- **复习**把领域状态、Spring 事务和数据库约束放进同一个用户操作，且可以展示失败后的行数；需先学会解释三种日期与跨范围的撤销条件。若本人只熟悉“唯一键防重”，与支付幂等的重合会盖过这个案例的价值。
- **业务日**的 3 分来自 Q23 对默认值及晚睡使用代价的用户确认。它证明一次产品裁决，技术设计、实现和回归验收的分数留待补证。该案例与 Dawnward 最互补，但要同时讲对本地钟点、绝对时刻、过渡区间和写事务，准备成本最高。
- **统计**与实习常见 SQL 问题最接近，最短路径是手算两组错误连接的结果，再解释正确查询。其区别于 Dawnward 分页的部分是事实粒度、动态归属与空值语义；区别于 Redis 累计的部分是按当前关系读时重算。执行计划能支持索引选择，现有材料不能支持加速倍数。

## 本次隔离验证账本

| 对象 | 状态与可复核结果 | 证据能回答的问题 |
| --- | --- | --- |
| 后端 7 个测试类 | **通过**。`git archive HEAD server` 导出到临时目录，JDK 25.0.4.1，Maven Wrapper 离线执行 `test`，Surefire 另设临时 `user.home`。日志：`Tests run: 23, Failures: 0, Errors: 0, Skipped: 0`。分项为 `BusinessDaySettingsTest` 2、`ScheduleContractTest` 6、`RequestClockContractTest` 1、`DayPlanV30Test` 6、`StatsV30Test` 1、`RepetitionV30Test` 4、`BusinessSchemaMigrationTest` 3。 | 测试经 Spring／MockMvc 或直接对临时 SQLite 核对服务输出、约束和失败分支；部分通过 SQL 准备数据。每个类的总数包括相邻功能。 |
| 跨端回归 | **通过**。独立归档同 SHA 的 Web、MCP、服务端和主题依赖，按锁文件安装。执行 `npm run verify -- e2e day-review.spec.ts settings-schedule-direct-save.spec.ts --workers=1`，输出 `6 passed (16.0s)`。其中 1 项连真实 Spring、临时 SQLite、stdio MCP 和 Chromium：MCP 读待复习轮次，HTTP 确认并撤销后实际段仍在，任务移动后原阶段从 600 秒变 0，新阶段变 600 秒，浏览器读到“10 分钟”。另外 5 项使用路由桩测试设置页面，包括连续更改日界与时区只按顺序提交最新表单。 | 第 1 项验证跨端结果；达标确认／撤销通过 HTTP 发起。其余 5 项为浏览器交互证据，设置事务的持久化结果由后端用例验证。 |
| 第二条达标写入失败 | **通过**。同一 JAR，以随机端口启动并核对 PID、JVM home 和 JDBC URL 指向同一临时目录。创建同一任务的整项与主题序列，在昨日录入一条 10 分钟复习活动。从整项入口携 `execution:{}` 并请求主题附加覆盖。临时库建 `BEFORE INSERT ON review_pass` 触发器，仅在插入主题且同批已存在首条时执行 `RAISE(ABORT,'probe_second_member')`。HTTP 返回 `500 INTERNAL_ERROR`；失败前后读到的「达标行数、载体执行结果、执行段数」均为 `[0, null, 1]`。只删除该触发器，重提同一请求返回 201，读到 `[2, COMPLETED, 1]`。 | 首条已进入同一事务才可能触发故障；后续失败连同首条写入、载体状态一起回滚。该样例没有运行中计时，未验证停表时遇到相同故障。HTTP 500 是人为注入的非业务异常。 |
| SQL 和时间原语 | **通过**。当前 Mapper 查询的合成数据、执行计划及错误连接反例见统计节；JDK 25 实际时区转换见业务日节。 | 独立验证关系代数和 JDK 行为，不能换算为生产延迟、用户规模或长期可靠性。 |

服务端测试使用 `@TempDir` 和显式 JDBC URL；真实 HTTP 检查禁用通知助手，未使用正式数据库。未复跑全仓 `npm run verify`，本表只计本次专项。 [隔离数据库配置](server/src/test/java/com/planloom/IsolatedWorkspace.java#L18) · [跨端回归](web/tests/day-review.spec.ts#L6) · [设置页路由桩](web/tests/settings-schedule-direct-save.spec.ts#L37) · [隔离服务入口](local/test/isolated-service.ts#L28)

## 候选一　复盘统计与 SQL 聚合正确性

复盘回答“我在这个业务日具体做了什么”，周期统计回答“这些投入按今天的目标结构算去了哪里”。前者要保留可追溯明细，后者需要跨日分桶和分类汇总，两者共用执行事实。真实难点是同一行应该计几次，以及指标该跟随哪一个日期和哪一种归属。

### 复盘从一条实际时段出发

`GET /api/days/{date}/review` 进入 `DayReviewService.review`，读取同日计划、活动和备注，再查 `DayReviewMapper.review`。其 `actual AS MATERIALIZED` 以开始业务日期筛选物理执行段。复习标志有两条来源：载体本身指向复习序列，或者对该载体存在确认时间不早于段结束的达标记录。后者用相关 `EXISTS` 只取“有没有”；确认一次覆盖几个范围都不增加时段行数。有效且结束的段才计复习耗时，运行中另计数量与最早起点。按事实求和后截断到秒；复习筛选无有效记录时保留 `NULL`，有有效记录而不足一秒可得到 0。`COUNT(DISTINCT plan_item_id)` 回答的是有记录的计划项数。汇总来自所有候选段，明细复用同日日计划读到的段，SQL 补回载体归属异日、或同日正式计划缺失时会漏出的计划项段。 [复盘查询](server/src/main/java/com/planloom/dayreview/mapper/DayReviewMapper.java#L11) · [读取与装配](server/src/main/java/com/planloom/dayreview/service/DayReviewService.java#L51)

**本次实测。** 从当前 Java 注解抽取完整复盘 SQL，只将 MyBatis 占位符改为绑定参数。在系统 SQLite 3.54.0 内存库建最小列集，放入一条 40 分钟计划外执行段，载体无直接序列引用；同一载体有两条在段结束时确认的达标行。当前查询的「总实际秒、复习秒」为 `(2400, 2400)`，直接按载体连接两条达标行再求和得到 4800 秒。删除这两行，当前查询返回 `(2400, NULL)`。这是专门隔离 `EXISTS` 分支的查询级夹具；真实入口一般还会绑定主序列。当前 Spring 回归另有跨日、多范围、两条物理段合计 86,370 秒且只计一次的样本。 [多范围回归](server/src/test/java/com/planloom/repetition/RepetitionV30Test.java#L127) · [历史 #106 验收](https://github.com/coco2listen/planloom/issues/106#issuecomment-7438127466)

`EXISTS` 与先按载体去重的子查询都能保证行数，但涉及确认时间时也要保留与每一段结束时刻的比较。CTE 将同一组日期候选供汇总、活动集合和明细复用。显式物化是本版本的查询实现选择；没有量化实验证明它优于让优化器自行选择。历史审查实际发现的是已读取的同日明细被重复查询，`ce291a2c` 调整了读取路径；目前没有历史记录能证明用户曾在正式数据中看到 40 分钟变成 80 分钟。 [审查修复](https://github.com/coco2listen/planloom/commit/ce291a2c5db86e33ee4c4ccc67984cc385069f46)

### 周期统计分开计算三类事实

`GET /api/stats` 经 `StatsController → StatsService → StatsMapper.xml`。Java 从业务时钟确定锚点、周期和桶边界，一批提交所需窗口；Mapper 在数据库内分别计算实际、预计，另查任务完成数，服务再组织构成、趋势与主图。#107 落地主要后端逻辑，当前 HEAD 提交本身改动的是页面。 [统计服务](server/src/main/java/com/planloom/stats/service/StatsService.java#L74) · [聚合 SQL](server/src/main/resources/mapper/stats/StatsMapper.xml#L39) · [统计口径 #107](https://github.com/coco2listen/planloom/issues/107)

| 口径 | 实现、含义和边界 |
| --- | --- |
| 实际投入 | 事实粒度是 `execution_segment.id`，累加已结束有效段的 `ended_at - started_at`。段作废或所属计划外活动作废均排除。用 `plan_item_id` 区分计划内外。V30 的 CHECK 保证每段只连接计划项或计划外活动之一，所有者、任务、阶段连接均为主键查找，形成至多一行的关联链。全局实际连任务和阶段都省去。见 `StatsMapper.xml:4–17,42–61`、V30 migration `:458–474`。 |
| 预计投入 | 事实粒度是已发布业务日的 `plan_item.id`，取 `end_at - start_at`；未执行的已发布项照计，未发布日不进入预计值。差额为计划内实际秒数减预计分钟转秒。计划项时间窗按开始时刻归类。见 `StatsMapper.xml:62–96`、`StatsService.java:101–113,294–296`。 |
| 正式完成 | 独立按 `task.completed_business_date` 区间计任务行，一个有多段投入的任务仍只算一次。schema 约束完成状态与完成日期同时存在，撤销会清空日期。活动维度用当前任务活动标签，实际活动维度用计划项或计划外活动本身的标签。见 `StatsMapper.xml:113–126,54–59`、`TaskCompletionService.java:153`、V30 migration `:226–250`。 |
| 归属与分类 | 目标走 `task.phase_id → phase.goal_id`，阶段直接读取 `task.phase_id`，`LEFT JOIN` 保留未归属。任务迁移后，旧日期的计划、实际和完成数一起转移，全局不变。分类构成始终展示该时间范围全部分类，当前筛选只影响指标、主图和趋势，页面已说明。当前单归属结构下 `overlapSeconds` 固定 0，仍留在接口。见 `StatsMapper.xml:11–34,98–126`、`StatsService.java:123–125,264–283`、`StatsPage.tsx:126–130`、`docs/contracts/openapi.yaml:3633`。 |
| 跨日 | 采用记录持久化的业务日期和开始时间，统计窗口用 `[start,end)`；一个在业务日边界前 15 分钟开始、60 分钟后结束的时段，完整 60 分钟都落在起始业务日及起始分桶。统计无需逐日裁切。计时入口按实际开表业务日记录，直接补录计划项的独立入口传 `item.date()`，因此不要将所有写入路径泛称为从时间戳重新计算日期。日主图按业务日当地钟表的 4 小时生成边界，周以周一开始，未来日的桶保留空值。见 `ExecutionService.java:565,586,609,623,908–923`、`StatsService.java:160–235`、`StatsV30Test.java:160–168`。 |
| 空与零 | 总量用 `COALESCE`，靠 `recordedSegmentCount` 区别缺记录与显示精度下的零。300 ms 有一条有效记录，秒级显示为 0；没有记录时桶和趋势为 `null`。没有已发布日时预计 `null`，已发布且无匹配项时预计 0。未结束段可单独显示，但不进入实际总量。见 `StatsMapper.xml:55,62–96,127–133`、`StatsService.java:202–218,238–261,320–335`、`StatsPage.tsx:188–195`。 |

### 两张明细表按日期连接时，行数为何会相乘

内存夹具给同一天两个已发布计划项（90 分钟、30 分钟）、两个有效时段（计划内 60 分钟、计划外 30 分钟）、一个正式完成任务。如果直接 `execution_segment JOIN plan_item USING (business_date)` 再求和，每段与两条计划配对，四行导致实际 180 分钟、预计 240 分钟。正确结果为实际 90 分钟、预计 120 分钟、时段 2、记录日 1、完成任务 1。补 `COUNT(DISTINCT s.id)` 只能修数量，`SUM(DISTINCT duration)` 又会把两条独立的同长度时段错误合并。现在的 `actual`、`planned` CTE 各自先 `GROUP BY w.position`，最终每个子结果对一个 `position` 至多一行再联结；完成采用单独查询。同一个段同时落入一个趋势周期和它的主图子桶，是两个输出窗口分别测量，最终并无跨窗口累加。旧 #73 的共享任务也是另一种一对多关系，一个 120 分钟段可合法分别进入两个目标，但全局只记 120 分钟。应先定义每个输出的粒度，再决定按哪一个键聚合。错误 join 是复现用反例，Git 证据不足以断言历史线上曾用此错误 SQL。 [SQLite SELECT 与 JOIN](https://www.sqlite.org/lang_select.html) · [SQLite 聚合函数](https://www.sqlite.org/lang_aggfunc.html) · [#73 的 120 分钟验收例](https://github.com/coco2listen/planloom/issues/73)

### SQLite 原生能力、实测与局限

从 `fc04a029` 读取 V30 表和索引定义，展开实际 `StatsMapper.xml` 的 `aggregate(ALL/GOAL)`、`confirmedTasks(GOAL)`、`breakdown(GOAL)` SQL。用项目 Spring Boot BOM 管理的 `sqlite-jdbc 3.53.4.0`（`SELECT sqlite_version()` 返回 `3.53.4`）和系统 SQLite 3.54.0 双跑内存库。项目版本路径为 `server/pom.xml:5–10,65–68`。所有表、SQL 和夹具仅读取或建于内存，个人数据未参与。窗口结果可复核如下，四个窗口依次为首日全日、首日只含前半区间、已发布且仅有一条 300 ms 实际的次日、无已发布计划也无实际的第三日。

| 窗口 | 计划内实际 ms | 计划外实际 ms | 段数 | 有记录日数 | 计划 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 首日 | 3600000 | 1800000 | 2 | 1 | 7200000 |
| 首日早段 | 3600000 | 0 | 1 | 1 | 7200000 |
| 次日 | 0 | 300 | 1 | 1 | 0 |
| 第三日 | 0 | 0 | 0 | 0 | NULL |

目标实际和计划在主夹具里最初记给 A，修改任务阶段至 B 后，A 首日五列归零，B 得到原 A 数值；该变更分支在系统 SQLite 3.54.0 执行，服务层常规入口的覆盖另见 `StatsV30Test`。跨业务日段 85,000,000 ms 开始、86,800,000 ms 结束，首日边界 86,400,000 ms，实际 30 分钟全部留在首日。反例错误 join 在同一系统 SQLite 夹具得到 `(10800000,14400000,4)`。

- 实际项目引擎的 `EXPLAIN QUERY PLAN` 显示 `SEARCH s USING INDEX ix_execution_segment_date (business_date>? AND business_date<?)`、`SEARCH d USING INDEX ix_business_day_published (business_date>? AND business_date<?)`、`SEARCH p USING INDEX ix_plan_item_date_start (business_date=?) LEFT-JOIN`。后者仅显示日期前缀；当前 `w.start_at IS NULL OR …` 条件下，不能声称此计划还对 `start_at` 做索引范围访问。实际分类的 p/u/t 走主键，目标条件的阶段可走其主键/唯一索引。完成的目标查询在此夹具选 `ix_phase_goal`、`ix_task_phase`，不能泛称总会走 `ix_task_completed_business_date`。V30 DDL 见 `:873,887–893,909,922`。
- SQLite 的 `CROSS JOIN` 即使带 `ON` 也保留循环顺序，令小型 `windows` 先驱动日期索引查询。计划还显示 `GROUP BY`、`COUNT(DISTINCT)`、最终排序的临时 B-tree；属于聚合所需工作。索引能减少扫描，正确性仍由数据粒度、关系约束和先聚合后连接保证。EQP 只证实这组 DDL、输入及 SQLite 版本的计划，不能证明性能提升幅度、真实规模耗时或所有选择器都用相同索引。 [SQLite Query Optimizer](https://www.sqlite.org/optoverview.html) · [EXPLAIN QUERY PLAN](https://www.sqlite.org/eqp.html)
- 隔离 REST 测试 `StatsV30Test.java:55–133` 覆盖 5400 秒、预计 90 分钟、一项完成、作废时段、作废活动、跨业务日、活动标签、阶段变更、阶段目标变更、未归属、300 ms 为显示零、缺记录及未来空桶、日周月。在阶段目标变化那一步测试直接更新 DB，任务阶段变化使用 HTTP PATCH。夹具不能代替 DST 两次跳变的专项用例、足量数据下的 benchmark，以及迁移后旧共享目标的长期产品解释。
- 精度边界可从代码看出。服务对计划内外毫秒分别截断到秒后相加；两个来源各 600 ms 时可显示 0，总毫秒实际为 1200。分类又逐分类截断并隐藏显示为 0 的行，按分类展示的秒数不必与全局展示值严格可加。未观察到常用分钟展示受影响，这一点适合作为秒级 API 精度的明确取舍。见 `StatsService.java:264–283,320–335`。
- 方案选择。现有 SQL 利用原生 CTE、`SUM`、`COUNT`、`GROUP BY` 和 FK/PK 即可完成大部分工作，Java 负责业务时钟和展示口径。将两个独立查询分别返回 Java 合并也能保证同等粒度，SQL 更短，代价是额外往返和结果对齐，前提是保持同一读事务。使用静态 SQL VIEW 可复用有效时段筛选，但按传入日期动态分桶和筛选仍需外层查询。提前维护汇总表只有在真实延迟证据出现后值得比较，尤其迁移阶段、撤销时段、补录或修改来源都需要回算。旧的按发生时快照机制只在确实需要冻结当时归属或多目标历史追溯时成立。 [SQLite CREATE VIEW](https://www.sqlite.org/lang_createview.html)
- 外部项目可用于理解事实模型。Kimai 的 `TimesheetRepository` 以 timesheet 为事实，记录 duration，沿 project/customer 等固定归属查报表；适合比较管理多个报表维度的维度链。ActivityWatch 存各来源 bucket 的事件，报表根据当前规则为桌面事件分类，更接近本地查询当前口径。两者的一手资料未显示 Planloom 的已发布计划对照、正式完成确认和可配置业务日这组组合需求，无法直接套用，亦缺少可比的实际采用数据。 [Kimai TimesheetRepository](https://github.com/kimai/kimai/blob/main/src/Repository/TimesheetRepository.php) · [ActivityWatch 数据模型](https://github.com/ActivityWatch/docs/blob/master/src/buckets-and-events.rst) · [ActivityWatch 分类规则](https://github.com/ActivityWatch/docs/blob/master/src/features/categorization.rst)

### 历史、归因与讲述

1. `47047818` 实现核心口径，主要读取计划版本、实际时段、目标关系，再在 Java 中组织数据。PR #6 合并了 S3 复盘、复习与统计。 [初次实现](https://github.com/coco2listen/planloom/commit/47047818) · [PR #6](https://github.com/coco2listen/planloom/pull/6)
2. #73 明确支持按发生时归属和跨目标共享，`b2a4af92` 与 `646b58e6` 随 PR #84 合入。 [#73](https://github.com/coco2listen/planloom/issues/73) · [PR #84](https://github.com/coco2listen/planloom/pull/84)
3. #87/T19、#107 明确改为当前归属，`4e438db1` 重写 mapper、增加阶段维度并引入 `StatsV30Test`。#107 的 owner 评论记录阶段验收通过，也如实记录当时全量验证被旧用例阻塞且和基线对照无新增。#114 的 `b9f3aa5d`、`dfdfae35` 同步 Web，补键盘交互及预计口径。两票随 PR #117 合入。 [#87](https://github.com/coco2listen/planloom/issues/87) · [#107](https://github.com/coco2listen/planloom/issues/107) · [#114](https://github.com/coco2listen/planloom/issues/114) · [PR #117](https://github.com/coco2listen/planloom/pull/117)
4. OpenAPI、数据库文档和对应验收题均支持当前规则。旧 F79 `docs/product/requirements.md:2173` 和 ADR 0002 仍描述原有历史归属，这是可确认的文档冲突。V30 迁移优先选择带阶段的归属，多条按建立时间与 ID 降序择一，只有目标时归入专用「未分阶段」，见 `docs/design/database/schema.md:44` 和 V30 migration `:624–701`。因此旧共享任务的各目标历史结果可以变动。两版选择服务于不同的问题，不能据此宣称纠正了旧口径的计算错误。
5. Git 核对显示 `4e438db1`、`b9f3aa5d`、`dfdfae35` 和 `fc04a029` 的 author 为 `silas`；PR #117、#84 作者及合并者为 `coco2listen`，PR 提交关联账号显示 `coco8talk`。这些记录能说明提交、集成和验收归属，无法区分代码逐行由谁构思、手写或通过代理生成。

面试建议从三个事实粒度出发，用「两段 × 两计划项」手算，再解释为什么 `SUM(DISTINCT duration)` 会吞掉合法同长度时段。追问业务日边界时，给出「边界前开表 15 分钟，边界后停表 45 分钟，60 分钟整体归起始桶」。追问业务取舍时，说明「归属改变后旧日报随新分类重算，同时全局时间守恒」。追问性能时，说清楚实测的具体 `SEARCH`、实际只使用复合索引日期前缀和临时 B-tree，以及真实数据规模延迟仍未验证。

## 候选二　自定义业务日与跨日归属

### 从晚睡场景到三种时间语义

ADR 0001 记录了两个具体场景：00:30 的 Plan Tomorrow 应把刚开始的自然日白天当作规划目标，01:00 的复盘仍应能看到此前的一天。在 `Asia/Shanghai` 配置 04:00 日界时，11 月 23 日 00:30 的自然日期是 11 月 23 日，业务日期仍为 11 月 22 日，绝对时刻为 11 月 22 日 16:30 UTC。业务日期给「今天／明天」、计划归属、复盘和统计使用，自然日期用于本地钟表表达，绝对时刻用于比较、持久化和算耗时。23:30 至次日 01:30 的一段活动完整归开始所在业务日，保留两端和全部时长。计划项原定业务日期与实际执行时段业务日期也各自独立，实时开表按自己的真实开始时刻入账；手工补录在载体所属业务日内校验开始时刻，累计统计按已存 `execution_segment.business_date` 聚合。例子是按已记录规则推演，需求文字没有提供一宗由用户数据证实的事故。 [ADR 0001](docs/adr/0001-business-day-boundary.md#L1) · [需求 F26](docs/product/requirements.md#L882) · [计时入口](server/src/main/java/com/planloom/execution/service/ExecutionService.java#L552) · [统计 SQL](server/src/main/resources/mapper/stats/StatsMapper.xml#L39)

默认 00:00 与开放自定义是独立决定。历史 Q23 明确记录「用户确认接受午夜后规划、复盘需自行改日界」，Q29 拒绝按睡眠推导，理由是星期覆盖和例外会让日期漂移。ADR 曾采用 04:00 默认，`GLOSSARY.md:30` 还保留该旧值。默认现由当前需求、T09 和测试核准为设备时区加 00:00。历史 Q23 还曾允许无固化数据时当日直接生效，T09 后所有保存统一从下一业务日生效，今天及以前保持原样，未来计划在必要时重新归属。ADR 0001 第 8–14 行仍混有旧的延期、取消、版本校验、同日初始化策略，阅读时应以 T09 决策及该提交的可执行行为为准。 [历史 Q23/Q29](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-trim/issues/01-trim-grilling.md) · [需求概述](docs/product/requirements.md#L8) · [T09](https://github.com/coco2listen/planloom/issues/97) · [设置契约测试](server/src/test/java/com/planloom/settings/BusinessDaySettingsTest.java#L65)

### Java、数据和写事务如何兑现

- `LocalDate` 是日期标签，`LocalTime` 是可配日界，`ZoneId` 携带 IANA/Java 时区规则，`Instant` 是时间线坐标。日期 `D` 的起点以 `D−1` 生效的设置解析 `D` 的日界，终点以 `D` 生效的设置解析 `D+1` 的日界。相邻业务日从同一个表达式求出共享端点，精确落在端点的时刻归后一日。服务先按 `start_at <= instant < end_at` 查询固化行，否则以配置历史求区间。DTO 提供带 offset 的起止与区间分钟数。业务日短于/长于 24 小时无需特殊分支，非正区间会被拒绝。 [业务日服务](server/src/main/java/com/planloom/settings/service/BusinessDayService.java#L49) · [区间求值](server/src/main/java/com/planloom/settings/service/BusinessDayService.java#L232) · [Oracle Java 25 ZonedDateTime](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/ZonedDateTime.html)
- 本地钟表映射容许零、一个或两个有效 offset。日界使用 `atZone` 的原生策略，Gap 按跳变长度向后移、Overlap 默认取较早 offset。用户输入计划或补录时间时，`resolve` 读 `getValidOffsets`，Gap 返回 `422 INVALID_LOCAL_TIME`，Overlap 默认第一个 offset，提交明确有效 offset 可指向第二次出现。每个 REST 请求的业务时钟在请求属性中留一份采样，避免同一写操作前后刚好跨日。 [输入解析](server/src/main/java/com/planloom/settings/service/BusinessDayService.java#L157) · [请求时钟](server/src/main/java/com/planloom/config/BusinessClockConfig.java#L27) · [Oracle Java 25 ZoneRules](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/zone/ZoneRules.html)
- `day_boundary_setting` 保存配置及其生效日期，`business_day` 保存日期键、绝对起止（epoch ms）、时区、日界、配置引用和 `published_at`。发布标记让空正式计划与未发布日期可区分。业务日被正式计划、执行、计划外活动或复习达标引用时通过 `fix` 写入。已有固化范围时逐日从相邻端扩展，SQLite 插入触发器校验连续，发布触发器保护已设的发布时间，执行触发器校验开始时刻属于业务日。固化范围可包含没有独立业务引用的中间日，未来的已固化行也可由设置变更刷新。触发器约束各自有适用的写语句范围，连续性并不是 SQLite 对任意 `UPDATE` 的自动保证。 [业务日持久化](server/src/main/java/com/planloom/settings/service/BusinessDayService.java#L112) · [V30 表结构](server/src/main/resources/db/migration/V30__simplify_business_schema.sql#L115) · [V30 触发器](server/src/main/resources/db/migration/V30__simplify_business_schema.sql#L931)
- `PUT /api/settings/business-day` 进入 `BusinessDaySettingsService.update` 写事务。它以采样到的今天加一天作为生效日期，校验时区和整点，校验过渡日起点与今天终点一致、候选日有效、受影响的单日作息例外仍可解析。接着刷新从生效日起的已存业务日（区间右移的行倒序处理，避免新端点先撞上尚未移动的旧端点），移除更晚的旧配置，按未来计划最早和最晚绝对开始时刻补齐目标日，给尚未发布的目标日继承源计划最早 `published_at`，SQL 最后只改计划项的 `business_date`。同一事务令验证或搬移失败时，配置、区间、目标发布标记和归属一起回滚。例：UTC 00:00 改 Tokyo 02:00，过渡日 17 小时，22 日 23:00 UTC 项移到业务日期 23 日，其绝对起止保持原值。现行测试还覆盖再次修改日界后两项重新归回同一业务日。 [设置事务](server/src/main/java/com/planloom/settings/service/BusinessDaySettingsService.java#L53) · [目标发布 SQL](server/src/main/java/com/planloom/settings/mapper/BusinessDayMapper.java#L17) · [归属更新 SQL](server/src/main/java/com/planloom/dayplan/mapper/PlanItemMapper.java#L37) · [回滚测试](server/src/test/java/com/planloom/settings/BusinessDaySettingsTest.java#L161)

### 已核验的历史、运行结果与推演边界

- `61874320` 的 Git 作者元数据为 silas，提交把晚睡场景及 04:00 原默认写入 ADR。后续 Q23 留有用户确认默认 00:00 的文字记录。重构工单 #97 与总工单 #87 由仓库所有者 `coco2listen` 发出；`e6de5dca` 与 `0c458450` 的 Git 作者为 silas，合入同账号发起的 PR #117（merge `31ab235f`）。证据支持关联决策、工单和提交，Git 元数据不单独证明每段代码由本人独立编写。 [最初 ADR 提交](https://github.com/coco2listen/planloom/commit/61874320) · [T09 工单](https://github.com/coco2listen/planloom/issues/97) · [重构 PR](https://github.com/coco2listen/planloom/pull/117)
- `0c458450` 是可查的工程回归修复。首个已发布业务日在将来时，调整时区/日界可能令计划实际开始落入比当前最早固化日期更早的目标日。旧逻辑只覆盖了日期范围晚端，迁移 SQL 找不到更早的目标行。修复先根据最早和最晚开始时刻固化两端，测试经 HTTP 发布、改配置并查询目标计划，断言计划移入更早的业务日、起止和标识保持原值，并可在目标日读取正式计划。未找到客户生产数据受损或实际线上事故报告。 [修复提交](https://github.com/coco2listen/planloom/commit/0c45845094a897d23167cabaf6e8a8ae1beeb0a7) · [隔离回归](server/src/test/java/com/planloom/dayplan/DayPlanV30Test.java#L136)
- 隔离测试代码可追到：设备默认、无固化行也下一日生效、28/17/48 小时过渡、端点连续、历史不动、未来原时刻不动、同日反复改动、目标发布和写入失败回滚。另有例外失效拒绝、跨界作息、DST 输入双 offset 与 Gap 拒绝、每请求一采样、跨业务日执行按实际开始归属。GitHub #97 的仓库所有者评论记录历史候选 `0c458450` 定向 Java 用例共 27 项通过，另一次全量验证停在 Java 测试，98 项中 8 失败、43 报错；两者均为历史候选结果。本章节另以本机 JDK 25 JShell 验证 Java 原语：纽约 2026-03-08 02:30 按 `atZone` 得 03:30−04:00，有效 offsets 为空；2026-11-01 01:30 有 −04:00、−05:00，两个自然日分别 23、25 小时。该检查未启动 Planloom 或读取个人 SQLite。 [历史候选结果](https://github.com/coco2listen/planloom/issues/97#issuecomment-7437503756) · [设置测试](server/src/test/java/com/planloom/settings/BusinessDaySettingsTest.java#L65) · [作息与 DST 测试](server/src/test/java/com/planloom/schedule/ScheduleContractTest.java#L168) · [请求时钟测试](server/src/test/java/com/planloom/config/RequestClockContractTest.java#L46) · [执行归属测试](server/src/test/java/com/planloom/execution/ExecutionV30Test.java#L326)

### 必要性、替代与面试追问

- 自然日或设备时区即时分组最省代码，适合只做墙上日期显示的应用。它无法表达明确要求的凌晨归属与历史稳定。以 UTC 时间线减四小时再投影的写法有具体反例：JShell 中纽约 2026-03-08 04:30−04:00 已跨 04:00 日界，往绝对时间退四小时却得到 3 月 7 日 23:30−05:00，从而把它分到前一天。仅存「日期标签 + 绝对起止」在只支持历史分组时可行，Planloom 还要查询无计划日区间、显示时间轴、解释 DST、计算和更新未来作息，所以需要集中求日界和保留配置历史。显式固化已引用业务日能保住历史时刻，IANA 时区规则会随政策变动。按每个日期连续固化增强查询和完整性，也带来与跨过的天数成正比的补齐写入，该补齐循环未见独立步数上限，尚无压力测试数据可以量化这一成本。 [业务日计算与固化](server/src/main/java/com/planloom/settings/service/BusinessDayService.java#L112) · [IANA TZDB](https://www.iana.org/time-zones)
- Anki 的一手资料提供了贴近的复习场景对照。用户可设置日切，官方手册的默认是 04:00，按当前时区决定新一天显示哪些卡；源代码走后端 `sched_timing_today` 返回 `days_elapsed`、`next_day_at`，桌面端按后者重新装载队列。Anki #5808 记录了修改日切后已排回调仍在等旧时间的问题，属于 Anki 的故障证据。此对照支持可配日切对晚睡用户具有产品意义；Anki 的卡片队列设计不能直接回答 Planloom 的独立业务时区、过去归属与未来计划迁移问题。Google Play 显示 AnkiDroid 下载量为 10M+，仅能佐证该生态的使用规模；桌面端活跃人数、日切功能使用率和跨产品可比人数均未知。 [AnkiDroid 商店记录](https://play.google.com/store/apps/details?id=com.ichi2.anki) [Anki 手册](https://docs.ankiweb.net/preferences.html#review) · [Anki 调度器源码](https://github.com/ankitects/anki/blob/main/pylib/anki/scheduler/base.py) · [Anki #5808](https://github.com/ankitects/anki/issues/5808)
- 面试可先手推「今天不变、明天旧规则起新规则止」，再验证 `end(D) == start(D+1)` 与端点唯一归属。随后区分「移动计划所属日期」与「改写原定时间」，解释为什么从所有待搬项的最小、最大绝对开始时刻确定目标范围，并用故意拒绝 `UPDATE` 的用例说明外层事务对回滚完整性的作用。SQLite `RAISE(ABORT)` 提供失败信号，整个多语句设置变更由 Spring 事务回滚。可进一步追问整日跳变的 IANA 特例与远日期填充，此次只验证了代表性 DST 和已知过渡日。 [SQLite 触发器](https://www.sqlite.org/lang_createtrigger.html#the_raise_function) · [事务与回滚用例](server/src/test/java/com/planloom/settings/BusinessDaySettingsTest.java#L161)

## 候选三　复习进度推导与批量撤销

**技术主线。** Planloom 用用户确认的达标事实推进各复习范围。一个执行片段可服务多个范围，一次确认可产生多条达标事实，而执行时段始终只有一条。轮次、后续到期日和自然结束由读模型重算。撤销操作在整个批次上检查各成员的后续轮次，再原子删除达标事实并保留承载记录与执行结果。这是业务事实、可派生状态和事务边界的设计案例。

### 需求及事实边界

- F68 把完整主题和整项学习视为可以分别完成的范围，首轮根据对应的实际学习业务日计算，后续根据上一轮的实际完成业务日和对应间隔。同一轮可跨日分段，用户完成整轮后才确认。一个片段覆盖多个已到期范围时，用户按明确勾选的范围一次确认，撤销一并生效，实际时长只计一次。逾期保留当前轮。F21 及 F65 将正式任务完成、学习完成、实际投入和复习达标分别定义。见 `docs/product/requirements.md:48,1166,1905–1908,1975,2021–2026` 及 [#71](https://github.com/coco2listen/planloom/issues/71)、[#72](https://github.com/coco2listen/planloom/issues/72)。
- 存学习事实的正常入口是 MCP `record_task_learning_completion` 对应的 `PUT /api/tasks/{taskId}/learning-completion`。序列以实际业务日为基准，创建时取当前默认间隔；重交等价事实读回，已存在同范围且事实不同报冲突。具名主题和整项按独立序列保留，存学习事实不会修改正式任务完成状态。正式确认需要复习的任务时，若未已有整项学习事实，沿旧入口开启基于任务完成日期的序列；撤销正式任务完成只作废那条隐式创建的序列，保留已独立登记的学习事实。见 `server/src/main/java/com/planloom/repetition/controller/RepetitionController.java:61`、`repetition/service/ReviewSequenceService.java:66–90,125–169`、`task/service/TaskCompletionService.java:72–85,111–148`（本节 Java 短路径均相对于 `server/src/main/java/com/planloom/`）。

### 数据与进度推导

- V30 的事实表 `review_pass` 对 `(sequence_id, round_no)` 有普通唯一约束，轮次为正整数，承载二选一（`plan_item_id` 或 `unplanned_activity_id`），指向载体、序列和实际完成业务日的外键均为 `RESTRICT`。每条记录还存 `confirmed_at`、`batch_id`，有批次索引及两种载体索引。序列的手动控制状态、间隔和学习事实持久化。V27 的旧版有效达标以 `revoked_at IS NULL` 的唯一部分索引和软撤销表示，V30 迁移只保留有效行，借旧 `operation_id` 恢复批次，用 `COALESCE(actual_completion_business_date, completion_business_date)` 兼容旧达标日期。见 `server/src/main/resources/db/migration/V27__learning_completion_and_review_rounds.sql:126–151,193–199`、`V30__simplify_business_schema.sql:478–490,835–840,925–929`、`docs/design/database/schema.md:55–63`。
- `ReviewSequenceConverter` 顺序扫描配置间隔。有起算基准才计算 `due = baseline + interval`，一轮有达标事实则以其实际完成日作为下一轮基准，否则基准为空。手动暂停、结束、作废读持久化状态；持久 `ACTIVE` 且有效事实数等于配置轮数时显示自然 `ENDED`。撤销最后一轮或在自然结束后追加轮次可恢复有效 `ACTIVE`；主动结束仍由持久状态保持。调整保留已达标轮次的间隔；追加可为 0 天。候选查询依旧只取每序列第一个未达标且截至查询日到期的轮次，任务删除后保留历史与保底任务名并退出候选。见 `repetition/model/converter/ReviewSequenceConverter.java:27–71`、`repetition/service/ReviewSequenceService.java:182–240`、`repetition/service/ReviewRoundQueryService.java:54–87`。
- 例如学习日 11 月 15 日、首两轮间隔 1 和 3 天，首轮到期 11 月 16 日，实际 11 月 19 日完成，下一轮到期 11 月 22 日；撤销首轮后，首轮仍在 11 月 16 日到期、第二轮到期日重回空。结束时刻按规划空间业务日解析，时段统计仍归它开始时所属业务日。此例有测试固定日期，见 `server/src/test/java/com/planloom/repetition/RepetitionV30Test.java:127–187`。

### 多范围确认与整批撤销

1. `POST /api/review-sequences/{sequenceId}/rounds/{round}/pass`，由路径主轮次和承载记录建立归属。承载必须是当前正式复习计划项或未作废的计划外活动，并精确匹配任务、序列和轮次。后端验证主轮及每个额外范围是各自进行中序列的首个未确认轮次，额外范围只能关联同一原任务，每个序列至多一次。Web 额外勾选还按预览完成日筛到期范围，默认只确认主轮。**当前 API 校验日期下限是学习完成或上轮完成业务日**，主轮支持提前，额外范围后端亦无 `dueDate <= completedDate` 的独立闸门。因此可写“Web 只列已到期可选范围”，描述 API 时要按实际校验措辞。见 `repetition/service/ReviewPassService.java:60–97,138–161,222–261`、`web/src/features/execution/components/ReviewPassFields.tsx:25–69`。
2. 若用户提交 `execution`，同一事务可停止指定载体的计时并写入本次执行完成。主载体有可用结束片段则以最后结束时刻映射实际业务日，否则回退载体业务日。所选轮次如有片段结束在更晚的业务日，拒绝本次确认。完成日在未来或早于任一范围的前置事实也拒绝；同日有效。预览只估算载体日期，真正写入重新计算。投入查询汇总直接关联载体和达标关联载体，按轮次与载体分组以去除重复路径，只取有效、有结束时间的片段；仅通过达标关联来的范围只读取确认时点前已结束的片段。同一个片段可投影进多个范围的详情，每日复盘以执行时段为基表，用 EXISTS 判定复习分类并归总，批次多个达标行不会复制同一片段的统计份额。见 `repetition/service/ReviewPassService.java:84–113,163–203,254–261`、`repetition/mapper/ReviewInvestmentMapper.java:18–61`、`dayreview/mapper/DayReviewMapper.java:12–49`、`execution/service/ExecutionService.java:333–360`。
3. `POST …/pass/undo` 可从批次任一成员找到同一 `batch_id`，服务逐成员检查序列未作废、同序列无已达标的更后轮次。存在任一阻塞时返回 409 并保留整批；否则一条按批次的 `DELETE` 删除达标事实，接口返回发起轮所属序列的新视图。承载的执行结果、计时、原计划仍可回看，已撤销的主轮可重新确认。有效达标时载体受删除/改归属/作废保护，部分执行时段修改也会因改变既有实际完成业务日被拦截；这不等同于冻结所有时段操作。见 `repetition/controller/RepetitionController.java:96–118`、`repetition/service/ReviewPassService.java:115–135,206–211`、`execution/service/ExecutionService.java:1047–1097`、`web/src/features/execution/components/ExecutionDetails.tsx:435–445`。
4. 仓库声明 Spring Boot 4.1.3，本机缓存的该版 BOM 管理 Spring Framework 7.0.11、sqlite-jdbc 3.53.4.0。两类写操作均在 Spring 声明式事务内。外部入口经 Controller 调用 Service，执行更新经过另一个 Spring Bean 的同数据源事务入口，默认 `REQUIRED` 加入当前事务。逐范围 check/write 即使在写入部分范围后发现错误，运行时业务异常也会整批回滚并回退同请求内的停止计时/完成操作。应用默认用单连接 Hikari 池和 SQLite WAL，正常单实例内的数据库事务串行取得连接；数据库唯一约束守住重复轮次，服务把匹配的唯一冲突映射为 `409 REVIEW_ROUND_ALREADY_PASSED`。不应把这一结果扩展到其他进程互抢数据库的 HTTP 错误表现，通用处理器把 SQLite `BUSY/LOCKED` 归为 500，且同一请求无通用自动重试。见 `server/src/main/resources/application.yml:10–19`、`config/AppConfig.java:44–48`、`repetition/service/ReviewPassService.java:60–95,276–294`、`common/exception/GlobalExceptionHandler.java:137–141`。[Spring 声明式事务语义](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html) · [SQLite 隔离及单写者语义](https://sqlite.org/isolation.html) · [SQLite UNIQUE 与 CHECK](https://sqlite.org/lang_createtable.html)

### 验证、取舍和表述

- `RepetitionV30Test` 经 MockMvc 验证学习重交和范围隔离、暂停继续、调整/结束、跨日片段按开始日汇总、多范围共用一个批次和实际日期、后续轮阻塞、从另一成员撤销并重提，以及撤销前后执行片段与承载资料全列一致。并发双请求预期一个 201、一个业务码明确的 409，最后恰有一条达标，一个载体更新成功；这个测试在单应用默认数据库连接条件下验证，未独立覆盖多进程写争用。末轮用例验证自然结束的库内状态仍是 `ACTIVE`，撤销回到进行中，追加零日可立即到期，删除任务保留历史。另有浏览器测试经 HTTP 完成确认与撤销，并在浏览器核对复盘详情；该用例不直接覆盖多范围弹窗勾选。见 `server/src/test/java/com/planloom/repetition/RepetitionV30Test.java:94–267`、`server/src/test/java/com/planloom/setup/BusinessSchemaMigrationTest.java:137–207`、`web/tests/day-review.spec.ts:6–81`。此处统计的是仓库用例覆盖，运行结果以整份报告的执行记录为准。
- 可追问的边界包括通过直接 API 选择尚未到期的额外范围，以及多个外部连接写争用时的返回。当前 `review_pass` 不保存已撤销记录，`batch_id` 是聚合撤销用的关联键，没有独立批次实体及审计回放轨迹。数据库唯一约束只证明一个序列轮次最多一条有效事实，状态机、序列连续性、批次成员同任务及日期顺序由写服务保障。读取成本随序列、已配轮次和实际投入量增长，仓库证据未给出性能收益数据。
- 当前范围下，原生事务配合唯一约束，以及从稳定事实计算投影，足够维持原子性和同源状态。维护一份可写 `nextDueDate` 会让确认、撤销、追补和调间隔都承担同步；SQLite 生成列只支持同一行上的标量表达式，无法引用达标表、子查询和聚合，无法替代这一跨记录投影。若业务要求保留每次撤销供审计，可考虑旧方案那类软撤销与部分唯一索引；若采用完整事件回放，则还要定义投影、事件版本与恢复，当前单人用例只有保留真实执行历史这一要求。Anki 是成熟的间隔复习参考，其 FSRS 依据回忆难度、稳定性等状态并以目标记忆保留率决定计划。Planloom 采用用户设定的范围与日历间隔，主要问题是用户确认、跨日计划和按批次撤销；Anki 的排程算法不能直接满足这些需求，也无可比的采用数据可用于证明此处架构。参考 [SQLite 生成列限制](https://sqlite.org/gencol.html#limitations)、[SQLite 部分唯一索引](https://sqlite.org/partialindex.html#unique_partial_indexes)、[Anki 牌组设置与 FSRS](https://docs.ankiweb.net/deck-options.html#fsrs)。
- Git 可核实需求演进。`f64e32ad`、`4a4b3e81` 引入/合流 [#71 学习事实与增长轮次](https://github.com/coco2listen/planloom/issues/71)；`61165032`、`3f618db6`、`220abb6f` 推进并合入 [#72 分段与跨范围](https://github.com/coco2listen/planloom/issues/72)；`c591d62a` 是 [#105 复习序列、达标批次与撤销重构](https://github.com/coco2listen/planloom/issues/105) 的主要实现，`ade72a03` 补提前/逾期断言，`11505d8b` 合并，`5177ce27` 收敛服务和 Controller 结构，当前 `fc04a029` 收敛相关前端模块。对应主要提交作者在本地 Git 为 `silas`。#105 的阶段验收记录核对了提前／逾期、整批撤销、删除任务后保留历史，后续由 PR #117 集成。仍无法从提交或验收账号定位是谁最先要求批次语义、选用唯一约束或亲自验收。 [#105 阶段验收](https://github.com/coco2listen/planloom/issues/105#issuecomment-7438125831) · [#112 前端验收](https://github.com/coco2listen/planloom/issues/112#issuecomment-7439204386) · [PR #117](https://github.com/coco2listen/planloom/pull/117)

## 面试准备与个人归因

下面的题目可以测试**今天能否独立掌握**。答对后可以提高掌握度判断，仍需同时说明**当时实际承担的工作**。资料中能查到的需求决定、项目验收记录与个人亲手完成验收是三个不同层次。

| 候选 | 学习的最小范围与独立作答题 | 最值得补的一条个人证据 | 不宜入选的情形 |
| --- | --- | --- | --- |
| 复盘统计 | 先画时段、载体、达标和任务归属的基数，再手写半连接与先聚合后连接。给出两段等长数据解释为什么 `SUM(DISTINCT …)` 会少算，最后解释 `NULL`、0、截断和索引命中各自说明什么。 | 当时是谁决定按当前归属重算？本人是否给过一组能区分错误与正确 SQL 的输入和预期，或曾用具体结果驳回错误输出？可对照 #73、#106、#107 的样本。 | 只能认出 CTE 语法，讲不清一个 JOIN 会生成几行；或只能重复 Dawnward 已有索引案例，拿不出统计口径或验收的参与证据。 |
| 业务日 | 掌握 `Instant`、`LocalDate`、`ZoneId`、`ZoneRules`、半开区间和事务回滚。在纸上安排 UTC 04:00 改 06:00，解释一个未来 04:30 计划为何应前移一天、ID 和绝对时刻为何不动。再判断纽约两个 01:30 怎样区分。 | Q23 明确有用户确认；请补充是否本人提出 00:30 规划问题、比较过哪些定义，以及是否独立给出“目的日还没有行”的样本或核验过移动后的时间。技术归因以当时对话、退回理由或验收输出为据。 | 只能讲晚睡场景，无法解释新旧日界如何衔接；或主要材料是 AI 收敛旧待生效机制，难以交代本人对现行业务规则或反例的贡献。 |
| 复习进度 | 学会区分事实与派生状态、唯一约束与业务不变量、事务与请求幂等。画出 A、B 两范围共同确认首轮，B 单独确认第二轮；预测先撤 A1 和先撤 B2 的结果。再说明第二条插入失败时什么必须回滚、哪些真实投入必须留下。 | 本人是否要求过“一次学习覆盖两范围，反悔也应整组撤销”？是否亲自发现过允许部分撤销会造成的轮次矛盾，或用失败注入、双请求或数据对账验收过？本次研究助手的故障注入不能归给本人。 | 只会讲“加事务和唯一键”，把重复请求的 409 当作返回相同成功结果、把单连接双请求推广成分布式幂等，或把固定间隔描述为自研记忆算法。 |

若本人确认当时只负责提出需求，应把产品取舍和验收贡献明确限定在能举证的动作。若能说明自己最初接受了哪种方案、以什么反例改判、最后怎样独立验证，即可据此重评个人项；也可能使三个候选的排序倒转。三项都缺这样的材料时，全部留作面试讨论案例，正式简历可以一项也不选。
