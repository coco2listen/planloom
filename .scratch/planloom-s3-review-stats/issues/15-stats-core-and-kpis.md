# 15: 统计核心口径与 KPI、主图

Status: resolved
Blocked by: None (can start immediately)

## What to build

用户打开统计页，可以按日、周、月以及目标或活动类别筛选，比较四种口径：计划预计时长、计划内实际投入、计划外实际投入和总实际投入。计划预计时长取每个日期当前或最后冻结的正式版本，并按计划项开始时刻对应的历史归属计算。实际投入只计算有效且已结束的时段，总量按时段身份去重，所以一条时段归属三个目标时，全局总量只计一次。KPI 和主图要区分三种情况：没有正式计划（预计值和差值为空）、已有计划但筛选结果为零（预计量为零）、没有执行记录（借助 `recordedSegmentCount` 与零值区分）。运行中的计时只给提示，不计入。规划客户端经 MCP 读到相同口径。这一票新增 `stats` 路由，并在顶部导航加入画板中的「统计」入口（当前导航缺少这一项）。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：在真实 SQLite 中覆盖同耗时的不同时段（都计入）、一条时段归属三个目标（全局只计一次）、同一日期的多个计划版本、修正和作废后重算、筛选为空、没有正式计划、未结束的计时，比较统一的可读结果。省略参数时按当前业务日期、本月、目标维度和全量查询。非法参数和未来日期返回 400，未知或类型不符的对象 ID 返回 422 `REFERENCE_INVALID`。
- [x] 真实 HTTP 渠道矩阵：`getStats` 和 `get_stats` 返回相同的业务事实。
- [x] MockMvc + 真实 SQLite（G4、J11）：在真实数据量下读取在同一个只读事务和业务时刻内完成，记录统计查询的耗时、查询计划和查询数量。
- [x] Playwright + 打包 JAR：统计页的筛选会改变 KPI 和主图。分别显示没有正式计划时的预计值「—」和已有计划但没有执行时的实际值「0」。按 OpenPencil 画板比对，两个视口各保存横向溢出为 `0` 的快照。
- [x] 设计与 API 对账记录在 `api-coverage/s3-15-*.md`。
- [x] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 17、18（去重部分）、21、25（统计部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) G2（同耗时不同时段、三目标只计一次、筛选为空与无正式计划）、G4（统计部分）、J3（统计）、J11（统计）。
- [S3 spec](../spec.md) 实现决策「统计聚合」「统计展示」 · [统计与变更历史](../../planloom-clarify/issues/51-contract-stats-audit.md) · [契约覆盖与验收用例](../../planloom-clarify/assets/api-coverage/stats-audit.md) · [统计设计](../../planloom-clarify/issues/38-stats-design.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `getStats`。

## Comments

- **Verified** · 打包 JAR 的 `stats-core-parameters.json` 与 `stats-core-facts.json` 取证。省略参数得到当前业务日、本月、目标维度及全量。非法枚举、日期、未来锚点、非法过滤返回 400。合法但未知或类型不符的 ID 返回 422 `REFERENCE_INVALID`。两个同耗时的计划内时段各计一次，其中一个同时归属三个目标。全量实际为 4,800 秒，归属过滤返回对应的 1,800 秒。计划只取所选日期最后正式版本的 60 分钟，并排除下一业务日的正式版本。更正后总实际为 5,700 秒，作废后为 3,900 秒。筛选无事实的已有计划预计为 0，未发布正式计划时预计和差值为 null。未结束计时可读且不计入归属时长。
- **Verified** · `getStats` 与 `get_stats` 在相同 JAR、真实 SQLite 和有执行事实的样本上对比完整 JSON，输出相同业务事实，见 `stats-core-facts.json`。
- **Verified** · MockMvc 读出真实 SQLite 中 4,800 条已结束时段（144,000 秒）与 60 分钟正式计划。一次测量为 28 ms、9 条 SQL、0 条写入、1 个 JDBC 连接（`DEFERRED/false/true`）。在第一条计划业务查询中推进时钟，同一请求仍读回 11 月 20 日，下一请求为 11 月 21 日。对实际 SQL 执行 `EXPLAIN QUERY PLAN`，观察到 `sqlite_autoindex_day_plan_1`、`sqlite_autoindex_execution_segment_goal_1`、`sqlite_autoindex_plan_version_1`。样本为覆盖大部分事实的月视图和趋势窗口，采用 SQLite 实际查询规划。
- **Verified** · `stats-core-browser.json` 对比未筛选、筛选 Java 后端、筛选空目标，以及直接进入无正式计划月份的 KPI 和主图。筛选改变实际投入及主图实际柱，区分「—」和「0」。1440 × 900 和 1366 × 768 的横向溢出均为 0。
- **Verified** · [画板、规则、数据库和 API 对账](../../planloom-clarify/assets/api-coverage/s3-15-stats-core.md)。
- **Verified** · `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 比对范围为标题、筛选栏、KPI、计时提示和主图（截图 y=56–699）。1440 × 900 差异 6,718 px，1366 × 768 差异 6,728 px。门槛每张 7,000 px，两个视口均通过。分类投入与趋势画板由 16 号覆盖。
- 自主决定。沿用正式画板的组合图，并将统计结果交由 React 版本兼容的 Recharts 绘制。契约要求一个聚合响应，因此服务层同时提供分类投入及趋势字段，16 号接入对应 UI 并验跨桶、时区及趋势完整性。没有正式计划时保留缺失，筛选结果为零时保留 0。记录日均作为业务日期维度指标在周和月主图显示。统计 SQL 批量读取、按身份区分时段、按原始时长汇总，观测样本下沿用现有 SQLite 索引。设计、契约和既定规则均沿用。
- JDK 25。先执行 Web `npm run build`，随后 `./mvnw package`，合入 18 号的集成提交后 35 项后端测试通过。Spotless 与 p3c 通过。以 `PLANLOOM_TEST_JAR` 指向打包产物执行普通和严格视觉模式的 `stats-core.spec.ts`，各 3/3 通过。
- **Verified（评审复核）** · 浏览器筛选可选已归档的 DevOps 并读出原有实际投入。筛选范围内计划预计为 0 时保留主图零点，所选月份无正式计划时无预计点。正式画板主图区 1440 × 900、1366 × 768 分别为 6,718 / 6,728 px，门槛 7,000 px。见 `stats-core-browser.json`。
