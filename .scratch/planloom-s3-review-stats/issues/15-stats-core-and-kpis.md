# 15: 统计核心口径与 KPI、主图

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

用户打开统计页，可以按日、周、月以及目标或活动类别筛选，比较四种口径：计划预计时长、计划内实际投入、计划外实际投入和总实际投入。计划预计时长取每个日期当前或最后冻结的正式版本，并按计划项开始时刻对应的历史归属计算。实际投入只计算有效且已结束的时段，总量按时段身份去重，所以一条时段归属三个目标时，全局总量只计一次。KPI 和主图要区分三种情况：没有正式计划（预计值和差值为空）、已有计划但筛选结果为零（预计量为零）、没有执行记录（借助 `recordedSegmentCount` 与零值区分）。运行中的计时只给提示，不计入。规划客户端经 MCP 读到相同口径。这一票新增 `stats` 路由，并在顶部导航加入画板中的「统计」入口（当前导航缺少这一项）。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：在真实 SQLite 中覆盖同耗时的不同时段（都计入）、一条时段归属三个目标（全局只计一次）、同一日期的多个计划版本、修正和作废后重算、筛选为空、没有正式计划、未结束的计时，比较统一的可读结果。省略参数时按当前业务日期、本月、目标维度和全量查询。非法参数和未来日期返回 400，未知或类型不符的对象 ID 返回 422 `REFERENCE_INVALID`。
- [ ] 真实 HTTP 渠道矩阵：`getStats` 和 `get_stats` 返回相同的业务事实。
- [ ] MockMvc + 真实 SQLite（G4、J11）：在真实数据量下读取在同一个只读事务和业务时刻内完成，记录统计查询的耗时、查询计划和查询数量。
- [ ] Playwright + 打包 JAR：统计页的筛选会改变 KPI 和主图。分别显示没有正式计划时的预计值「—」和已有计划但没有执行时的实际值「0」。按 OpenPencil 画板比对，两个视口各保存横向溢出为 `0` 的快照。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-15-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 17、18（去重部分）、21、25（统计部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) G2（同耗时不同时段、三目标只计一次、筛选为空与无正式计划）、G4（统计部分）、J3（统计）、J11（统计）。
- [S3 spec](../spec.md) 实现决策「统计聚合」「统计展示」 · [统计与变更历史](../../planloom-clarify/issues/51-contract-stats-audit.md) · [契约覆盖与验收用例](../../planloom-clarify/assets/api-coverage/stats-audit.md) · [统计设计](../../planloom-clarify/issues/38-stats-design.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `getStats`。
