# 51: 契约草案：stats 与 audit

Type: grilling
Status: resolved
Blocked by: 50

## Question

按 [API 草案与 MCP 工具映射](15-api-draft.md) 的全局约定、MCP 工具清单与读取模型，以及 [契约生成探针](47-contract-codegen-probe.md) 的结论，在 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 中写出 `stats`、`audit` 模块的全部 operation、请求与响应 schema、错误码与 `x-mcp-tool` 映射。写入接口与错误码依据 [数据库设计](14-database-design.md) 与业务规则 ticket；读取接口按已定稿页面设计的数据需求设计（页面 ticket 的 Answer 中「本页的数据需求」）。涉及页面：`stats`，以及各页的变更历史区块与浮层（第一轮 Q9：原文「修订历史」只指草稿，此处统一为变更历史）。各模块 ticket 串行修改同一契约文件，公共 schema 的改动在 ticket 中记录。

## Comments

- 继承要求：[API 草案与 MCP 工具映射](15-api-draft.md) 的 Comments 中与本 ticket 模块相关的条目（错误码、细节结构、渠道权限与幂等要求）须逐条落实或在本 ticket 中说明去向。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第二轮：`HistoryEntryVO` 与游标分页的完整历史读取，工具 `get_stats`、`list_entity_history`。
- **强制执行规则（[API 草案与 MCP 工具映射](15-api-draft.md) 第三轮）**：本 ticket 以 [初步覆盖对照](../assets/api-coverage/initial-coverage.md) 中所属模块的行为起点，用 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig` 中相关页面的全部画板（含状态变体与局部状态板），逐页做字段级与交互级对账：页面展示的字段、列表、详情与统计指标；按钮、菜单、表单、筛选、排序与搜索；弹窗、抽屉、确认预览与历史；加载、空白、错误、只读、冻结与冲突状态；数据刷新、版本冲突与操作权限。产出本模块的覆盖对照表（页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态），写入 `assets/api-coverage/<模块>.md` 并从 Answer 链接。优先复用已有 operation 与页面聚合读取，不为每个 UI 元素单独建接口；初步对照中标为「待定」的接口形态须提交用户确认；设计文件与已定稿业务规则冲突时列出画板、组件与冲突内容交用户确认，不擅自修改业务规则或设计。所有 operation 遵守 `Result<T>` 与 DTO/VO 命名（ADR 0012）。
- **第四轮补充（[API 草案与 MCP 工具映射](15-api-draft.md) Q30 与验证边界）**：同一对象两个渠道可写字段不同时按渠道拆分 operation（不同 Method 或 Path、独立 DTO、`additionalProperties: false`、越权字段明确拒绝、共用 Service 与版本号）；渠道权限相同的 operation 继续共用。对账必须读取相关页面 ticket 的完整 Answer、实际画板、Components 与业务规则，不能只依据画板可见文字；初步对照中的「待定」项在本 ticket 逐项讨论。
- 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md)（2026-11-18 结案）：`HistoryEntryVO` 仍为空占位，须在本 ticket 补全。统计口径沿用复盘的四个口径（`DayReviewSummaryVO`），未结束时段不计入；遵守 ticket 48 的先例（401/403、`x-problem-codes`、`contract-checks.py`）。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第二轮（2026-11-18 用户决定）：`GoalDetailVO.recentHistory` 与 `TaskDetailVO.recentHistory`（各最多 2 条）引用 `HistoryEntryVO`，它仍是本 ticket 的占位。条目须能表达 goal-detail 与 task-detail 画板上的历史，例如「阶段切换：「基础」已完成……」「AI 提议，Web 确认」「预计耗时 5 小时 → 6 小时」，以及逻辑字段 `route`、`attributions`、`dependencies`、`parent`、`evidence` 的修订。
- 来自 [契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md) 第二轮（2026-11-18 用户决定）：rules 页变更历史浮层（创建、修改正文、调整适用范围，「AI 提议，Web 确认」）与 schedule 的作息设置修订需要 `listEntityHistory` 覆盖实体类型 RULE、ACTIVITY_TAG、SCHEDULE_SETTING、REPETITION_SETTING、SCHEDULE_EXCEPTION 与 REVIEW_SEQUENCE；规则逻辑字段为 `body`、`scope`、`status`。

## Answer

### 第一轮（Q1–Q14，2026-11-18 用户确认）

Q1–Q14 全部采用推荐方案，并附补充约束；以用户文本为准。依据：stats 12 张画板与 goal-detail、task-detail、rules 的变更历史画板（OpenPencil CLI 读取），ticket 38 Answer，`schema.md` §4.3、§4.6、§4.8、§4.11 与 audit 表，F79、F81、F86 原文，`DayReviewSummaryVO` 先例。

**Q1 `getStats` 为统计页面聚合读取，Web 与 MCP `get_stats` 共用。** `GET /api/stats?period=&anchor=&dimension=&filter=`；`filter` 取 `ALL`、`UNASSIGNED`（目标维度的「未归属」）或对象 ID；`anchor` 晚于当前业务日期返回 400 `VALIDATION_FAILED`。

1. 后端统一计算统计周期、四项口径、分类投入、主图、趋势及完整性。
2. 所有查询在同一个读事务内完成，使用统一的当前时刻。
3. `anchor` 只定位统计周期，不额外截断历史完整周期。
4. 当前未结束周期只统计截至当前业务日期的有效数据。
5. 读取没有写入副作用。
6. 校验 `period`、`dimension`、`filter`、`anchor` 的合法组合。
7. 不新增独立趋势接口、统计持久化表、缓存或统计框架。

**Q2 `filter` 作用于四项口径、主图与趋势；分类投入始终展示整个维度。**

- 实际投入：全局按有效且已结束的执行时段去重；目标投入读 `execution_segment_goal`（含已生效的历史归属更正）；共享任务的时段分别计入各目标；没有目标归属的时段计入未归属。
- 计划预计时长：取各业务日的当前正式计划版本（冻结后即最终版本）；按计划项开始时刻所在的 `task_goal_period` 归属，不应用历史归属更正；LIFE 计划项计入未归属。
- 活动类别：计划内实际投入与计划预计时长取正式计划版本中的活动标签，当前版本没有该计划项时取包含它的最近版本；计划外活动取自身标签。
- 补充：不用任务当前归属覆盖历史投入；不因目标、任务归档或标签停用遗漏仍有效的历史事实；不重复统计同一业务日的多个计划版本；分类投入与筛选后统计使用明确区分的数据范围；历史归属更正与永久删除遵守既定规则。

**Q3 分类占比区分真实投入占比与图表构成比例。**

- `shareBasisPoints` = 分类实际投入 ÷ 去重后的总实际投入；目标维度合计可超过 100%。
- `distributionBasisPoints` = 分类实际投入 ÷ 各分类实际投入之和，用于环形图。
- `overlapSeconds` = 各分类实际投入之和 − 去重后的总实际投入，表示重复计入的额外时长，不解释为共享任务的去重时长。
- 分母为整个维度的总实际投入，不随筛选项变化；分母为 0 时占比为 null；用原始秒数计算，只在展示时取整；不为凑 100% 改变业务含义。
- 活动类别维度每条时段只属于一个类别，两种比例一致。
- 共享投入说明与环形图口径说明记为设计缺口，交 ticket 20。

**Q4 不返回「未归类」活动类别。** schema 不变；「未归类」与目标维度的「未归属」是不同概念、不混用；画板错误示例记为设计缺口，交 ticket 20。

**Q5 日视图四小时分桶。** 从业务日边界起按本地钟面划分四小时区间，计划项与执行时段整条计入开始时刻所属分桶，不拆分实际时长。

1. 分桶边界由后端按业务时区与 ADR 0001 解析，每个分桶返回实际 `startAt`、`endAt`。
2. DST、时区变化与日界调整等特殊业务日，分桶完整覆盖实际业务日，无重叠、缺口或非法区间；不强制六个等长区间。
3. 同一执行时段只归入一个分桶；分桶实际投入可超过四小时，纵轴不以四小时为上限；该结果不是区间时间利用率。
4. 跨分桶、跨午夜与 DST 场景纳入验收。

**Q6 单位与空值。** 实际投入用整数秒，计划预计时长用整数分钟，`recordedSegmentCount` 为有效且已结束的时段数。

1. KPI 无执行记录时显示 0，以 `recordedSegmentCount` 区分无记录。
2. 主图与趋势：没有符合条件的有效时段时 `actualSeconds` 为 null；对应范围没有正式计划时 `plannedMinutes` 为 null；有正式计划但筛选范围内没有计划投入时 `plannedMinutes` 为 0。
3. 不把 null 静默转为 0；累计、差值与比例基于原始数据，不提前做展示级取整。

**Q7 派生指标由后端计算；趋势窗口固定为月 6 个、周 8 个、日 14 个业务日。**

1. 记录日均 = 总实际投入 ÷ 存在有效执行记录的业务日期数；不用四小时分桶数计算；分桶均值如需要另立指标，不与记录日均混用。
2. 计划内占比 = 计划内实际投入 ÷ 总实际投入。
3. 完整周期均值只计完整且有有效执行记录的周期；周期是否完整与是否有记录分别表达；不因缺少正式计划或执行记录误判周期未结束。
4. 最高分桶与最高周期不把缺失视为 0；无有效分母或无可统计对象时返回 null；并列时有稳定的处理规则（第二轮给出）。
5. 日视图「有记录 3 天」的文案错误交 ticket 20。

**Q8 未结束计时提示。** 计时有效、未结束且所属业务日期落在当前统计周期内时返回 `runningSegment`。它不计入实际投入、记录时段数与派生统计；表示当前周期存在尚未计入的全局计时事实，不因目标或活动类别筛选而隐藏；后端不生成实时累计耗时。

**Q9 术语。** 新增「变更历史」，并统一：变更历史（业务对象的变化记录）、修订历史（草稿修订记录）、版本历史（正式计划版本记录）、执行历史（执行事实记录）、配置历史（周模板版本记录）。界面用「变更历史」，不用「审计日志」；`audit` 模块与底层审计技术名称不变。已同步 `GLOSSARY.md`（新增「历史」分组与「未归属」）。

**Q10 `GET /api/history/{entityType}/{entityId}`，对应 MCP 工具 `list_entity_history`。** `entityType` 为枚举白名单：`GOAL`、`TASK`、`RULE`、`ACTIVITY_TAG`、`SCHEDULE_EXCEPTION`、`REVIEW_SEQUENCE`、`DECISION`、`SCHEDULE_SETTING`、`REPETITION_SETTING`；单例的 `entityId` 固定为 `current`。对象不存在返回 404；有整行永久删除记录返回 410 `RESOURCE_DELETED`；不能借此恢复已永久删除的内容；不重复草稿、计划版本与执行历史已有的查询能力。

**Q11 以 `operation_record` 为条目粒度。** 同一次业务操作的多个字段变化合并为一条 `HistoryEntryVO`。

1. 返回稳定的 `operationId`，用于定位、渲染与分页。
2. `changes` 用类型化 `FieldValue`，不用 Object、Map 或 any；顺序稳定。
3. `operationType` 与变化字段有明确业务语义；一个 operation 涉及多个关联对象时不重复生成条目。
4. 保留真实渠道、MCP 客户端标识与操作时间；`viaPendingChange` 关联原始提议与实际执行。
5. 不为展示文案另存一套历史；前端依据结构化字段生成文案。

**Q12 变更历史范围**（目标：自身、阶段、里程碑、成果条件与成果证明、以目标或其里程碑为主目标对象的提议；任务：自身与子任务的新增、移入、移出；规则：自身与其提议，含 `RULE_CREATE`；其他类型只含自身）。

1. 关联历史按操作发生时的实际关系确定，不只按当前关联查询；子任务移出时原父任务仍显示这次移出，移入时新父任务显示移入；不把历史事件错误归属给新的父对象。
2. 目标下级对象被永久删除后，目标历史依据合法保留的删除元数据显示删除事实。
3. `RULE_CREATE` 确认后，该规则的变更历史关联原始创建提议；尚未创建规则的提议只在 rules 页的提议读取中展示，不虚构规则 ID。
4. 提议条目显示当前状态、保留原始提议时间；确认后另有执行条目；拒绝等终态操作即使没有独立的可见条目，也保留真实操作记录。
5. 须核实 `operation_record`、`field_revision`、`pending_change`、`deletion_record` 能否支持这些查询；有真实 schema 缺口时列出交用户确认，不擅自新增冗余审计表（第二轮）。

**Q13 已删除内容。** 已删除对象的引用用 `PreviewRefVO`（`name: null`、`deleted: true`）；删除条目只展示允许保留的删除元数据；字段永久删除后前后值不返回原始内容，`contentDeleted` 区分永久清除与普通清空；不经历史快照、`FieldValue`、提议预览或其他间接字段泄露已永久删除的结构化内容；自由文本残留沿用既定例外；不因展示变更历史扩大永久删除的阻断范围。

**Q14 排序与分页。** 按 `occurredAt` 降序、`operation_record.id` 降序；默认 50 条、最多 200 条；`total` 为当前查询范围的匹配条目数；`recentHistory` 复用同一查询逻辑。**不同意**由前端把第一页第一条标为「当前」：最新条目可能是未执行或已拒绝的提议等，不代表当前有效内容；须核对 rules 页「当前」的实际含义，由后端提供类型化的状态或有效记录标识（第二轮）。

**后续约束（用户指定）。** 统计查询优先用 MyBatis Mapper XML 与 SQLite 原生 SQL，必要时用 CTE，不引入 OLAP、CQRS 或额外统计框架；继续强制 `Result<T>`、DTO/VO 命名与既定分包；Skill 与 MCP 的评估与验收只用 Codex；未实际执行的 SQL、Mapper、事务与生成器行为标为 Unverified；暂不 commit。

### 第二轮（Q15–Q23，2026-11-19 用户确认）

Q17 选方案 2，Q18、Q19 附补充约束，其余采用推荐方案；另有四项补充（统计模型、统计 SQL、变更历史查询、必测场景）。以用户文本为准。

**核实结论（提问前）。** 目标下级对象、任务状态与逻辑字段、规则、决策、设置类对象可由 `field_revision` ∪ `pending_change` ∪ `deletion_record` 覆盖；缺口为删除记录缺所属对象（G1）、父任务按值查找缺索引（G2）、作息例外删除规则未定（G3），以及历史归属更正与复习达标撤销不写修订。rules「当前」按 ticket 37 Answer 第 8 条指「当前版本」，不是第一条。

**Q15 `deletion_record` 增加 `owner_entity_type`、`owner_entity_id` 与 `ix_deletion_record_owner`。** 两列同时为空或同时非空；记录删除时的所属对象（里程碑、阶段 → 目标；子任务 → 当时的父任务）；只保存允许持久化的删除元数据，不存名称、说明或原始内容；不加外键，不阻碍所属对象之后的永久删除；阶段删除同时有 `route` 修订与删除记录时按 `operationId` 合并为一条；所属对象之后被永久删除时按既有规则处理这些元数据。

**Q16 接受子任务永久删除的效果。** 新增、移入、移出等关系条目随该任务的字段修订一起删除；最后一个父任务保留删除条目；不另存已删任务的历史父子关系，不新增审计关联表；写入 `schema.md` §4.8。

**Q17（方案 2）优先以原始业务事实为变更历史数据源。**

- 历史归属更正：直接用 `attribution_correction` 及其 `operation_record`，计入该任务、原归属目标与新归属目标（如有）的历史；同一次更正在同一对象的历史中只出现一次。
- 复习达标：`review_pass` 增加 `revoked_operation_id`（关联撤销操作）；`operation_id` 记确认，`revoked_operation_id` 记撤销，`revoked_at` 与 `revoked_operation_id` 同时为空或同时非空；确认、撤销与序列状态、版本、到期日调整保持事务一致；读取时由 `review_pass` 与 `operation_record` 组装确认与撤销条目；保留序列版本控制与必要的状态字段修订；不在 `field_revision` 中重复保存达标事实；永久删除遵守既定内容清除规则。
- 操作集合 CTE 加入 `review_pass` 的确认与撤销操作；同步 `schema.md`、DDL、`constraints.sh` 与 ticket 14 补记。

**Q18 `contentVersion: CURRENT | SUPERSEDED | null`，按实际业务字段变化判定，不只看 `operationType`。** 参与计算：规则创建、正文修改、适用范围修改、系统导致的范围变化、恢复时同时重新指定范围。不参与：未执行的提议，拒绝、失效与被取代的提议，单纯停用，不改范围的恢复。最新有效内容版本为 `CURRENT`，之前的为 `SUPERSEDED`；`CURRENT` 按完整历史流计算，不受分页影响。

**Q19（方案 1）统一用 `PreviewRefVO` 与 `FieldValue`，不新增 `HistoryValue`。** `RefTargetType` 在推荐清单外至少补充 `OUTCOME_EVIDENCE`、`SCHEDULE_SETTING`、`REPETITION_SETTING`，并逐项核对 `HistoryEntryVO.subject`、`HistoryChangeVO.subject` 与 `FieldValue.reference` 的实际引用类型。

1. 单例的查询参数 `current` 与数据库实际 ID 明确区分。
2. `LinkTargetType` 继续只用于决策关联，不扩大可关联对象。
3. `FieldValue` 的枚举与类型化字段块严格一致。
4. 区分普通空值、字段永久清除与引用对象永久删除；不经历史值泄露已永久删除的结构化内容。
5. `RESOURCE_DELETED` 继续用于幂等重放，并扩展到已整行永久删除对象的历史查询。
6. 删除 `EntityRef` 前确认没有其他引用；重新验证所有受影响模块的生成模型与客户端类型。

**Q20 `operation_type` 为封闭的 Java 枚举。** `HistoryOperationType` 只含允许出现在变更历史中的操作类型；确认待确认变更时记录实际执行的业务类型，经 `viaPendingChange` 表达关联；拒绝、失效保留底层审计记录、不生成独立可见条目；普通作息例外删除与永久删除明确区分，不用 `PERMANENT_DELETE` 表达普通配置删除。

**Q21 作息例外删除属于普通配置删除。** 同一事务内写入 `slots` 的删除修订、删除例外及其时段、保留历史修订与操作记录；删除后仍可按原 ID 查变更历史；对象与合法历史都不存在时返回 404；同一日期重新创建使用新 ID，不混合历史；展示区分普通删除与永久删除。

**Q22 增加父任务历史查询的两个部分索引**，条件为 `entity_type = 'TASK' AND field_name = 'parent'`，查询条件与之一致；统一 `parent` 修订值的 JSON 序列化格式以便等值比较。验证：真实 DDL 上 `EXPLAIN QUERY PLAN`；前值与后值查询都返回相关操作；子任务从 A 移到 B 时两侧各显示一次；子任务永久删除后按 Q16 清除；不重复创建等价索引。

**Q23** 无效、类型不符或已永久删除的筛选对象返回 422 `REFERENCE_INVALID`；活动类别维度不支持 `UNASSIGNED`（400）；已归档目标与已停用标签仍可查询历史投入，不因当前状态排除有效历史事实。

**补充一：统计模型与公式。** 主图增加 `recordedBucketCount`（有有效记录的分桶数，与 `recordedDateCount` 区分）；`recordedDailyAverageSeconds` 始终按有记录的业务日期计算；不能整除的整数秒均值统一取整规则；`plannedDeltaSeconds = plannedActualSeconds − plannedMinutes × 60`，没有正式计划时它与 `plannedMinutes` 为 null，有正式计划但筛选范围内无计划投入时 `plannedMinutes` 为 0；分母为 0 时比例与均值为 null；先用原始精度计算再做展示取整；环形图优先用原始 `actualSeconds` 计算扇区，不依赖已取整的基点；不强制真实投入占比合计为 100%。

**补充二：统计 SQL 与事务一致性。** Mapper XML + SQLite 原生 SQL + 必要的 CTE。每条有效时段在全局统计中只计一次，目标维度允许分别计入；不用 `SUM(DISTINCT duration)` 去重；各项按正确粒度聚合；每个业务日期只读一个有效正式计划版本；目标计划预计时长用已确认的历史归属口径；日视图分桶完整覆盖实际业务日；同一读事务、数据库快照与服务端当前时刻；不引入缓存、物化统计表、OLAP 或框架；索引使用以 `EXPLAIN QUERY PLAN` 实测为准。

**补充三：变更历史查询。** 操作集合补全成果证明、复习达标确认与撤销、历史归属更正、下级对象删除记录、子任务移入移出、提议与实际执行；按数据源组装完整的类型化条目，没有 `field_revision` 的操作直接用业务事实生成细节、不伪造前后值；按操作发生时的关系归属；多数据源按 `operationId` 去重；字段永久删除后只展示可合法保留的元数据；提议状态、`CURRENT` 与 `viaPendingChange` 准确；`total`、分页与 `recentHistory` 范围一致；引用名称批量解析，避免 N+1；不新增冗余历史表。

**补充四：必测场景**（在第二轮清单 I 之外）：两个耗时相同的不同时段都计入总量；一个时段归属三个目标、全局只计一次；有正式计划但筛选结果为空与完全没有正式计划的区别；复习达标确认、撤销及其历史来源；恢复规则并重新指定范围后 `CURRENT` 变化；最新条目是待确认提议时 `CURRENT` 仍指向实际生效的版本；作息例外删除后重建，两份历史不混淆；永久删除后历史接口不泄露已删内容；同一 operation 来自多个数据源时不重复显示。

**写入时相对第二轮清单的细化（依据已确认原则，交用户复核；1、2、4 改变了第二轮已确认的条目，用户否决时重新打开本 ticket 并修改契约）。**

1. `HistoryOperationType` 严格按业务写入 operation 一一对应（64 个），不设通用的 `PERMANENT_DELETE`、`SYSTEM_RULE_SCOPE_EMPTIED`：永久删除用各自类型（`DELETE_GOAL`、`DELETE_MILESTONE` 等）；目标永久删除导致规则范围清空并停用，作为 `DELETE_GOAL` 条目出现在规则历史中（带 `SCOPE`、`STATUS` 变化，成为 `CURRENT`）；提议条目沿用发起提议的 MCP 写入类型，并带 `proposal` 块。
2. `HistoryEntryVO` 增加 `deletion: PERMANENT | null`，区分永久删除与作息例外的普通删除（Q20、Q21）。
3. `FieldValueType` 新增 `REFERENCE_LIST`、`DEPENDENCY_LIST`（任务依赖带未满足原因，ticket 49 Q10）、`ROUTE`、`RULE_SCOPE`、`EVIDENCE`、`SCHEDULE_SLOTS`、`ATTRIBUTION_CORRECTION`、`REVIEW_PASS`；未加 `DATE_RANGE`（规则日期在 `RULE_SCOPE` 内）。字段块的值对象按值对象规则命名为 `*Value`（同 `TimeRange`）。
4. `getStats` 参数都可省略：`period` 默认 `MONTH`、`anchor` 默认当前业务日期、`dimension` 默认 `GOAL`、`filter` 默认 `ALL`；默认值只写在参数上，不进入响应模型。
5. 最高值用 `StatsPeakVO`，并列取时间最早的一项；分类排序为实际投入降序、目标或标签先于未归属、ID 升序；均值与基点按原始秒数计算后四舍五入（half up）。

**同步。**

1. 契约：`getStats`、`listEntityHistory` 两个 operation 与 `Stats*`、`History*`、`*Value` 等 schema 已写入 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml)，`HistoryEntryVO` 占位已补全。公共 schema 改动：`PreviewRefVO.type` 改用新枚举 `RefTargetType`（`LinkTargetType` 仍只用于决策关联）；`FieldValue.reference` 改为 `PreviewRefVO` 并新增 8 种字段块；删除 `EntityRef`（核实只有这一处引用）；`Gone` 响应说明扩展到历史查询；`audit` tag 说明改为「变更历史」。
2. 数据库：[schema.md](../../../docs/design/database/schema.md) 第 4.6、4.8、6、8 节（§4.8 补写：永久删除连带改变仍存在对象时，为规则写 `scope`/`status`、为任务写 `attributions`、为决策写 `links` 修订，Q18 的系统范围变化依赖它；`operation_type` 示例改为 operationId 的 UPPER_SNAKE），`schema-draft.sql`，`schema-checks/constraints.sh`（新增 11 个场景），新增 `schema-checks/query-plans.sh`；[数据库设计](14-database-design.md) 补记。
3. 术语：`GLOSSARY.md` 新增「历史」分组与「未归属」（第一轮）。
4. 覆盖对照：[stats-audit.md](../assets/api-coverage/stats-audit.md)（含 Q19 引用类型核对表）。
5. 下游 Comment：[契约对账与冻结](20-contract-freeze.md)（5 项设计缺口与冻结时核对项）、[Skill 草稿与评估用例](21-skill-drafts.md)（两个新工具的使用口径）、[契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md)（追加操作类型与公共 schema 变化）。

**第二轮验证。**

- **Verified**：`sqlite3` CLI 运行 `constraints.sh` 共 112 个场景：原 101 个场景的输出与改动前逐字一致（只有索引数 74→77）；新增 11 个场景覆盖撤销达标必须带操作、删除记录所属对象成对与类型限制、所属对象无外键、子任务从 A 移到 B 后 A 显示两次操作而 B 显示一次、子任务永久删除后 A 为 0 条且 B 保留删除记录。
- **Verified**：`query-plans.sh` 在真实 DDL 上 `EXPLAIN QUERY PLAN`：两个 `parent` 部分索引、`ix_deletion_record_owner`、统计主查询（`ix_execution_segment_date`、`execution_segment_goal` 主键、`day_plan` 业务日期唯一索引 → `plan_version` 唯一索引 → `plan_version_item` 主键、`ix_task_goal_period_lookup`、`uq_execution_segment_running`）与目标复合流各数据源均走索引；`review_pass` 按序列、`pending_change` 按 `resolved_operation_id` 为全表扫描。空库计划，不代表数据量下的性能。
- **Verified**：Flyway 12.4.0 + sqlite-jdbc 3.53.4.0（mp-probe 副本，Java 25，离线）加载最终 DDL：49 张表、77 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空，`PRAGMA foreign_keys` 为 1，所属对象半空被 CHECK 拒绝。
- **Verified**：Redocly 2.78.0 lint 0 个 error，1 个原有的 `info-license` 警告；反向夹具输出与 `redocly-bad-fixture.log` 逐字一致。
- **Verified**：`contract-checks.py` 通过：150 个 operation、459 个 schema、50 个 MCP 工具，PENDING 为 0；向契约副本注入 3 处错误（缺 422 错误码声明、错误码状态不一致、空对象），全部检出。
- **Verified**：openapi-generator 7.27.0（探针配置副本，Java 25，离线）生成并编译通过；`schemaMappings` 由 `result-mappings.py` 推导共 68 条，`--check` 一致；150 个 endpoint 全部返回 `com.planloom.common.result.Result<…>`，其中 10 个为 `Result<java.lang.Void>`；模型中没有 `Object` 字段或 `Map`，`EntityRef` 不再生成。
- **Verified**：Orval 8.48.0 生成 Web、MCP fetch 与 zod，`tsc` 通过；zod 中没有 `z.any` 或 `z.unknown`，生成类型中 `unknown` 只出现在 Orval 自身的工具类型与描述文字中。
- **Unverified**：全部 Service、Mapper XML 与 Spring 事务行为（统计聚合与分桶、DST 与日界特殊日、目标复合流组装与去重、`contentVersion` 计算、删除记录所属对象写入、作息例外删除修订）；运行时序列化；数据量下的查询性能（变更历史分页在空库上沿 `ix_operation_record_occurred` 自游标向前扫描并逐行比对操作集合，对象所占操作比例低时可能扫描很长）；MCP 适配与 Codex 实际调用。

### 结案（2026-11-19）

本 ticket 产出 stats、audit 两个模块的全部 operation（`getStats`、`listEntityHistory`）、schema、错误码与 `x-mcp-tool` 映射，补全 `HistoryEntryVO`，并完成相关的数据库调整（删除记录所属对象、复习达标撤销操作、父任务历史索引）。设计缺口与冻结核对项交 [契约对账与冻结](20-contract-freeze.md)。


### 第三轮（结案后复核，2026-11-19 用户确认）

用户同意写入时的细化 1a、2a、3a、4a，并附约束；另修正「不完整周期」定义。以用户文本为准。

1. **操作类型**：保留与业务写入 operation 对应的类型。同一次操作的直接修改与连带修改共用一条 `operation_record`，保留真实发起渠道与客户端标识；用户删除目标导致规则范围清空时沿用 `DELETE_GOAL` 及其实际渠道；只有系统独立发起的操作才用 SYSTEM；不为连带修改虚构操作记录。规则 `CURRENT` 仍按实际正文与适用范围变化判定，不依赖 `operationType`。
2. **`deletion: PERMANENT | null`** 只表示本条目主体被永久删除，不表示操作涉及的关联对象；规则历史中因删除目标而清空范围的条目为 null。继续遵守永久删除的内容清除与隐私规则。
3. **`getStats` 参数均可省略**：`period` 默认 `MONTH`、`anchor` 默认当前业务日期、`dimension` 默认 `GOAL`、`filter` 默认 `ALL`；动态默认值由后端用本次聚合读取统一的服务端当前时刻计算；参数缺失才用默认值，非法参数不静默替换。同步 MCP 工具描述（契约 operation 描述）与 Skill 评估用例（记入 ticket 21）。
4. **增加 `ix_review_pass_sequence (review_sequence_id)`**；`pending_change.resolved_operation_id` 不提前加索引，按真实数据量与性能再定。
5. **不完整周期**：尚未结束的统计周期。允许展示截至当前业务日期的实际投入、预计投入、预计差值及其他周期内统计指标，但不参与完整周期之间的预计对比与完整周期均值计算。当前周期继续计算 `plannedDeltaSeconds`；实际投入与预计时长用相同的业务日期范围，当前业务日期之后的计划不计入；当前业务日期取该日完整的正式计划，差值不代表截至当前时刻的执行进度；不完整周期可出现在趋势中但须标记完整性，不参与完整周期均值；没有正式计划时预计时长与差值为 null；周期完整性与执行记录完整性相互独立。
6. 真实数据量下的统计查询、变更历史分页、索引使用与查询性能纳入实现阶段验收；未实际执行的 Service、Mapper、Spring 事务、运行时序列化与 Codex 调用继续为 Unverified。ticket 保持 resolved。

**第三轮同步。** `GLOSSARY.md`「不完整周期」；[schema.md](../../../docs/design/database/schema.md) §4.11 不完整周期规则、表结构与第 8 节；`schema-draft.sql`；契约中 `getStats`、`StatsMeasuresVO`、`plannedDeltaSeconds`、`StatsTrendVO`、`HistoryEntryVO.deletion`、`HistoryOperationType` 的说明；[stats-audit.md](../assets/api-coverage/stats-audit.md) 的不完整周期与验收用例；[数据库设计](14-database-design.md) 补记；ticket 20、21 的 Comment。另更正：第二轮新增的是 11 个数据库场景、共 112 个（此前误记为 10 个、111 个）。

**第三轮必测用例。**

1. 11 月 16 日查看本月：实际投入与预计时长都只取 11-01 至 11-16，11-17 已发布的正式计划不计入；11-16 计入整日计划。
2. 当前周期 `complete: false` 仍返回 `plannedDeltaSeconds`；趋势中该点 `complete: false`，不计入 `completeAverageSeconds`。
3. 过去的完整周期没有任何执行记录与正式计划：`complete: true`，`plannedMinutes`、`plannedDeltaSeconds` 为 null。
4. `anchor=2026-13-01`、`period=YEAR`、`filter=ABC` 返回 400，不回退默认值；不带参数时等价于本月、按目标、全部。
5. 删除目标导致规则范围清空：规则历史的 `DELETE_GOAL` 条目渠道为实际发起渠道、`deletion` 为 null、`contentVersion` 为 `CURRENT`；该操作只有一条 `operation_record`。

**第三轮验证。**

- **Verified**：`constraints.sh` 112 个场景，输出除索引数（77→78）外与第二轮一致；`query-plans.sh` 中复习序列流改为 `SEARCH review_pass USING INDEX ix_review_pass_sequence`，其余计划不变；Flyway 12.4.0 + sqlite-jdbc 3.53.4.0 重新加载为 49 张表、78 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空。
- **Verified**：Redocly 0 个 error（1 个原有警告）；`contract-checks.py` 通过（150 个 operation、459 个 schema、50 个 MCP 工具，PENDING 为 0）；openapi-generator 编译、Orval 生成与 `tsc` 通过，MCP 端点与 zod 描述已含新的参数默认值说明。
- **Unverified**：同第二轮；真实数据量下的性能交实现阶段验收。

### 引用更正（2026-11-19，[契约对账与冻结](20-contract-freeze.md) Q13 用户决定，ticket 保持 resolved）

补充四中的「第二轮清单 I」在本 ticket 及 git 历史中都没有原文，无法追溯，停止使用。本 ticket 的验收基线以可定位的第二轮 Q15–Q23、补充一至补充四与第三轮为准，不表示那份未知清单已被逐项核对覆盖。
