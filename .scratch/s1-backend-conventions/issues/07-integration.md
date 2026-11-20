# 07: 收尾生成配置、工程规范与全量验收

**What to build:** 维护者可以从干净工作区生成模型、构建并验证整个 S1 后端，依据更新后的规范继续开发。

**Blocked by:** 01、02、03、04、05、06

**Status:** resolved

- [x] 核对全部已实现 HTTP 方法与路径，确认 Controller 已自行声明映射和参数绑定，再移除旧 API 接口生成配置。保留 DTO、VO、Problem 的生成和 OpenAPI 契约校验。
- [x] 同步 ADR 0005、0006、0012 及工程规范，覆盖返回类型、路由、Service 分层、Java 可读性、Hutool 和 MyBatis-Plus 规则。
- [x] 核查全部手写生产与测试 Java，补齐共享模块遗漏的显式类型、公共方法修饰符、Service 分层、Hutool、换行和业务注释要求。
- [x] 逐项核对 S1 手写业务 SQL 与原 Lambda 查询的迁移或保留理由；展开 SQL 片段、子查询、CTE 和集合分支，检查每条业务查询最多访问两张表。
- [x] 从干净产物完成模型生成、编译和完整后端回归，核对固定与动态成功状态码、响应头、Result 和 Problem。按 Spec 验收项记录结果和证据。

## Comments

按 f603308 生成接口对账现有方法，Setup 6、Settings 6、Schedule 15、DayPlan 13、Execution 18，共 58 个。逐项比对 HTTP 方法、完整路径、produces、consumes、绑定位置与名称、必填性、默认值和校验注解。仅模型生成的 clean verify 通过全部 11 个后端测试，生成目录中只有 model 包。HTTP 缺少必填查询参数、幂等请求头及响应媒体类型的新增观测在迁移前代码上也通过。

**Mapper XML 对账**（计入 SQL 片段、CTE 与集合分支）

| 查询 | 实际业务表 | 保留原因 |
|---|---|---|
| AuditMapper.source | field_revision、operation_record | 按字段和基线版本选取最后一次变更及其来源。 |
| DayPlanMapper.revisions | draft_revision、operation_record | 批量读取草稿修订及操作来源，并保留修订顺序。 |
| DayPlanMapper.recentRevisions | draft_revision、operation_record | 当前与最后一次 AI 修订的并集去重，并投影来源。 |
| DayPlanMapper.draftOrigin | draft_revision、operation_record | 以已发布修订为上界，聚合历史 WEB/MCP 来源。 |
| DayPlanMapper.snapshots | draft_revision、draft_revision_item | 由草稿和最低修订号筛选，以修订、时间和条目标识排序。 |
| DayPlanMapper.draftItemIdentities | draft_revision_item、draft_revision | 在指定草稿跨修订去重收集条目标识。 |
| DayPlanMapper.historicalTitles | plan_version_item、plan_version | 按条目分组取最新有效版本中的标题，保持单项读取的回退语义。 |
| DayPlanMapper.rejectionOperation | idempotency_record、operation_record | 由草稿身份、渠道和拒绝操作类型共同确定最近操作。 |
| ScheduleExceptionMapper.referencedDates | schedule_exception、schedule_exception_slot | 按标签筛选，投影不重复的引用日期并排序。 |

原 planItems、currentItem 及五表日期引用查询均已在 ServiceImpl 事务中拆分。原草稿投影、快照插入和模板存在性查询改用 BaseMapper。已扫描手写生产与测试 Java，未发现局部 var、lambdaQuery 或业务 Controller 对生成接口的依赖。
