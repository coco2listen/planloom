# Planloom 数据库结构

本文是 Planloom 业务数据库（`<规划空间>/planloom.db`，SQLite）的正式结构说明，供 API 草案、后端实现切片与 Flyway 迁移使用。决策过程见 [数据库设计](../../../.scratch/planloom-clarify/issues/14-database-design.md) 第一至三轮；完整 DDL 草案见 [schema-draft.sql](../../../.scratch/planloom-clarify/assets/schema-draft.sql)，数据库级验证脚本见 [schema-checks](../../../.scratch/planloom-clarify/assets/schema-checks/constraints.sh)。本文是权威结构说明；第 6 节的字段、约束、索引与触发器由已验证的 DDL 草案生成，以后任何结构变更须同时修改本文与 DDL，保持一致。

规模：49 张表、78 个索引、33 个触发器、87 个外键约束。DDL 是评审草案，不是迁移文件；Flyway `V1` 由后端第一个切片按本文编写。

相关决策：[ADR 0001](../../adr/0001-business-day-boundary.md)（业务日期）、[ADR 0002](../../adr/0002-task-goal-attribution.md)（任务归属与历史投入）、[ADR 0005](../../adr/0005-backend-runtime-and-persistence.md)（运行时与持久化）、[ADR 0011](../../adr/0011-operation-record-and-field-revision.md)（修订历史）。本文只描述结构与正确性约束，不重复这些 ADR 的取舍理由。

## 1. 设计原则与统一约束

1. **主键**：需要代理主键的表用 SQLite `INTEGER PRIMARY KEY`（不加 `AUTOINCREMENT`），值为 MyBatis-Plus `IdType.ASSIGN_ID` 生成的雪花 ID，Java `Long`；显式注册内置 `DefaultIdentifierGenerator(1, 1)`。契约中一律为十进制 `string`。保留自然主键：`business_day.business_date`、`idempotency_record.idempotency_key`、`day_review_confirmation.business_date`；单行配置表用固定主键 `CHECK (id = 1)`。
2. **时间**：时刻为 `INTEGER` UTC 毫秒（`*_at`，Java `Instant`）；业务日期为 `TEXT` `YYYY-MM-DD`（Java `LocalDate`，`CHECK (date(col) IS col)` 只防格式错误，日历合法性由 Java 解析校验）；周模板本地时刻为 `TEXT` `HH:MM`（Java `LocalTime`）；作息例外本地日期时刻为 `TEXT` `YYYY-MM-DDTHH:MM`。均用 MyBatis 内置 TypeHandler。
3. **枚举与状态**：大写 `TEXT` + `CHECK` 约束合法取值；状态转换由 Service 显式方法校验，不引入状态机框架。布尔为 `INTEGER` 0/1。
4. **版本与审计列**：可变实体带 `version INTEGER NOT NULL DEFAULT 0`，配合 `@Version` 与 `OptimisticLockerInnerInterceptor`，实体字段初始化为 0；`created_at`、`updated_at` 由 `MetaObjectHandler` 填充。
5. **外键**：全部显式 `ON DELETE RESTRICT`，不使用 `CASCADE`；合法删除范围由 Service 在同一写事务中显式执行。跨表的业务日期、目标、阶段一致性用复合外键表达（父表声明 `UNIQUE (id, business_date)` 等）。
6. **不使用 `@TableLogic`**：作废是业务状态（`voided_at`），普通清除用 `cleared_at` 等标记，永久删除是物理删除并写 `deletion_record`。
7. **连接与事务**：每个连接启用 WAL、`foreign_keys`、`busy_timeout`（读池、写池与 Flyway 原始数据源都启用外键）；写事务由写池 `transactionMode=IMMEDIATE` 开启，只读事务路由到 `query_only` 读池（ADR 0005）。Service 与 Mapper 不得在已开启的事务内再执行 `BEGIN IMMEDIATE` 或其他手工事务语句。
8. **约束违例翻译**：经 Spring + MyBatis 后为 `UncategorizedSQLException`；业务错误翻译沿 cause 链找到 `SQLiteException`，按 `getResultCode()`（`SQLITE_CONSTRAINT_TRIGGER`/`UNIQUE`/`FOREIGNKEY`/`CHECK`）与消息标记（如 `SEGMENT_OVERLAP`）映射。数据库约束是兜底，正常路径由 Service 预检返回业务错误与冲突详情。
9. **命名与归属**：表名单数 snake_case，不加模块前缀；表归属的模块与 [代码结构与复用规范](../../engineering/code-structure.md) 第 2 节的模块清单（即 OpenAPI tag）一致。

## 2. 模块与表

| 模块 | 业务范围 | 表 |
|---|---|---|
| `audit` | 审计：操作记录、字段修订、删除记录、幂等记录 | `operation_record`、`field_revision`、`deletion_record`、`idempotency_record` |
| `setup` | 初始化与规划空间 | `planning_space` |
| `settings` | 日界、业务时区与业务日固化 | `day_boundary_setting`、`business_day` |
| `schedule` | 作息、周模板、作息例外、活动标签 | `activity_tag`、`schedule_setting`、`week_template_version`、`week_template_slot`、`schedule_exception`、`schedule_exception_slot` |
| `goal` | 目标、阶段、里程碑、成果条件与成果证明 | `goal`、`phase`、`phase_precedence`、`milestone`、`outcome_condition`、`outcome_evidence` |
| `task` | 任务、依赖、任务归属与历史归属 | `task`、`task_dependency`、`task_goal_link`、`task_goal_period`、`attribution_correction`、`execution_segment_goal` |
| `dayplan` | 计划项身份、草稿、草稿修订、正式计划与计划版本 | `plan_item`、`draft`、`draft_revision`、`draft_revision_item`、`draft_revision_unscheduled`、`day_plan`、`plan_version`、`plan_version_item` |
| `execution` | 计划项执行层、计划外活动、执行时段、快捷反馈、处置意愿 | `plan_item_execution`、`unplanned_activity`、`execution_segment`、`quick_feedback`、`disposition` |
| `repetition` | 复习默认间隔、复习序列与复习达标 | `repetition_setting`、`review_sequence`、`review_pass` |
| `dayreview` | 复盘确认 | `day_review_confirmation` |
| `rule` | 规则与适用范围 | `rule`、`rule_goal` |
| `decision` | 决策、关联与依赖 | `decision`、`decision_link`、`decision_dependency` |
| `pendingchange` | 待确认变更 | `pending_change` |
| `snapshot` | HTML 快照设置与最近结果 | `snapshot_state` |

`stats`、`integration` 两个模块没有自己的表：统计由 Mapper XML 实时聚合（第 4.11 节）；AI 集成的安装状态以客户端实际配置为准，不入库。启动方式同样不入库（以 macOS 实际配置为准）。

## 3. ER 图

每个模块一张图，只画主键与外键列；图中出现但不在本模块的表属于其他模块。

#### `audit`

```mermaid
erDiagram
    operation_record {
        INTEGER id PK
    }
    field_revision {
        INTEGER id PK
        INTEGER operation_id FK
    }
    deletion_record {
        INTEGER id PK
        INTEGER operation_id FK
    }
    idempotency_record {
        TEXT idempotency_key PK
        INTEGER operation_id FK
    }
    operation_record ||--o{ field_revision : "operation_id"
    operation_record ||--o{ deletion_record : "operation_id"
    operation_record ||--o{ idempotency_record : "operation_id"
```

#### `setup`

```mermaid
erDiagram
    planning_space {
        INTEGER id PK
    }
```

#### `settings`

```mermaid
erDiagram
    day_boundary_setting {
        INTEGER id PK
        INTEGER operation_id FK
    }
    business_day {
        TEXT business_date PK
        INTEGER day_boundary_setting_id FK
    }
    operation_record ||--o{ day_boundary_setting : "operation_id"
    day_boundary_setting ||--o{ business_day : "day_boundary_setting_id"
```

#### `schedule`

```mermaid
erDiagram
    activity_tag {
        INTEGER id PK
    }
    schedule_setting {
        INTEGER id PK
    }
    week_template_version {
        INTEGER id PK
        INTEGER operation_id FK
    }
    week_template_slot {
        INTEGER id PK
        INTEGER template_version_id FK
        INTEGER activity_tag_id FK
    }
    schedule_exception {
        INTEGER id PK
    }
    schedule_exception_slot {
        INTEGER id PK
        INTEGER schedule_exception_id FK
        INTEGER activity_tag_id FK
    }
    operation_record ||--o{ week_template_version : "operation_id"
    activity_tag ||--o{ week_template_slot : "activity_tag_id"
    week_template_version ||--o{ week_template_slot : "template_version_id"
    activity_tag ||--o{ schedule_exception_slot : "activity_tag_id"
    schedule_exception ||--o{ schedule_exception_slot : "schedule_exception_id"
```

#### `goal`

```mermaid
erDiagram
    goal {
        INTEGER id PK
    }
    phase {
        INTEGER id PK
        INTEGER goal_id FK
    }
    phase_precedence {
        INTEGER goal_id FK
        INTEGER predecessor_phase_id PK, FK
        INTEGER successor_phase_id PK, FK
    }
    milestone {
        INTEGER id PK
        INTEGER goal_id FK
        INTEGER phase_id FK
    }
    outcome_condition {
        INTEGER id PK
        INTEGER milestone_id FK
        INTEGER phase_id FK
        INTEGER referenced_milestone_id FK
    }
    outcome_evidence {
        INTEGER id PK
        INTEGER outcome_condition_id FK
        INTEGER task_id FK
    }
    goal ||--o{ phase : "goal_id"
    phase ||--o{ phase_precedence : "successor_phase_id, goal_id"
    phase ||--o{ phase_precedence : "predecessor_phase_id, goal_id"
    phase |o--o{ milestone : "phase_id, goal_id"
    goal ||--o{ milestone : "goal_id"
    milestone |o--o{ outcome_condition : "referenced_milestone_id, phase_id"
    phase |o--o{ outcome_condition : "phase_id"
    milestone |o--o{ outcome_condition : "milestone_id"
    task |o--o{ outcome_evidence : "task_id"
    outcome_condition ||--o{ outcome_evidence : "outcome_condition_id"
```

#### `task`

```mermaid
erDiagram
    task {
        INTEGER id PK
        INTEGER parent_id FK
        INTEGER activity_tag_id FK
        TEXT completed_business_date FK
    }
    task_dependency {
        INTEGER task_id PK, FK
        INTEGER depends_on_task_id PK, FK
    }
    task_goal_link {
        INTEGER id PK
        INTEGER task_id FK
        INTEGER goal_id FK
        INTEGER phase_id FK
        INTEGER milestone_id FK
    }
    task_goal_period {
        INTEGER id PK
        INTEGER task_id FK
        INTEGER goal_id FK
    }
    attribution_correction {
        INTEGER id PK
        INTEGER task_id FK
        INTEGER from_goal_id FK
        INTEGER to_goal_id FK
        INTEGER operation_id FK
    }
    execution_segment_goal {
        INTEGER execution_segment_id PK, FK
        INTEGER goal_id PK, FK
    }
    business_day |o--o{ task : "completed_business_date"
    activity_tag |o--o{ task : "activity_tag_id"
    task |o--o{ task : "parent_id"
    task ||--o{ task_dependency : "depends_on_task_id"
    task ||--o| task_dependency : "task_id"
    milestone |o--o{ task_goal_link : "milestone_id, goal_id"
    phase |o--o{ task_goal_link : "phase_id, goal_id"
    goal ||--o{ task_goal_link : "goal_id"
    task ||--o{ task_goal_link : "task_id"
    goal ||--o{ task_goal_period : "goal_id"
    task ||--o{ task_goal_period : "task_id"
    operation_record ||--o{ attribution_correction : "operation_id"
    goal |o--o{ attribution_correction : "to_goal_id"
    goal ||--o{ attribution_correction : "from_goal_id"
    task ||--o{ attribution_correction : "task_id"
    goal ||--o{ execution_segment_goal : "goal_id"
    execution_segment ||--o| execution_segment_goal : "execution_segment_id"
```

#### `dayplan`

```mermaid
erDiagram
    plan_item {
        INTEGER id PK
        TEXT business_date FK
    }
    draft {
        INTEGER id PK
        TEXT business_date FK
    }
    draft_revision {
        INTEGER id PK
        INTEGER draft_id FK
        TEXT business_date FK
        INTEGER operation_id FK
    }
    draft_revision_item {
        INTEGER draft_revision_id PK, FK
        INTEGER plan_item_id PK, FK
        TEXT business_date FK
        INTEGER task_id FK
        INTEGER review_sequence_id FK
        INTEGER activity_tag_id FK
    }
    draft_revision_unscheduled {
        INTEGER draft_revision_id PK, FK
        INTEGER task_id PK, FK
    }
    day_plan {
        INTEGER id PK
        TEXT business_date FK
        INTEGER published_draft_revision_id FK
    }
    plan_version {
        INTEGER id PK
        INTEGER day_plan_id FK
        TEXT business_date FK
        INTEGER operation_id FK
    }
    plan_version_item {
        INTEGER plan_version_id PK, FK
        INTEGER plan_item_id PK, FK
        TEXT business_date FK
        INTEGER task_id FK
        INTEGER review_sequence_id FK
        INTEGER activity_tag_id FK
    }
    business_day ||--o{ plan_item : "business_date"
    business_day ||--o{ draft : "business_date"
    draft ||--o{ draft_revision : "draft_id, business_date"
    operation_record ||--o{ draft_revision : "operation_id"
    review_sequence |o--o{ draft_revision_item : "review_sequence_id, task_id"
    plan_item ||--o{ draft_revision_item : "plan_item_id, business_date"
    draft_revision ||--o{ draft_revision_item : "draft_revision_id, business_date"
    activity_tag ||--o{ draft_revision_item : "activity_tag_id"
    task |o--o{ draft_revision_item : "task_id"
    task ||--o{ draft_revision_unscheduled : "task_id"
    draft_revision ||--o| draft_revision_unscheduled : "draft_revision_id"
    draft_revision ||--o{ day_plan : "published_draft_revision_id, business_date"
    business_day ||--o{ day_plan : "business_date"
    day_plan ||--o{ plan_version : "day_plan_id, business_date"
    operation_record ||--o{ plan_version : "operation_id"
    review_sequence |o--o{ plan_version_item : "review_sequence_id, task_id"
    plan_item ||--o{ plan_version_item : "plan_item_id, business_date"
    plan_version ||--o{ plan_version_item : "plan_version_id, business_date"
    activity_tag ||--o{ plan_version_item : "activity_tag_id"
    task |o--o{ plan_version_item : "task_id"
```

#### `execution`

```mermaid
erDiagram
    plan_item_execution {
        INTEGER plan_item_id PK, FK
    }
    unplanned_activity {
        INTEGER id PK
        TEXT business_date FK
        INTEGER activity_tag_id FK
        INTEGER task_id FK
        INTEGER review_sequence_id FK
    }
    execution_segment {
        INTEGER id PK
        INTEGER plan_item_id FK
        INTEGER unplanned_activity_id FK
        TEXT business_date FK
    }
    quick_feedback {
        INTEGER id PK
        INTEGER plan_item_id FK
    }
    disposition {
        INTEGER id PK
        INTEGER plan_item_id FK
        INTEGER unplanned_activity_id FK
        TEXT business_date FK
    }
    plan_item ||--o| plan_item_execution : "plan_item_id"
    review_sequence |o--o{ unplanned_activity : "review_sequence_id, task_id"
    task |o--o{ unplanned_activity : "task_id"
    activity_tag ||--o{ unplanned_activity : "activity_tag_id"
    business_day ||--o{ unplanned_activity : "business_date"
    unplanned_activity |o--o{ execution_segment : "unplanned_activity_id, business_date"
    plan_item |o--o{ execution_segment : "plan_item_id, business_date"
    business_day ||--o{ execution_segment : "business_date"
    plan_item ||--o{ quick_feedback : "plan_item_id"
    unplanned_activity |o--o{ disposition : "unplanned_activity_id, business_date"
    plan_item |o--o{ disposition : "plan_item_id, business_date"
    business_day ||--o{ disposition : "business_date"
```

#### `repetition`

```mermaid
erDiagram
    repetition_setting {
        INTEGER id PK
    }
    review_sequence {
        INTEGER id PK
        INTEGER task_id FK
        TEXT base_business_date FK
    }
    review_pass {
        INTEGER id PK
        INTEGER review_sequence_id FK
        INTEGER plan_item_id FK
        INTEGER unplanned_activity_id FK
        TEXT completion_business_date FK
        INTEGER operation_id FK
        INTEGER revoked_operation_id FK
    }
    business_day ||--o{ review_sequence : "base_business_date"
    task ||--o{ review_sequence : "task_id"
    unplanned_activity |o--o{ review_pass : "unplanned_activity_id, completion_business_date"
    plan_item |o--o{ review_pass : "plan_item_id, completion_business_date"
    operation_record ||--o{ review_pass : "operation_id"
    operation_record |o--o{ review_pass : "revoked_operation_id"
    business_day ||--o{ review_pass : "completion_business_date"
    review_sequence ||--o{ review_pass : "review_sequence_id"
```

#### `dayreview`

```mermaid
erDiagram
    day_review_confirmation {
        TEXT business_date PK, FK
        INTEGER operation_id FK
    }
    operation_record ||--o{ day_review_confirmation : "operation_id"
    business_day ||--o| day_review_confirmation : "business_date"
```

#### `rule`

```mermaid
erDiagram
    rule {
        INTEGER id PK
    }
    rule_goal {
        INTEGER rule_id PK, FK
        INTEGER goal_id PK, FK
    }
    goal ||--o{ rule_goal : "goal_id"
    rule ||--o| rule_goal : "rule_id"
```

#### `decision`

```mermaid
erDiagram
    decision {
        INTEGER id PK
    }
    decision_link {
        INTEGER decision_id PK, FK
        TEXT target_type PK
        INTEGER target_id PK
    }
    decision_dependency {
        INTEGER decision_id PK, FK
        INTEGER depends_on_decision_id PK, FK
    }
    decision ||--o| decision_link : "decision_id"
    decision ||--o{ decision_dependency : "depends_on_decision_id"
    decision ||--o| decision_dependency : "decision_id"
```

#### `pendingchange`

```mermaid
erDiagram
    pending_change {
        INTEGER id PK
        INTEGER supersedes_id FK
        INTEGER proposed_operation_id FK
        INTEGER resolved_operation_id FK
    }
    operation_record |o--o{ pending_change : "resolved_operation_id"
    operation_record ||--o{ pending_change : "proposed_operation_id"
    pending_change |o--o{ pending_change : "supersedes_id"
```

#### `snapshot`

```mermaid
erDiagram
    snapshot_state {
        INTEGER id PK
    }
```

## 4. 关键机制

### 4.1 业务日固化与日界、时区变更

- `day_boundary_setting` 保存日界与业务时区的生效历史，不可改写。
- `business_day` 只在日期首次被草稿、正式计划、执行时段、计划外活动或复习达标引用时固化，之后区间不可改、不可删。固化行从最早日期起连续：固化日期 D 时先固化 D 与已有区间之间的所有日期；可以向未来、也可以向初始化之前的过去扩展（补录），向过去补建时使用最早已确定的配置，不宣称它等于用户过去实际所在的时区。触发器 `trg_business_day_contiguous` 要求新行与相邻行首尾相接。
- 区间计算：`start_at(D) = end_at(D−1)`；`end_at(D)` 用 D 适用的配置，以 `ZonedDateTime.of(LocalDateTime, ZoneId)` 解析 D+1 的本地日界时刻（Gap 向后调整，Overlap 取较早偏移）。过渡日与夏令时日可以不是 24 小时。
- 配置变更的生效日期 E：E 及之后没有已固化日期；E 的开始时刻晚于当前时刻；按新配置算出的 E 区间 `end_at > start_at`；生效日期及之后的作息例外按新配置重新解析全部合法（4.2）。不满足时延后或拒绝，预览展示旧配置、新配置、生效日期、过渡日起止与时长和受影响的作息例外。
- 冻结：正式计划的计划层在 `now >= business_day.end_at` 时冻结，由此派生，不另存状态。

### 4.2 作息例外与锚定时段

> 部分已被取代（2026-11-21）：作息允许未安排时段，「恰好覆盖、不得缺口」的校验由 [ADR 0016](../../adr/0016-schedule-base-template.md) 取代；作息例外从保存时刻生效。

- 作息例外不固化业务日；`schedule_exception.business_date` 只做格式校验。
- 时段按本地日期时刻保存。第一段的 `start_local` 可为 NULL，表示业务日起点；最后一段的 `end_local` 可为 NULL，表示业务日终点；单个时段可首尾都为 NULL，覆盖整个业务日。部分唯一索引保证每份例外最多一个起点锚定、一个终点锚定。夏令时重叠需取较晚偏移时填写 `*_offset_minutes`，锚定端不能带偏移。
- 解析：读取或校验时，用该业务日的区间（已固化取 `business_day`，未固化按配置历史计算）与时区解析；锚定端取业务日起止，内部时段保留原本地日期时刻。
- Service 校验（保存时与日界、时区变更预览时）：锚定只出现在首段与末段；全部时段连续、无重叠、无缺口、时长大于零，恰好覆盖业务日区间；显式偏移对该时区有效。任一例外不满足时，预览列出具体例外与原因，拒绝保存，不静默裁剪或丢弃时段。
- 示例：时段「睡眠［起点, 07:00）、学习［07:00, 23:00）、休闲［23:00, 次日 01:00）、夜间［次日 01:00, 终点）」。日界由 04:00 提前到 02:00 或推后到 06:00、或只改时区，都仍合法；推后到 08:00 时首段时长不大于零，提前到 01:00 时末段时长不大于零，均被拒绝。

### 4.3 历史目标归属（ADR 0002）

- `task_goal_link` 是当前归属，只允许根任务；子任务沿用根任务归属。
- `task_goal_period` 保存每个任务已解析继承后的有效目标区间（前闭后开）。根任务归属或父子关系变化时，Service 在同一事务中为整棵子树关闭旧区间、写入新区间；同一任务与目标的区间互不重叠（触发器）。
- `execution_segment_goal` 是物化结果：时段新建或开始时刻修改时，按 `started_at` 落入的区间计算，再按 `confirmed_at` 顺序应用覆盖其业务日期的 `attribution_correction`（每次只匹配当时的原目标）；补录时段使用当时的归属。目标已存在时不重复插入（主键 `(execution_segment_id, goal_id)`）。
- 历史归属更正对范围内日期持续有效：以后补录到范围内、原归属匹配的时段同样按更正计入，确认时须向用户说明。更正不修改执行时段、实际耗时或冻结的计划版本。
- 作废时段的物化行保留（作废可撤销），因此作废时段同样阻止删除其目标。

### 4.4 日计划：计划项身份、草稿修订与计划版本

- `plan_item` 是稳定身份，永不删除；草稿修订（`draft_revision` + `draft_revision_item`）与正式计划版本（`plan_version` + `plan_version_item`）都是整份快照，表头与快照行不可改、不可删。
- 计划项类型 `TASK`、`REVIEW`、`LIFE` 与任务、复习序列、轮次的组合由 `CHECK` 约束，复习序列属于该任务由复合外键 `(review_sequence_id, task_id)` 保证；活动标签分类与类型是否匹配、标签是否已停用、任务是否可排程由 Service 校验。
- 快照行的开始时刻须落在所属业务日内，结束时刻可跨日界（跨午夜计划项按开始日期归属）。
- 生活计划项的名称固化在快照行的 `life_title`（[契约对账与冻结](../../../.scratch/planloom-clarify/issues/20-contract-freeze.md) 第一轮 Q2）。新建、重新生成或更换活动标签时，复制活动标签名称。只调整时间时，之后的修订与计划版本原样继承标题。读取 `LIFE` 时使用已保存的 `life_title`，包括移除作息时段名称前保存的标题。
- 草稿：每个日期最多一份 `ACTIVE`、最多一份 `PUBLISHED`；`REJECTED` 可有多份；过期由业务日期派生。Plan Tomorrow 整份替换生成新修订，严格版本冲突。不同草稿的 `version` 可能相同，草稿写入同时绑定 `draft.id` 与 `version`，草稿 ID 不是当前活动草稿时拒绝（[契约草案：dayplan、execution 与 dayreview](../../../.scratch/planloom-clarify/issues/48-contract-dayplan-execution.md) 补充约束）；整份替换回传的计划项 ID 必须属于该草稿的修订，同一请求内不得重复。
- 发布：同一事务中校验草稿版本、以最新业务状态重新校验排程冲突与作息、写 `business_day.published_at`（只能写一次）、创建 `day_plan` 与第 1 版、草稿转 `PUBLISHED`。
- 正式计划的每次计划层修改生成新版本；删除计划项只表现为新版本不含它。AI 理由经 `day_plan.published_draft_revision_id` 从原草稿修订读取；发布后由 Web 新增的计划项没有 AI 理由。
- 版本差异（变更字段、前后值）由相邻快照按 `plan_item_id` 比较得出，时间与来源取自 `operation_id`。
- 计划时段的开始与结束是一个逻辑字段 `timeRange`：草稿差异、正式计划版本差异、同字段冲突与审计都以完整时段为单位比较，不拆成开始与结束分别判断（[契约草案：dayplan、execution 与 dayreview](../../../.scratch/planloom-clarify/issues/48-contract-dayplan-execution.md) 第一轮 Q3）。
- AI 容量快照：AI 修订（`replace_draft`）的写入事务中，后端按当时的有效作息、固定占用与任务类活动规则计算任务类可分配与已安排分钟，写入 `draft_revision.capacity_*`，不接受 AI 自报；剩余由读取时相减派生，可为负。作息未配置时 `capacity_status = 'SCHEDULE_NOT_CONFIGURED'` 且可分配为 NULL；三列皆 NULL 表示快照缺失，与真实的 0 区分。Web 修订不写快照（由 Service 保证，数据库不按渠道约束，Unverified），读取时沿用来源 AI 修订；修订不可改，之后的修改与作息变化不覆盖历史快照（[契约草案：dayplan、execution 与 dayreview](../../../.scratch/planloom-clarify/issues/48-contract-dayplan-execution.md) 第一轮 Q5）。

### 4.5 执行事实、作废与清除

- 执行层与计划层分离：`plan_item_execution` 有独立版本号，修改不产生计划版本。
- 执行时段：属于计划项或计划外活动二者之一；业务日期等于承载记录的业务日期（复合外键），开始时刻落在该业务日内（触发器）；所有有效时段前闭后开、全局不重叠，同时最多一个运行中计时（触发器 + 部分唯一索引）。Service 在写事务内预检重叠，返回冲突时段。
- 作废计划外活动：同一事务中作废其当时有效的全部时段并标 `void_source = 'ACTIVITY'`；恢复活动时只恢复 `ACTIVITY` 来源的时段，逐段重新经过重叠与运行中计时约束，任一冲突则整体失败；单独作废的时段（`SELF`）不被连带恢复；活动作废期间其时段不能单独恢复（触发器）。承载有效复习达标的活动须先撤销达标。已作废活动承载的处置意愿与执行事实不参与统计与规划。
- 普通清除与永久删除是不同操作：估计进度、执行位置、问题与执行备注的清除只是普通修改，保留 `field_revision`（执行备注的普通清除见 [契约草案：dayplan、execution 与 dayreview](../../../.scratch/planloom-clarify/issues/48-contract-dayplan-execution.md) 第二轮 Q25；普通修改不能绕过作废记录的恢复规则，也不恢复已永久删除的内容）；处置意愿清除写 `cleared_at`，保留行与历史，不参与「最近一次有效处置意愿」；永久删除只针对执行备注、执行时段、计划外活动与快捷反馈（4.8）。
- 「最近一次有效处置意愿」按承载记录的业务日期取最近、未清除、承载记录未作废的一条，不按修改时间。
- 执行状态联动（[契约草案：dayplan、execution 与 dayreview](../../../.scratch/planloom-clarify/issues/48-contract-dayplan-execution.md) 第二轮 Q22、Q23、Q34）：开始计时、为「未开始」的计划项补录或恢复有效时段时，同一事务内改为「进行中」并更新执行层版本与 `field_revision(field_name = 'status')`；「已完成」「未完成」只在用户明确恢复执行时随开始计时改为「进行中」，补录或恢复历史时段不改变它们。停止计时不改变执行状态。
- 处置意愿的版本域是承载对象：计划项用 `plan_item_execution.version`，计划外活动用 `unplanned_activity.version`。写入、清除或重新设置处置意愿时，同一事务内承载对象版本加 1，并以承载对象为实体写 `field_revision(field_name = 'disposition')`；Web 与 MCP 共用该版本与冲突检测，清除后重建 `disposition` 行不丢失冲突检测。`disposition.version` 只用于历次记录。快捷反馈保留独立版本与生命周期（[契约草案：dayplan、execution 与 dayreview](../../../.scratch/planloom-clarify/issues/48-contract-dayplan-execution.md) 第一轮 Q4）。

### 4.6 审计、同字段冲突与幂等（ADR 0011）

- 每次逻辑写入一行 `operation_record`（渠道由服务端依据 MCP 令牌或 Web 同源校验判定；`client_label` 为 MCP 自报名称，只作标签）。与待确认变更的关联由 `pending_change.proposed_operation_id`、`resolved_operation_id` 表达。
- 实体创建时为需要审计的非空初始业务字段各写一行 `field_revision`（`entity_version = 0`、`old_value = NULL`），之后每次业务字段变化各写一行；不记录 `version`、`created_at` 等内部字段，不写入凭据。系统生成的 JSON 引用其他实体时只存标识。
- 逻辑字段（[契约草案：goal、task、pendingchange 与 decision](../../../.scratch/planloom-clarify/issues/49-contract-goal-task.md) 第二轮 Q18）：阶段的新增、删除与先后关系变化记为目标的 `field_revision(field_name = 'route')` 并计入 `goal.version`；新建里程碑不计入目标版本；任务的当前归属与依赖整组记为 `attributions`、`dependencies`，父任务记为 `parent`，计入 `task.version`；成果证明的记录、重新记录与撤回计入所属 `outcome_condition.version`（`field_name = 'evidence'`）；决策的关联与依赖记为 `links`、`dependsOn`。
- 同字段冲突：请求带 `baseVersion`；Service 取该实体 `entity_version > baseVersion` 的 `field_revision` 字段与本次提交字段取交集。交集为空则合并写入，合并后的整行仍须通过全部业务校验；非空则返回 `VERSION_CONFLICT`（当前版本；每个冲突字段的当前值、拟写入值与最后一次变更的渠道、客户端标识、时刻，时刻取自该变更的 `operation_record.occurred_at`，字段内容被永久删除时取 `deletion_record.operation_id`）。草稿整份替换、发布与拒绝以整份草稿版本为前置条件，任何版本变化都返回 `DRAFT_CHANGED`，不按字段比较。Web 对草稿单个计划项的修改不写 `field_revision`，改为按 `plan_item_id` 比较提交所基于的草稿修订与最新修订得出变化字段（与 `day-draft` 差异计算相同），再与本次提交字段取交集，交集为空则合并为新修订，非空则返回 `VERSION_CONFLICT`（[day-draft 状态变体](../../../.scratch/planloom-clarify/issues/29-day-draft-state-variants.md) 用户决定 3）。
- 变更历史（[契约草案：stats 与 audit](../../../.scratch/planloom-clarify/issues/51-contract-stats-audit.md) 第二轮）：以 `operation_record` 为条目粒度，直接读取已有业务事实，不另建历史表、不为展示重复保存内容。数据源为范围内实体的 `field_revision`；以对象为主目标的 `pending_change`（提议条目取 `proposed_operation_id`，确认执行的操作经 `resolved_operation_id` 关联原提议）；`attribution_correction.operation_id`（计入该任务、原目标与新目标）；`review_pass.operation_id` 与 `revoked_operation_id`（复习达标的确认与撤销）；`deletion_record` 中所属对象为本对象的记录。同一操作来自多个数据源时按 `operation_id` 合并。`operation_record.operation_type` 为封闭的 Java 枚举；确认待确认变更时记录被执行的业务类型。
- 任务的 `parent` 修订值为带引号的十进制 ID 字符串（如 `"123"`），无父任务为 JSON `null`；父任务的变更历史按前值或后值等值匹配查找子任务的新增、移入与移出（部分索引 `ix_field_revision_parent_old`、`ix_field_revision_parent_new`）。
- 幂等：`idempotency_record` 与业务写入同一事务插入，只记录成功提交；同键不同指纹返回 422；完成认证与渠道校验后先识别合法重放，再做存在性校验；重放不重新执行写入、审计或其他副作用，返回原状态码与资源当前表示；永久删除操作本身的重放返回原来的 200，普通写入的资源之后被永久删除时返回「资源已删除」（[契约草案：dayplan、execution 与 dayreview](../../../.scratch/planloom-clarify/issues/48-contract-dayplan-execution.md) 第二轮 Q31）；永久删除后保留的幂等元数据不含被删内容；保留 30 天，服务启动时清理。

### 4.7 待确认变更

- `pending_change` 单表；`change_type` 对应 Java `record`，反序列化后按类型做完整字段与业务校验；Service 校验 `target_type`/`target_id` 指向真实对象。
- 新建长期规则（[契约草案：schedule、rule 与 repetition](../../../.scratch/planloom-clarify/issues/50-contract-schedule-rule.md) 第一轮 Q5）：`RULE_CREATE` 提议在确认前没有目标对象，`target_id` 为 NULL，载荷含完整的规则正文与范围；确认时在同一事务内重新校验并创建规则，写入 `target_id`；拒绝、失效或被取代时不留下规则。SQLite 唯一索引中 NULL 互不相等，多条新规则提议不会被当作同一主目标对象。
- 每个主目标对象最多一条 `PENDING`（部分唯一索引）；取代时旧提议转 `SUPERSEDED` 与新提议创建同一事务。
- 确认时在同一事务中重新检查 `bound_versions`、目标与相关对象状态及业务约束；实际影响与 `preview` 有实质差异时转 `INVALIDATED` 并记录原因，须重新提议并生成新预览。业务写入与状态更新同一事务。
- 取消目标或里程碑（同上 ticket 结案后修正，按已定稿画板）：在取消的同一写事务内，以该目标及其里程碑（取消里程碑时为该里程碑）为主目标对象的 `PENDING` 变更逐条校验并转为 `INVALIDATED`，失效原因为目标或里程碑已取消；Web 直接取消与确认 `GOAL_CANCEL` 变更都适用。
- 确认结果（[契约草案：goal、task、pendingchange 与 decision](../../../.scratch/planloom-clarify/issues/49-contract-goal-task.md) 第二轮 Q16）：由 `preview` 与 `bound_versions` 得出提议时的预览依据，确认时重新计算；不一致时 `INVALIDATED`、失效原因、审计与幂等记录在同一事务中提交，接口仍返回 200 并以状态表达结果，不用 `REQUIRES_NEW`；目标非进行中、证明缺失等暂时不满足的条件返回 409、保持 `PENDING`，不残留部分写入；`preview` 只存标识，名称读取时解析，引用对象已被永久删除（以 `deletion_record` 为准）时名称为空并标记已删除，不保存名称快照。
- 状态与 `resolved_at`、`resolved_operation_id`、失效原因、拒绝原因的一致性由 `CHECK` 约束。

### 4.8 永久删除

外键全部 `RESTRICT`；删除前检查与删除在同一事务中完成，数据库约束兜底。每个被删除实体都写一行 `deletion_record`（只含类型、标识、可选字段名、操作、时间与删除时的所属对象），并删除自身的 `field_revision` 行。

- 所属对象：删除阶段、里程碑时 `owner_entity_*` 记目标，删除子任务时记当时的父任务，其他删除为 NULL；不加外键，不阻碍所属对象之后的永久删除，也不存名称、说明或业务内容。所属对象的变更历史据此显示删除事实；阶段删除同时有目标的 `route` 修订，两者按 `operation_id` 合并为一条。
- 子任务永久删除后，它的全部 `field_revision`（含 `parent`）一并删除，因此它在每个曾经的父任务历史中的新增、移入与移出条目随之消失；只有最后一个父任务按所属对象保留删除条目。不另存已删任务的历史父子关系（[契约草案：stats 与 audit](../../../.scratch/planloom-clarify/issues/51-contract-stats-audit.md) 第二轮 Q16）。
- 永久删除连带改变其他仍存在对象的业务字段时，在同一操作中为这些对象写 `field_revision`（只存标识）：移除 `rule_goal` 的每条规则写 `scope`（范围清空而自动停用时另写 `status`），解除归属的任务写 `attributions`，移除 `decision_link` 的决策写 `links`；变更历史据此显示这些系统后果（规则内容版本随之变为 `CURRENT`）。
- 删除作息例外是普通配置删除，不是永久删除：同一事务内写 `slots` 新值为 NULL 的修订，删除例外及其时段，保留全部修订与操作记录，不写 `deletion_record`；同一日期重新创建使用新的 ID（同上 Q21）。

| 对象 | 阻断条件（任一存在即拒绝） | 同一事务内同时删除 |
|---|---|---|
| 执行时段 | 无 | 其 `execution_segment_goal` |
| 计划外活动 | 未作废；承载有效复习达标 | 其执行时段（连同物化归属）、处置意愿（含已清除）、已撤销的达标行 |
| 快捷反馈 | 无 | 无 |
| 执行备注（字段级） | 无 | 清空 `note` 与 `note_voided_at`，删除该字段的修订行，写 `deletion_record(field_name='note')` |
| 任务 | 执行时段（经计划项或计划外活动）、快照与未安排原因引用、子任务、任一方向依赖、成果证明引用、复习序列、历史归属更正 | `task_goal_link`、`task_goal_period`、`decision_link`、以其为主目标对象的终态提议 |
| 目标（含内部结构） | `execution_segment_goal`（含作废时段）、历史归属更正、完成确认历史、成果证明、阶段切换或里程碑达成历史；自身或其阶段、里程碑存在 `PENDING` 提议 | 阶段、阶段先后、里程碑、成果条件；`task_goal_link` 与该目标的 `task_goal_period`（只归属它的任务成为独立任务，任务实体保留）；`rule_goal`（规则失去全部目标时自动停用）；`decision_link`；终态提议 |
| 阶段、里程碑 | 成果证明、任务归属、退出条件引用、`PENDING` 提议、验收历史 | 成果条件、阶段先后、`decision_link`、终态提议 |
| 自定义活动标签 | 被 `task`、周模板时段、例外时段、草稿或版本快照、计划外活动引用（引用后只能停用） | 无 |

- 无删除路径：业务日、草稿及其修订、正式计划及其版本、计划项身份、复盘确认、规则、决策、操作记录、删除记录。
- 删除前检查覆盖全部实际引用，不只看上表列出的外键；快照引用的对象都已被阻断，所以快照不可删触发器不会与永久删除冲突。
- **自由文本残留提示**：永久删除不自动改写或清理其他记录中的自由文本，以保留草稿快照、决策等历史的完整性；删除前做有限匹配并提示残留位置（[数据库设计](../../../.scratch/planloom-clarify/issues/14-database-design.md) 补记）：
  - 匹配词：被删对象当前名称，以及删除前从其 `field_revision` 读到的历史名称。
  - 匹配范围：其他记录中由用户或 AI 填写的文本字段，包括决策的问题与结论、草稿的 AI 说明与 AI 安排理由、未安排原因、草稿拒绝理由、待确认变更的 AI 说明与拒绝理由、规则正文、执行备注、执行位置、问题、计划外活动名称、成果条件与成果证明、目标与任务的文本属性，以及这些字段在 `field_revision` 中的前后值。
  - 方式：Mapper XML 中用 `instr(col, :name) > 0` 做名称子串匹配，不新增表或全文索引。
  - 预览列出匹配到的记录、字段与必要的文本片段，并明确说明：名称子串匹配可能遗漏简称、旧称、代称或间接引用，未发现匹配不代表不存在残留；部分历史记录只读（草稿快照、决策在 Web 只读），删除后其中的文字仍可能显示。
  - 提示只用于告知，不阻断删除；用户确认后照常删除。预览片段只用于展示，不写入数据库。
  - 界面与契约中，该操作称为「删除对象及其关联数据」，避免让用户以为所有提及该对象的文字都会被清除；领域术语仍为「永久删除」。
- 受管理 HTML 快照按既定规则刷新并处理残留：永久删除在同一事务中把 `snapshot_state` 标记为失效，提交后、请求返回前在事务外重新生成，失败时尝试移除旧快照（`snapshot_state` 状态规则）；快照结果不影响删除的成功响应。快照中包含的备注等自由文本同样可能保留提及。
- 应用层永久删除不代表 SQLite 文件空闲页、WAL 或外部副本中的历史字节已被物理擦除。

### 4.9 图结构校验：递归 CTE 与事务约束

适用于任务依赖、任务父子、阶段先后与决策依赖（[技术选型确认](../../../.scratch/planloom-clarify/issues/13-tech-selection.md) 第六轮 Q32）：

- 递归 CTE 写在 MyBatis Mapper XML（`resources/mapper/<模块>/`）中，不把整张图载入 Java 内存，不引入 JGraphT、Guava `graph` 或自写通用图算法。
- 单条关系新增或修改：检查新边两端的可达性。批量修改：先在同一事务内写入全部变更，再对变更后的完整关系做无环校验，有环则整体回滚；不得对旧图逐条检查。
- 自环由 `CHECK` 拒绝；任务依赖不得指向自己的祖先或后代；跨目标依赖允许，但同样做环检测。
- 依赖满足与阶段进入条件只看直接关系，不维护传递闭包；只有前置任务实际为 `COMPLETED` 时依赖才满足，同一计划中前置排在更早时段也不例外（第六轮 Q36）。
- 校验与写入在同一 Spring 写事务（写池 `IMMEDIATE`）中完成；无法按此实现时须先说明技术阻塞，不得退化为有并发竞态的校验。

参考 SQL（语义已在 `sqlite3` 上验证；Mapper XML 未实现）：

```sql
-- 新边：:x 依赖 :y。:y 沿依赖能到达 :x 即成环
WITH RECURSIVE r(id) AS (
  SELECT :y
  UNION SELECT d.depends_on_task_id FROM task_dependency d JOIN r ON d.task_id = r.id)
SELECT EXISTS (SELECT 1 FROM r WHERE id = :x);

-- 依赖不得指向祖先或后代
WITH RECURSIVE anc(id) AS (
  SELECT parent_id FROM task WHERE id = :x AND parent_id IS NOT NULL
  UNION SELECT t.parent_id FROM task t JOIN anc ON t.id = anc.id WHERE t.parent_id IS NOT NULL),
des(id) AS (
  SELECT id FROM task WHERE parent_id = :x
  UNION SELECT t.id FROM task t JOIN des ON t.parent_id = des.id)
SELECT :y IN (SELECT id FROM anc) OR :y IN (SELECT id FROM des);

-- 父子：把 :x 的父任务设为 :p，:p 是 :x 自身或其后代即成环
WITH RECURSIVE des(id) AS (
  SELECT :x UNION SELECT t.id FROM task t JOIN des ON t.parent_id = des.id)
SELECT :p IN (SELECT id FROM des);

-- 批量写入后对完整关系检查（阶段先后、决策依赖同理）
WITH RECURSIVE reach(src, dst) AS (
  SELECT task_id, depends_on_task_id FROM task_dependency
  UNION SELECT r.src, d.depends_on_task_id FROM reach r JOIN task_dependency d ON d.task_id = r.dst)
SELECT EXISTS (SELECT 1 FROM reach WHERE src = dst);
```

### 4.10 排程冲突与状态转换

> 部分已被取代（2026-11-21）：新写入的计划项与固定占用时段重叠时直接拒绝，「占用固定活动」只保留给作息变更前已存在的重叠（[ADR 0016](../../adr/0016-schedule-base-template.md)）。

- 七类排程冲突（时间重叠、容量超出、依赖不满足、占用固定活动、睡眠或自由时间、缺少必要休息、不可排程）用 `java.time` 与 Service 代码校验，不引入求解器、规则引擎或区间库；Web 与 MCP 共用一个校验入口与报告结构；发布时以最新业务状态重新校验。数据库只保证时间区间与引用的基本合法性。
- 状态值由 `CHECK` 约束；状态转换（目标、阶段、里程碑、任务、草稿、待确认变更、复习序列等）由 Service 显式方法校验，非法转换返回业务错误。

### 4.11 统计口径

- 实际耗时只取有效（`voided_at IS NULL`）且已结束的执行时段；没有这类时段时结果为 `NULL`，表示「未记录耗时」，不得 `COALESCE(..., 0)`；`estimated_progress` 为 NULL 表示未填写。
- 全局总投入按执行时段去重；目标投入经 `execution_segment_goal` 按目标汇总，各目标之和可以大于总投入。计划内（`plan_item_id`）与计划外（`unplanned_activity_id`）分开统计，展示总投入时再合并。
- 原计划预计时长取 `day_plan.current_version_no` 对应的版本（已冻结日期即冻结时的最终版本），不得关联同一计划的全部版本后求和。
- 周期按业务日期划分，周从周一开始；未结束时段不计入。不建统计缓存表，只为实际查询建必要索引。
- 不完整周期（[契约草案：stats 与 audit](../../../.scratch/planloom-clarify/issues/51-contract-stats-audit.md) 第三轮）：实际投入与计划预计时长取同一业务日期范围（周期起点至当前业务日期），当前业务日期之后的计划不计入；当前业务日期取该日完整的正式计划，因此预计差值不代表截至当前时刻的执行进度。不完整周期照常计算预计差值并可出现在趋势中（标记完整性），但不参与完整周期之间的预计对比与完整周期均值。周期是否完整只看日期，与有无执行记录或正式计划无关；没有正式计划时预计时长与差值为 NULL。

```sql
-- 全局总投入（分钟）：按时段去重；无有效已结束时段时为 NULL
SELECT SUM((ended_at - started_at) / 60000.0)
FROM execution_segment
WHERE voided_at IS NULL AND ended_at IS NOT NULL AND business_date BETWEEN :from AND :to;

-- 各目标投入
SELECT g.goal_id, SUM((s.ended_at - s.started_at) / 60000.0)
FROM execution_segment s JOIN execution_segment_goal g ON g.execution_segment_id = s.id
WHERE s.voided_at IS NULL AND s.ended_at IS NOT NULL AND s.business_date BETWEEN :from AND :to
GROUP BY g.goal_id;

-- 原计划预计时长：只取当前（冻结后即最终）版本
SELECT p.business_date, SUM((i.end_at - i.start_at) / 60000.0)
FROM day_plan p
JOIN plan_version v ON v.day_plan_id = p.id AND v.version_no = p.current_version_no
JOIN plan_version_item i ON i.plan_version_id = v.id
WHERE p.business_date BETWEEN :from AND :to
GROUP BY p.business_date;
```

## 5. 数据库保证与 Service、Mapper 规则的分工

| 类别 | 数据库保证（兜底） | 必须由 Service 或 Mapper 实现 |
|---|---|---|
| 取值 | 枚举、格式、非负与范围 `CHECK`；状态与时间戳一致性 | 日历合法性；状态转换合法性 |
| 唯一性 | 主键、`UNIQUE`、部分唯一索引（活动草稿、`PENDING`、未撤回成果证明、有效复习达标、进行中序列、有效处置意愿、有效快捷反馈、开放归属区间、锚定时段、运行中计时） | 冲突时返回具体业务错误 |
| 引用 | 外键 `RESTRICT`；复合外键保证同目标、同阶段、同业务日期、复习序列属于任务 | 多态引用（`field_revision`、`decision_link`、`pending_change`）的存在性与类型；只有根任务可有归属；里程碑与归属阶段一致；退出条件引用状态 |
| 时间 | 业务日连续且不可改；执行时段与快照开始时刻落在业务日内；时段不重叠；归属区间不重叠 | 业务日期计算、日界与时区变更生效日期；作息时段覆盖完整业务日；作息例外解析；七类排程冲突 |
| 历史 | 操作记录、删除记录、字段修订、快照、复盘确认、归属更正、日界配置不可改写；发布标记只写一次 | 每次写入同步写 `operation_record` 与 `field_revision`；同字段冲突检测；幂等重放 |
| 图结构 | 自环 `CHECK` | 递归 CTE 无环与祖先、后代校验（Mapper XML），与写入同一 `IMMEDIATE` 事务 |
| 删除 | `RESTRICT` 阻断被引用的删除；业务日、快照、历史表不可删 | 永久删除矩阵的阻断检查与关联清理；`field_revision` 清理；自由文本残留的有限匹配与提示；快照刷新 |
| 派生 | — | 草稿过期、计划冻结、任务是否已开始、可排程、复习可排程、当前轮次与到期日、证明有效性、「达成后有修改」、规则过期 |

## 6. 表结构

### `audit`：审计：操作记录、字段修订、删除记录、幂等记录

#### `operation_record`

每次逻辑写入一行，只含渠道、操作类型与时间等元数据，是 F86 来源追溯与冲突来源的依据；只追加。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `channel` | TEXT | 是 |  | `CHECK channel IN ('WEB', 'MCP', 'SYSTEM')` |  |
| `client_label` | TEXT |  |  | `CHECK client_label IS NULL OR channel = 'MCP'` | MCP 自报名称，仅作标签 |
| `operation_type` | TEXT | 是 |  |  | 业务操作类型，封闭的 Java 枚举，取写入 operationId 的 UPPER_SNAKE 形式，如 `UPDATE_TASK`、`PUBLISH_DRAFT` |
| `occurred_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- 索引 `INDEX ix_operation_record_occurred ON operation_record (occurred_at)`
- 触发器 `trg_operation_record_append_only`：操作记录只追加
- 触发器 `trg_operation_record_no_delete`：操作记录不可删

#### `field_revision`

实体创建与每次业务字段变化的前后值（JSON），按 `entity_type + entity_id` 多态引用；用于修订历史与同字段冲突检测（ADR 0011）。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |
| `entity_type` | TEXT | 是 |  |  |  |
| `entity_id` | INTEGER | 是 |  |  | 多态引用，无外键（ADR 0011） |
| `entity_version` | INTEGER | 是 |  |  | 本次变化后的实体版本；创建时为 0 |
| `field_name` | TEXT | 是 |  |  |  |
| `old_value` | TEXT |  |  |  | JSON；创建时为 NULL |
| `new_value` | TEXT |  |  |  | JSON |

表级约束、索引与触发器：

- 索引 `INDEX ix_field_revision_entity ON field_revision (entity_type, entity_id, entity_version)`
- 索引 `INDEX ix_field_revision_operation ON field_revision (operation_id)`
- 索引 `INDEX ix_field_revision_parent_old ON field_revision (old_value) WHERE entity_type = 'TASK' AND field_name = 'parent'`
- 索引 `INDEX ix_field_revision_parent_new ON field_revision (new_value) WHERE entity_type = 'TASK' AND field_name = 'parent'`
- 触发器 `trg_field_revision_append_only`：字段修订不可改；只允许永久删除时整行删除

#### `deletion_record`

永久删除后留下的无内容元数据；`field_name` 为 NULL 表示整行删除，非空表示只清除该字段内容。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `entity_type` | TEXT | 是 |  |  |  |
| `entity_id` | INTEGER | 是 |  |  |  |
| `field_name` | TEXT |  |  |  | NULL：整行永久删除；非 NULL：只清除该字段内容 |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |
| `deleted_at` | INTEGER | 是 |  |  |  |
| `owner_entity_type` | TEXT |  |  | `CHECK owner_entity_type IN ('GOAL', 'TASK')` | 删除时的所属对象（4.8），多态引用、无外键 |
| `owner_entity_id` | INTEGER |  |  |  |  |

表级约束、索引与触发器：

- `CHECK ((owner_entity_type IS NULL) = (owner_entity_id IS NULL))`
- 索引 `INDEX ix_deletion_record_owner ON deletion_record (owner_entity_type, owner_entity_id)`
- 索引 `INDEX ix_deletion_record_entity ON deletion_record (entity_type, entity_id)`
- 索引 `UNIQUE INDEX uq_deletion_record_entity ON deletion_record (entity_type, entity_id) WHERE field_name IS NULL`
- 触发器 `trg_deletion_record_append_only`：删除记录只追加
- 触发器 `trg_deletion_record_no_delete`：删除记录不可删

#### `idempotency_record`

成功提交的写入请求的幂等键、请求指纹与资源引用，不存响应体；保留 30 天。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `idempotency_key` | TEXT | 是 |  | PK |  |
| `channel` | TEXT | 是 |  | `CHECK channel IN ('WEB', 'MCP')` |  |
| `request_fingerprint` | TEXT | 是 |  |  | 请求方法、路径与请求体的摘要；同键不同指纹返回 422 |
| `http_status` | INTEGER | 是 |  |  |  |
| `resource_type` | TEXT |  |  |  | 被创建或修改的资源类型；重放时返回其当前表示，已删除时返回「资源已删除」 |
| `resource_id` | INTEGER |  |  |  |  |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |
| `created_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- 索引 `INDEX ix_idempotency_record_created ON idempotency_record (created_at)`


### `setup`：初始化与规划空间

#### `planning_space`

> 已被取代（2026-11-21）：本节的初始化、接续、接入已有规划空间、需确认的升级与「名称」列，已由 [ADR 0015](../../adr/0015-planning-space-auto-provisioning.md) 取代：服务启动时幂等自动建库与自动升级，删除 `planloom-setup.json` 与 `name`；`setup_completed_at` 保留为初始配置已写入的幂等标记。以下保留原设计供追溯。

首次引导的持久状态由 `welcome_ai_skipped`（可空的 0 或 1）与 `welcome_completed_at`（可空的 UTC 毫秒时间戳）记录。完成时间为空表示引导尚未完成。V5 迁移删除 `welcome_step` 并保留这两个字段。

规划空间单行记录；`setup_completed_at` 为空表示初始化未完成、可接续。

初始化与接入（[契约草案：setup、settings、snapshot 与 integration](../../../.scratch/planloom-clarify/issues/52-contract-setup-settings.md) 第二轮 Q15、Q16）：

- 恢复依据：应用目录的本地配置记录本次初始化的位置；规划空间内的 `planloom-setup.json` 记录名称、业务时区、日界、开始时间与已确认的升级版本（不含令牌或其他秘密）。进度标记可靠写入；恢复时以真实目录、数据库、Flyway 迁移历史与初始化数据为准，不只依赖标记。
- 「写入初始配置」在一个写事务中提交：本行（含 `setup_completed_at`）、一条 `operation_record`（`START_SETUP` 或 `RESUME_SETUP`，记实际渠道）、首条 `day_boundary_setting`（自当前业务日期起生效）、默认十类 `activity_tag` 及其创建修订、`schedule_setting`（50/10）、`repetition_setting`（1/3/7/14/30）、`snapshot_state`。已存在 `setup_completed_at` 时不重复执行；事务已提交而数据源尚未切换时进程退出，重启后识别为已完成。只有数据源切换且数据库可用后才开放业务 API；初始化不生成快照。
- 位置检查不创建任何文件；读取已有数据库时使用经实测不产生 WAL、SHM 文件且能读到已提交 WAL 内容的只读方式。
- 接入需要升级的已有规划空间：用户确认绑定位置、当前与目标迁移版本；升级前重新检查，期间阻止其他写入；用 `VACUUM INTO` 在规划空间内生成唯一命名的临时备份并做完整性检查，成功后才运行 Flyway（只 `validate` 与 `migrate`，不 `clean`、`repair` 或改写历史）；迁移后做 `integrity_check`、`foreign_key_check` 与结构检查；成功后移除临时备份，移除失败时不把空间标记为可用并报告路径；升级失败时保留恢复文件并报告位置，不覆盖原数据库。这只是迁移保护，不是备份功能。
- 临时备份移除失败（ticket 52 第三轮）：持久化已完成的升级与校验步骤，状态为 `FAILED`（`REMOVE_BACKUP`、`BACKUP_REMOVAL_FAILED`），不开放业务 API，健康检查、`getSetupState` 与 `resumeSetup` 仍可用；页面提示「数据库已升级成功，临时备份尚未清理」，显示备份路径、失败原因与手动处理方法。重试复用 `resumeSetup`：核实数据库版本、完整性与临时备份状态，只继续未完成的清理；用户已手动移除备份时核实后完成接入；异常退出后可恢复该状态，不重复备份或迁移。不提供忽略残留强制进入的入口；只清理本次升级生成、记录在 `planloom-setup.json` 且文件名可可靠识别的临时备份，不删除用户自建的备份文件。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK；`CHECK id = 1` |  |
| `name` | TEXT | 是 |  |  |  |
| `setup_completed_at` | INTEGER |  |  |  | NULL：初始化未完成，可接续 |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |


### `settings`：日界、业务时区与业务日固化

#### `day_boundary_setting`

日界与业务时区的生效历史；不可改写。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `effective_from_date` | TEXT | 是 |  | UNIQUE；`CHECK date(effective_from_date) IS effective_from_date` |  |
| `boundary_time` | TEXT | 是 |  | `CHECK boundary_time GLOB '[0-2][0-9]:[0-5][0-9]' AND boundary_time < '24:00'` |  |
| `zone_id` | TEXT | 是 |  |  | IANA 时区标识 |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |
| `created_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- 触发器 `trg_day_boundary_setting_immutable`：日界配置历史不可改写

#### `business_day`

已固化的业务日区间：首次被草稿、正式计划、执行时段、计划外活动或复习达标引用时固化，之后不可改、不可删；从最早日期起连续无空缺。`published_at` 是历史唯一发布标记。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `business_date` | TEXT | 是 |  | PK；`CHECK date(business_date) IS business_date` |  |
| `start_at` | INTEGER | 是 |  | UNIQUE | 业务日开始时刻，等于前一日的 `end_at` |
| `end_at` | INTEGER | 是 |  | UNIQUE | 按该日适用配置解析的次日日界时刻 |
| `zone_id` | TEXT | 是 |  |  |  |
| `boundary_time` | TEXT | 是 |  |  |  |
| `day_boundary_setting_id` | INTEGER | 是 |  | FK → `day_boundary_setting(id)` |  |
| `published_at` | INTEGER |  |  |  | 历史唯一发布标记，写入后不可清除 |

表级约束、索引与触发器：

- `CHECK (end_at > start_at)`
- 触发器 `trg_business_day_contiguous`：新固化的业务日必须紧接已有区间向前或向后衔接
- 触发器 `trg_business_day_immutable`：已固化区间不可改
- 触发器 `trg_business_day_no_delete`：业务日不可删除
- 触发器 `trg_business_day_publish_once`：发布标记只能写一次（每个业务日期最多发布一次）


### `schedule`：作息、周模板、作息例外、活动标签

> [ADR 0016](../../adr/0016-schedule-base-template.md) 将周模板替换为基础模板与星期覆盖。Flyway V6 从 `schedule_template_slot` 和 `schedule_exception_slot` 删除 `activity_name` 列。以下表格沿用早期设计的周模板表名。

#### `activity_tag`

作息时段与计划项的活动标签；任务类型即任务类标签。默认十类带 `builtin_code`，不可改名、不可删除，可停用；自定义标签持久化 `color_key`，复用十种 `color/label-*` 令牌，默认十类的颜色由 `builtin_code` 决定。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `name` | TEXT | 是 |  |  |  |
| `category` | TEXT | 是 |  | `CHECK category IN ('TASK', 'LIFE')` |  |
| `builtin_code` | TEXT |  |  | UNIQUE | 默认十类的稳定代码；自定义标签为 NULL |
| `color_key` | TEXT |  |  | `CHECK color_key IN ('study', 'review', 'practice', 'work', 'planning', 'meal', 'exercise', 'sleep', 'rest', 'free')` | 自定义标签的颜色令牌键；默认十类由 `builtin_code` 决定，为 NULL |
| `include_in_plan` | INTEGER | 是 | `0` | `CHECK include_in_plan IN (0, 1)` | 生活类标签是否纳入计划与记录 |
| `disabled_at` | INTEGER |  |  |  |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK (include_in_plan = 0 OR category = 'LIFE')`
- `CHECK ((builtin_code IS NOT NULL AND color_key IS NULL) OR (builtin_code IS NULL AND color_key IS NOT NULL AND color_key IN ('study', 'review', 'practice', 'work', 'planning', 'meal', 'exercise', 'sleep', 'rest', 'free')))`：默认十类不存颜色键，自定义标签必须选择一个颜色键
- 索引 `UNIQUE INDEX uq_activity_tag_name_active ON activity_tag (name) WHERE disabled_at IS NULL`
- 触发器 `trg_activity_tag_builtin_delete`：默认标签不可删除
- 触发器 `trg_activity_tag_builtin_name`：默认标签不可改名
- 触发器 `trg_activity_tag_category`：任何标签的分类与内置代码不可改

#### `schedule_setting`

作息全局配置单行：默认专注、休息时长与研究建议开关。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK；`CHECK id = 1` |  |
| `focus_minutes` | INTEGER | 是 |  | `CHECK focus_minutes > 0` |  |
| `rest_minutes` | INTEGER | 是 |  | `CHECK rest_minutes >= 0` |  |
| `research_advice_enabled` | INTEGER | 是 | `0` | `CHECK research_advice_enabled IN (0, 1)` | 允许 AI 参考研究建议 |
| `version` | INTEGER | 是 | `0` |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

#### `week_template_version`

> 已被取代（2026-11-21）：按星期的周模板版本与 `effective_from_date`（次日起生效、生效前可改）由 [ADR 0016](../../adr/0016-schedule-base-template.md) 取代：基础模板 + 星期覆盖，保存即生效，按生效时刻切换；表结构交给 spec。

周模板的一个生效版本；业务日 D 作息未配置 = 不存在 `effective_from_date <= D` 的版本。生效前可改。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `effective_from_date` | TEXT | 是 |  | UNIQUE；`CHECK date(effective_from_date) IS effective_from_date` |  |
| `version` | INTEGER | 是 | `0` |  | 只在生效前可改 |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

#### `week_template_slot`

周模板时段，按开始所在的本地星期与本地时刻定义；`end_time <= start_time` 表示跨过本地午夜。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `template_version_id` | INTEGER | 是 |  | FK → `week_template_version(id)` |  |
| `weekday` | INTEGER | 是 |  | `CHECK weekday BETWEEN 1 AND 7` | ISO：1 = 星期一；时段开始所在的本地日 |
| `start_time` | TEXT | 是 |  | `CHECK start_time GLOB '[0-2][0-9]:[0-5][0-9]' AND start_time < '24:00'` |  |
| `end_time` | TEXT | 是 |  | `CHECK end_time GLOB '[0-2][0-9]:[0-5][0-9]' AND end_time < '24:00'` | end_time <= start_time 表示跨过本地午夜，结束于次日 |
| `activity_tag_id` | INTEGER | 是 |  | FK → `activity_tag(id)` |  |
| `fixed_occupied` | INTEGER | 是 | `0` | `CHECK fixed_occupied IN (0, 1)` |  |

表级约束、索引与触发器：

- `UNIQUE (template_version_id, weekday, start_time)`
- 索引 `INDEX ix_week_template_slot_tag ON week_template_slot (activity_tag_id)`

#### `schedule_exception`

某业务日期整日替换周模板的作息例外；不固化业务日。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `business_date` | TEXT | 是 |  | UNIQUE；`CHECK date(business_date) IS business_date` |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

#### `schedule_exception_slot`

作息例外的时段，按本地日期时刻保存；首段开始、末段结束可锚定到业务日起点、终点（NULL），日界或时区变更时随之伸缩。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `schedule_exception_id` | INTEGER | 是 |  | FK → `schedule_exception(id)` |  |
| `start_local` | TEXT |  |  | `CHECK start_local GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]'` | NULL：业务日起点 |
| `end_local` | TEXT |  |  | `CHECK end_local GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]'` | NULL：业务日终点 |
| `start_offset_minutes` | INTEGER |  |  |  | 仅在夏令时重叠需取较晚偏移时填写；NULL 取较早偏移（ADR 0001） |
| `end_offset_minutes` | INTEGER |  |  |  |  |
| `activity_tag_id` | INTEGER | 是 |  | FK → `activity_tag(id)` |  |
| `fixed_occupied` | INTEGER | 是 | `0` | `CHECK fixed_occupied IN (0, 1)` |  |

表级约束、索引与触发器：

- `CHECK (start_local IS NOT NULL OR start_offset_minutes IS NULL)`
- `CHECK (end_local IS NOT NULL OR end_offset_minutes IS NULL)`
- `CHECK (start_local IS NULL OR end_local IS NULL OR end_local > start_local OR start_offset_minutes IS NOT NULL OR end_offset_minutes IS NOT NULL)`
- 索引 `INDEX ix_schedule_exception_slot_tag ON schedule_exception_slot (activity_tag_id)`
- 索引 `UNIQUE INDEX uq_schedule_exception_slot_end_anchor ON schedule_exception_slot (schedule_exception_id) WHERE end_local IS NULL`
- 索引 `UNIQUE INDEX uq_schedule_exception_slot_start ON schedule_exception_slot (schedule_exception_id, start_local, IFNULL(start_offset_minutes, -100000)) WHERE start_local IS NOT NULL`
- 索引 `UNIQUE INDEX uq_schedule_exception_slot_start_anchor ON schedule_exception_slot (schedule_exception_id) WHERE start_local IS NULL`


### `goal`：目标、阶段、里程碑、成果条件与成果证明

#### `goal`

目标及其属性、状态与归档标记。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `name` | TEXT | 是 |  |  |  |
| `description` | TEXT |  |  |  |  |
| `current_level` | TEXT |  |  |  |  |
| `expected_outcome` | TEXT |  |  |  |  |
| `completion_criteria` | TEXT |  |  |  |  |
| `deadline_date` | TEXT |  |  | `CHECK date(deadline_date) IS deadline_date` |  |
| `resource_limits` | TEXT |  |  |  |  |
| `priority` | TEXT | 是 | `'MEDIUM'` | `CHECK priority IN ('HIGH', 'MEDIUM', 'LOW')` | `HIGH`/`MEDIUM`/`LOW` |
| `status` | TEXT | 是 | `'ACTIVE'` | `CHECK status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED')` |  |
| `archived_at` | INTEGER |  |  |  |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK (archived_at IS NULL OR status IN ('COMPLETED', 'CANCELLED'))`
- 索引 `INDEX ix_goal_status ON goal (status)`

#### `phase`

目标的可选阶段；`skip_confirmed_at` 记录取消并经确认跳过，使其不再阻挡后继。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `goal_id` | INTEGER | 是 |  | FK → `goal(id)` |  |
| `name` | TEXT | 是 |  |  |  |
| `description` | TEXT |  |  |  |  |
| `status` | TEXT | 是 | `'NOT_STARTED'` | `CHECK status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')` |  |
| `completed_at` | INTEGER |  |  |  |  |
| `skip_confirmed_at` | INTEGER |  |  |  | 取消并经确认跳过后，不再阻挡后继 |
| `display_order` | INTEGER | 是 | `0` |  | 展示顺序，不表示先后关系 |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (id, goal_id)`
- `CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL))`
- `CHECK (skip_confirmed_at IS NULL OR status = 'CANCELLED')`
- 索引 `INDEX ix_phase_goal ON phase (goal_id)`

#### `phase_precedence`

同一目标内阶段的直接先后关系；复合外键保证两端属于同一目标，无环由递归 CTE 校验。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `goal_id` | INTEGER | 是 |  | 复合 FK → `phase(id, goal_id)`；复合 FK → `phase(id, goal_id)` |  |
| `predecessor_phase_id` | INTEGER | 是 |  | 复合 FK → `phase(id, goal_id)` |  |
| `successor_phase_id` | INTEGER | 是 |  | 复合 FK → `phase(id, goal_id)` |  |

表级约束、索引与触发器：

- `PRIMARY KEY (predecessor_phase_id, successor_phase_id)`
- `FOREIGN KEY (predecessor_phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE RESTRICT`
- `FOREIGN KEY (successor_phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE RESTRICT`
- `CHECK (predecessor_phase_id <> successor_phase_id)`
- 索引 `INDEX ix_phase_precedence_goal ON phase_precedence (goal_id)`
- 索引 `INDEX ix_phase_precedence_successor ON phase_precedence (successor_phase_id)`

#### `milestone`

直接属于目标、可选归入同目标一个阶段的里程碑。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `goal_id` | INTEGER | 是 |  | 复合 FK → `phase(id, goal_id)`；FK → `goal(id)` |  |
| `phase_id` | INTEGER |  |  | 复合 FK → `phase(id, goal_id)` |  |
| `name` | TEXT | 是 |  |  |  |
| `description` | TEXT |  |  |  |  |
| `expected_date` | TEXT |  |  | `CHECK date(expected_date) IS expected_date` | 预计日期；推后即延期（重大操作） |
| `status` | TEXT | 是 | `'NOT_ACHIEVED'` | `CHECK status IN ('NOT_ACHIEVED', 'PAUSED', 'ACHIEVED', 'CANCELLED')` |  |
| `achieved_at` | INTEGER |  |  |  |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (id, goal_id)`
- `UNIQUE (id, phase_id)`
- `FOREIGN KEY (phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE RESTRICT`
- `CHECK ((status = 'ACHIEVED') = (achieved_at IS NOT NULL))`
- 索引 `INDEX ix_milestone_goal ON milestone (goal_id)`
- 索引 `INDEX ix_milestone_phase ON milestone (phase_id)`

#### `outcome_condition`

里程碑成果条件或阶段退出条件（二选一）；退出条件可引用本阶段里程碑；经重大路线变更移除时设置 `retired_at`。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `milestone_id` | INTEGER |  |  | FK → `milestone(id)` |  |
| `phase_id` | INTEGER |  |  | 复合 FK → `milestone(id, phase_id)`；FK → `phase(id)` | 阶段退出条件 |
| `content` | TEXT | 是 |  |  |  |
| `referenced_milestone_id` | INTEGER |  |  | 复合 FK → `milestone(id, phase_id)` | 退出条件引用本阶段里程碑的达成情况 |
| `display_order` | INTEGER | 是 | `0` |  |  |
| `retired_at` | INTEGER |  |  |  | 经重大路线变更移除；保留以追溯历史验收 |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `FOREIGN KEY (referenced_milestone_id, phase_id) REFERENCES milestone (id, phase_id) ON DELETE RESTRICT`
- `CHECK ((milestone_id IS NULL) <> (phase_id IS NULL))`
- `CHECK (referenced_milestone_id IS NULL OR phase_id IS NOT NULL)`
- 索引 `INDEX ix_outcome_condition_milestone ON outcome_condition (milestone_id)`
- 索引 `INDEX ix_outcome_condition_phase ON outcome_condition (phase_id)`
- 索引 `INDEX ix_outcome_condition_ref_milestone ON outcome_condition (referenced_milestone_id)`

#### `outcome_evidence`

用户为一条成果条件记录的成果证明；撤回设置 `withdrawn_at`，不物理删除；每条成果条件最多一条未撤回的证明，重新记录在同一事务内先撤回旧证明再写入新证明。「是否已撤回」与「当前是否有效」分开：引用任务时，有效性按任务当前是否已完成派生（[契约草案：goal、task、pendingchange 与 decision](../../../.scratch/planloom-clarify/issues/49-contract-goal-task.md) 第一轮 Q13）。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `outcome_condition_id` | INTEGER | 是 |  | FK → `outcome_condition(id)` |  |
| `content` | TEXT | 是 |  |  |  |
| `link_url` | TEXT |  |  |  |  |
| `local_path` | TEXT |  |  |  |  |
| `task_id` | INTEGER |  |  | FK → `task(id)` | 引用已完成任务；有效性按任务当前状态派生 |
| `withdrawn_at` | INTEGER |  |  |  | 用户撤回，留痕 |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- 索引 `INDEX ix_outcome_evidence_condition ON outcome_evidence (outcome_condition_id)`
- 索引 `INDEX ix_outcome_evidence_task ON outcome_evidence (task_id)`
- 索引 `UNIQUE INDEX uq_outcome_evidence_current ON outcome_evidence (outcome_condition_id) WHERE withdrawn_at IS NULL`


### `task`：任务、依赖、任务归属与历史归属

#### `task`

任务及其属性、执行详情、需要复习标记、状态与归档；父子关系用 `parent_id`。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `parent_id` | INTEGER |  |  | FK → `task(id)` |  |
| `name` | TEXT | 是 |  |  |  |
| `description` | TEXT |  |  |  |  |
| `activity_tag_id` | INTEGER |  |  | FK → `activity_tag(id)` | 任务类型 = 任务类活动标签 |
| `priority` | TEXT | 是 | `'MEDIUM'` | `CHECK priority IN ('HIGH', 'MEDIUM', 'LOW')` | `HIGH`/`MEDIUM`/`LOW` |
| `due_date` | TEXT |  |  | `CHECK date(due_date) IS due_date` |  |
| `estimated_minutes` | INTEGER |  |  | `CHECK estimated_minutes IS NULL OR estimated_minutes > 0` |  |
| `completion_criteria` | TEXT |  |  |  |  |
| `execution_scope` | TEXT |  |  |  | 执行详情：范围（复习须完整覆盖） |
| `materials` | TEXT |  |  |  | 执行详情：资料与出处 |
| `steps` | TEXT |  |  |  | 执行详情：步骤 |
| `needs_review` | INTEGER | 是 | `0` | `CHECK needs_review IN (0, 1)` | 需要复习；任务完成后锁定 |
| `status` | TEXT | 是 | `'TODO'` | `CHECK status IN ('TODO', 'PAUSED', 'COMPLETED', 'CANCELLED')` |  |
| `completed_at` | INTEGER |  |  |  |  |
| `completed_business_date` | TEXT |  |  | FK → `business_day(business_date)` | 任务完成确认所属业务日期，复习第一轮基准 |
| `archived_at` | INTEGER |  |  |  |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK (parent_id IS NULL OR parent_id <> id)`
- `CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL))`
- `CHECK ((completed_at IS NULL) = (completed_business_date IS NULL))`
- `CHECK (archived_at IS NULL OR status IN ('COMPLETED', 'CANCELLED'))`
- 索引 `INDEX ix_task_due ON task (due_date)`
- 索引 `INDEX ix_task_parent ON task (parent_id)`
- 索引 `INDEX ix_task_status ON task (status)`
- 索引 `INDEX ix_task_tag ON task (activity_tag_id)`

#### `task_dependency`

任务的直接依赖（`task_id` 依赖 `depends_on_task_id`）；无环、不指向祖先或后代由递归 CTE 校验。`unmet_reason` 是 Goal Planning 经 MCP `update_task` 在该依赖上记录的未满足原因，时刻由服务端生成；依赖条目的变化计入任务版本与任务的 `field_revision(field_name = 'dependencies')`。它只是记录，依赖是否满足始终按前置任务当前状态实时判定，依赖已满足时不作为当前原因展示（[契约草案：goal、task、pendingchange 与 decision](../../../.scratch/planloom-clarify/issues/49-contract-goal-task.md) 第一轮 Q10）。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `task_id` | INTEGER | 是 |  | FK → `task(id)` |  |
| `depends_on_task_id` | INTEGER | 是 |  | FK → `task(id)` |  |
| `unmet_reason` | TEXT |  |  |  | Goal Planning 记录的未满足原因（只由 MCP 写入） |
| `unmet_reason_at` | INTEGER |  |  |  | 记录时刻，由服务端生成 |
| `created_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `PRIMARY KEY (task_id, depends_on_task_id)`
- `CHECK (task_id <> depends_on_task_id)`
- `CHECK ((unmet_reason IS NULL) = (unmet_reason_at IS NULL))`
- 索引 `INDEX ix_task_dependency_depends_on ON task_dependency (depends_on_task_id)`

#### `task_goal_link`

任务当前的目标归属，只允许根任务；同一目标最多一条；阶段、里程碑用复合外键保证属于该目标。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `task_id` | INTEGER | 是 |  | FK → `task(id)` |  |
| `goal_id` | INTEGER | 是 |  | 复合 FK → `milestone(id, goal_id)`；复合 FK → `phase(id, goal_id)`；FK → `goal(id)` |  |
| `phase_id` | INTEGER |  |  | 复合 FK → `phase(id, goal_id)` |  |
| `milestone_id` | INTEGER |  |  | 复合 FK → `milestone(id, goal_id)` |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (task_id, goal_id)`
- `FOREIGN KEY (phase_id, goal_id) REFERENCES phase (id, goal_id) ON DELETE RESTRICT`
- `FOREIGN KEY (milestone_id, goal_id) REFERENCES milestone (id, goal_id) ON DELETE RESTRICT`
- 索引 `INDEX ix_task_goal_link_goal ON task_goal_link (goal_id)`
- 索引 `INDEX ix_task_goal_link_milestone ON task_goal_link (milestone_id)`
- 索引 `INDEX ix_task_goal_link_phase ON task_goal_link (phase_id)`

#### `task_goal_period`

每个任务已解析继承关系后的有效目标归属历史，前闭后开；同一任务与目标的区间互不重叠。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `task_id` | INTEGER | 是 |  | FK → `task(id)` |  |
| `goal_id` | INTEGER | 是 |  | FK → `goal(id)` |  |
| `valid_from_at` | INTEGER | 是 |  |  | 区间开始（含） |
| `valid_to_at` | INTEGER |  |  |  | 区间结束（不含）；NULL 为当前有效 |

表级约束、索引与触发器：

- `CHECK (valid_to_at IS NULL OR valid_to_at > valid_from_at)`
- 索引 `INDEX ix_task_goal_period_goal ON task_goal_period (goal_id)`
- 索引 `INDEX ix_task_goal_period_lookup ON task_goal_period (task_id, valid_from_at)`
- 索引 `UNIQUE INDEX uq_task_goal_period_open ON task_goal_period (task_id, goal_id) WHERE valid_to_at IS NULL`
- 触发器 `trg_task_goal_period_overlap_ins`：同一任务与目标的归属区间不得重叠
- 触发器 `trg_task_goal_period_overlap_upd`：修改后同一任务与目标的归属区间不得重叠

#### `attribution_correction`

经确认的历史归属更正：业务日期区间内「原目标 → 新目标」，按 `confirmed_at` 顺序应用；不可改写。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `task_id` | INTEGER | 是 |  | FK → `task(id)` |  |
| `date_from` | TEXT | 是 |  | `CHECK date(date_from) IS date_from` |  |
| `date_to` | TEXT | 是 |  | `CHECK date(date_to) IS date_to` |  |
| `from_goal_id` | INTEGER | 是 |  | FK → `goal(id)` |  |
| `to_goal_id` | INTEGER |  |  | FK → `goal(id)` | NULL：不归属任何目标 |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |
| `confirmed_at` | INTEGER | 是 |  |  | 应用顺序依据 |

表级约束、索引与触发器：

- `CHECK (date_to >= date_from)`
- `CHECK (to_goal_id IS NULL OR to_goal_id <> from_goal_id)`
- 索引 `INDEX ix_attribution_correction_from ON attribution_correction (from_goal_id)`
- 索引 `INDEX ix_attribution_correction_task ON attribution_correction (task_id, confirmed_at)`
- 索引 `INDEX ix_attribution_correction_to ON attribution_correction (to_goal_id)`
- 触发器 `trg_attribution_correction_immutable`：历史归属更正不可改写

#### `execution_segment_goal`

执行时段按开始时刻从归属历史物化出的所属目标，并已应用更正；统计只读本表。作废时段的行保留（作废可撤销）。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `execution_segment_id` | INTEGER | 是 |  | FK → `execution_segment(id)` |  |
| `goal_id` | INTEGER | 是 |  | FK → `goal(id)` |  |

表级约束、索引与触发器：

- `PRIMARY KEY (execution_segment_id, goal_id)`
- 索引 `INDEX ix_execution_segment_goal_goal ON execution_segment_goal (goal_id)`


### `dayplan`：计划项身份、草稿、草稿修订、正式计划与计划版本

#### `plan_item`

计划项的稳定身份，草稿各修订与正式计划各版本的快照行都引用它；永不删除。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `business_date` | TEXT | 是 |  | FK → `business_day(business_date)` |  |
| `created_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (id, business_date)`
- 索引 `INDEX ix_plan_item_date ON plan_item (business_date)`

#### `draft`

某业务日期的日计划草稿；每个日期最多一份活动草稿、最多一份已发布草稿；过期由业务日期派生，不存储。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `business_date` | TEXT | 是 |  | FK → `business_day(business_date)` |  |
| `status` | TEXT | 是 | `'ACTIVE'` | `CHECK status IN ('ACTIVE', 'PUBLISHED', 'REJECTED')` |  |
| `rejected_reason` | TEXT |  |  |  |  |
| `resolved_at` | INTEGER |  |  |  | 发布或拒绝时刻；活动草稿为 NULL |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (id, business_date)`
- `CHECK ((status = 'ACTIVE') = (resolved_at IS NULL))`
- `CHECK (rejected_reason IS NULL OR status = 'REJECTED')`
- 索引 `UNIQUE INDEX uq_draft_active ON draft (business_date) WHERE status = 'ACTIVE'`
- 索引 `UNIQUE INDEX uq_draft_published ON draft (business_date) WHERE status = 'PUBLISHED'`

#### `draft_revision`

草稿的一次修订（整份快照的表头），含 AI 说明与 AI 写入时的容量快照；不可改、不可删。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `draft_id` | INTEGER | 是 |  | 复合 FK → `draft(id, business_date)` |  |
| `business_date` | TEXT | 是 |  | 复合 FK → `draft(id, business_date)` | 冗余业务日期，用于复合外键保证快照日期一致 |
| `revision_no` | INTEGER | 是 |  | `CHECK revision_no >= 1` |  |
| `ai_summary` | TEXT |  |  |  | AI 文字说明，无则为 NULL；容量数字见 `capacity_*` 列 |
| `capacity_status` | TEXT |  |  | `CHECK capacity_status IN ('CONFIGURED', 'SCHEDULE_NOT_CONFIGURED')` | AI 修订写入时由后端计算的容量快照状态；NULL 表示快照缺失（Web 修订沿用来源 AI 修订） |
| `capacity_allocatable_minutes` | INTEGER |  |  | `CHECK capacity_allocatable_minutes >= 0` | 任务类可分配分钟；作息未配置时为 NULL |
| `capacity_scheduled_minutes` | INTEGER |  |  | `CHECK capacity_scheduled_minutes >= 0` | 已安排分钟；剩余 = 可分配 - 已安排，读取时派生，可为负 |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |
| `created_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (draft_id, revision_no)`
- `UNIQUE (id, business_date)`
- `FOREIGN KEY (draft_id, business_date) REFERENCES draft (id, business_date) ON DELETE RESTRICT`
- `CHECK ((capacity_status IS NULL AND capacity_allocatable_minutes IS NULL AND capacity_scheduled_minutes IS NULL) OR (capacity_status IS 'SCHEDULE_NOT_CONFIGURED' AND capacity_allocatable_minutes IS NULL AND capacity_scheduled_minutes IS NOT NULL) OR (capacity_status IS 'CONFIGURED' AND capacity_allocatable_minutes IS NOT NULL AND capacity_scheduled_minutes IS NOT NULL))`：快照缺失、作息未配置与已配置三种状态互斥
- 触发器 `trg_draft_revision_immutable`：草稿修订表头不可改
- 触发器 `trg_draft_revision_no_delete`：草稿修订不可删

#### `draft_revision_item`

草稿修订中的计划项快照与 AI 安排理由；不可改、不可删。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `draft_revision_id` | INTEGER | 是 |  | 复合 FK → `draft_revision(id, business_date)` |  |
| `plan_item_id` | INTEGER | 是 |  | 复合 FK → `plan_item(id, business_date)` |  |
| `business_date` | TEXT | 是 |  | 复合 FK → `plan_item(id, business_date)`；复合 FK → `draft_revision(id, business_date)` | 与计划项、草稿修订的业务日期一致（复合外键） |
| `kind` | TEXT | 是 |  | `CHECK kind IN ('TASK', 'REVIEW', 'LIFE')` | `TASK`/`REVIEW`/`LIFE` |
| `task_id` | INTEGER |  |  | 复合 FK → `review_sequence(id, task_id)`；FK → `task(id)` |  |
| `review_sequence_id` | INTEGER |  |  | 复合 FK → `review_sequence(id, task_id)` |  |
| `review_round` | INTEGER |  |  | `CHECK review_round BETWEEN 1 AND 5` |  |
| `activity_tag_id` | INTEGER | 是 |  | FK → `activity_tag(id)` |  |
| `start_at` | INTEGER | 是 |  |  |  |
| `end_at` | INTEGER | 是 |  |  |  |
| `ai_reason` | TEXT |  |  |  |  |
| `life_title` | TEXT |  |  |  | 生活计划项的固化名称，只在 `LIFE` 时有值（见 4.4） |

表级约束、索引与触发器：

- `PRIMARY KEY (draft_revision_id, plan_item_id)`
- `FOREIGN KEY (draft_revision_id, business_date) REFERENCES draft_revision (id, business_date) ON DELETE RESTRICT`
- `FOREIGN KEY (plan_item_id, business_date) REFERENCES plan_item (id, business_date) ON DELETE RESTRICT`
- `FOREIGN KEY (review_sequence_id, task_id) REFERENCES review_sequence (id, task_id) ON DELETE RESTRICT`
- `CHECK (end_at > start_at)`
- `CHECK ( (kind = 'TASK' AND task_id IS NOT NULL AND review_sequence_id IS NULL AND review_round IS NULL) OR (kind = 'REVIEW' AND task_id IS NOT NULL AND review_sequence_id IS NOT NULL AND review_round IS NOT NULL) OR (kind = 'LIFE' AND task_id IS NULL AND review_sequence_id IS NULL AND review_round IS NULL) )`
- `CHECK ((kind = 'LIFE' AND life_title IS NOT NULL AND trim(life_title, char(32, 9, 10, 11, 12, 13, 160, 12288)) <> '') OR (kind <> 'LIFE' AND life_title IS NULL))`：生活计划项必须有非空白的固化名称（空白含空格、制表符、换行、回车、垂直制表、换页、不换行空格与全角空格；`trim` 默认只去空格，故显式列出），其他类型为 NULL
- 索引 `INDEX ix_draft_revision_item_plan_item ON draft_revision_item (plan_item_id)`
- 索引 `INDEX ix_draft_revision_item_review ON draft_revision_item (review_sequence_id)`
- 索引 `INDEX ix_draft_revision_item_task ON draft_revision_item (task_id)`
- 触发器 `trg_draft_revision_item_immutable`：草稿快照行不可改
- 触发器 `trg_draft_revision_item_no_delete`：草稿快照行不可删
- 触发器 `trg_draft_revision_item_start_in_day`：快照计划项开始时刻落在所属业务日内（跨午夜按开始日期归属）

#### `draft_revision_unscheduled`

草稿修订中未安排的任务及原因（AI 取舍理由的一部分）。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `draft_revision_id` | INTEGER | 是 |  | FK → `draft_revision(id)` |  |
| `task_id` | INTEGER | 是 |  | FK → `task(id)` |  |
| `reason` | TEXT | 是 |  |  |  |

表级约束、索引与触发器：

- `PRIMARY KEY (draft_revision_id, task_id)`
- 索引 `INDEX ix_draft_revision_unscheduled_task ON draft_revision_unscheduled (task_id)`

#### `day_plan`

某业务日期的正式计划，每个日期唯一；`current_version_no` 指向当前（冻结后即最终）版本，AI 理由经 `published_draft_revision_id` 读取。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `business_date` | TEXT | 是 |  | UNIQUE；复合 FK → `draft_revision(id, business_date)`；FK → `business_day(business_date)` |  |
| `published_draft_revision_id` | INTEGER | 是 |  | UNIQUE；复合 FK → `draft_revision(id, business_date)` |  |
| `current_version_no` | INTEGER | 是 |  | `CHECK current_version_no >= 1` |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `published_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (id, business_date)`
- `FOREIGN KEY (published_draft_revision_id, business_date) REFERENCES draft_revision (id, business_date) ON DELETE RESTRICT`

#### `plan_version`

正式计划的一个计划层版本（表头）；不可改、不可删。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `day_plan_id` | INTEGER | 是 |  | 复合 FK → `day_plan(id, business_date)` |  |
| `business_date` | TEXT | 是 |  | 复合 FK → `day_plan(id, business_date)` | 冗余业务日期，用于复合外键 |
| `version_no` | INTEGER | 是 |  | `CHECK version_no >= 1` |  |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |
| `created_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (day_plan_id, version_no)`
- `UNIQUE (id, business_date)`
- `FOREIGN KEY (day_plan_id, business_date) REFERENCES day_plan (id, business_date) ON DELETE RESTRICT`
- 触发器 `trg_plan_version_immutable`：计划版本表头不可改
- 触发器 `trg_plan_version_no_delete`：计划版本不可删

#### `plan_version_item`

正式计划版本中的计划项快照；不可改、不可删。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `plan_version_id` | INTEGER | 是 |  | 复合 FK → `plan_version(id, business_date)` |  |
| `plan_item_id` | INTEGER | 是 |  | 复合 FK → `plan_item(id, business_date)` |  |
| `business_date` | TEXT | 是 |  | 复合 FK → `plan_item(id, business_date)`；复合 FK → `plan_version(id, business_date)` | 与计划项、计划版本的业务日期一致（复合外键） |
| `kind` | TEXT | 是 |  | `CHECK kind IN ('TASK', 'REVIEW', 'LIFE')` | `TASK`/`REVIEW`/`LIFE` |
| `task_id` | INTEGER |  |  | 复合 FK → `review_sequence(id, task_id)`；FK → `task(id)` |  |
| `review_sequence_id` | INTEGER |  |  | 复合 FK → `review_sequence(id, task_id)` |  |
| `review_round` | INTEGER |  |  | `CHECK review_round BETWEEN 1 AND 5` |  |
| `activity_tag_id` | INTEGER | 是 |  | FK → `activity_tag(id)` |  |
| `start_at` | INTEGER | 是 |  |  |  |
| `end_at` | INTEGER | 是 |  |  |  |
| `life_title` | TEXT |  |  |  | 生活计划项的固化名称，只在 `LIFE` 时有值（见 4.4） |

表级约束、索引与触发器：

- `PRIMARY KEY (plan_version_id, plan_item_id)`
- `FOREIGN KEY (plan_version_id, business_date) REFERENCES plan_version (id, business_date) ON DELETE RESTRICT`
- `FOREIGN KEY (plan_item_id, business_date) REFERENCES plan_item (id, business_date) ON DELETE RESTRICT`
- `FOREIGN KEY (review_sequence_id, task_id) REFERENCES review_sequence (id, task_id) ON DELETE RESTRICT`
- `CHECK (end_at > start_at)`
- `CHECK ( (kind = 'TASK' AND task_id IS NOT NULL AND review_sequence_id IS NULL AND review_round IS NULL) OR (kind = 'REVIEW' AND task_id IS NOT NULL AND review_sequence_id IS NOT NULL AND review_round IS NOT NULL) OR (kind = 'LIFE' AND task_id IS NULL AND review_sequence_id IS NULL AND review_round IS NULL) )`
- `CHECK ((kind = 'LIFE' AND life_title IS NOT NULL AND trim(life_title, char(32, 9, 10, 11, 12, 13, 160, 12288)) <> '') OR (kind <> 'LIFE' AND life_title IS NULL))`：生活计划项必须有非空白的固化名称（空白含空格、制表符、换行、回车、垂直制表、换页、不换行空格与全角空格；`trim` 默认只去空格，故显式列出），其他类型为 NULL
- 索引 `INDEX ix_plan_version_item_plan_item ON plan_version_item (plan_item_id)`
- 索引 `INDEX ix_plan_version_item_review ON plan_version_item (review_sequence_id)`
- 索引 `INDEX ix_plan_version_item_task ON plan_version_item (task_id)`
- 触发器 `trg_plan_version_item_immutable`：版本快照行不可改
- 触发器 `trg_plan_version_item_no_delete`：版本快照行不可删
- 触发器 `trg_plan_version_item_start_in_day`：快照计划项开始时刻落在所属业务日内


### `execution`：计划项执行层、计划外活动、执行时段、快捷反馈、处置意愿

#### `plan_item_execution`

正式计划项的执行层：执行状态、估计进度、执行位置、问题与执行备注，独立版本号，不产生计划版本。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `plan_item_id` | INTEGER | 是 |  | PK；FK → `plan_item(id)` |  |
| `status` | TEXT | 是 | `'NOT_STARTED'` | `CHECK status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'INCOMPLETE')` | 执行状态四态，只由用户改变 |
| `estimated_progress` | INTEGER |  |  | `CHECK estimated_progress BETWEEN 0 AND 100` |  |
| `execution_position` | TEXT |  |  |  |  |
| `issue` | TEXT |  |  |  |  |
| `note` | TEXT |  |  |  |  |
| `note_voided_at` | INTEGER |  |  |  | 执行备注作废时刻 |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK (note_voided_at IS NULL OR note IS NOT NULL)`

#### `unplanned_activity`

计划外活动，可关联一个任务，可标记为复习；作废时连带作废其有效时段。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `business_date` | TEXT | 是 |  | FK → `business_day(business_date)` |  |
| `name` | TEXT | 是 |  |  |  |
| `activity_tag_id` | INTEGER | 是 |  | FK → `activity_tag(id)` |  |
| `task_id` | INTEGER |  |  | 复合 FK → `review_sequence(id, task_id)`；FK → `task(id)` |  |
| `is_review` | INTEGER | 是 | `0` | `CHECK is_review IN (0, 1)` | 标记为复习；须关联任务与复习序列、轮次 |
| `review_sequence_id` | INTEGER |  |  | 复合 FK → `review_sequence(id, task_id)` |  |
| `review_round` | INTEGER |  |  | `CHECK review_round BETWEEN 1 AND 5` |  |
| `estimated_progress` | INTEGER |  |  | `CHECK estimated_progress BETWEEN 0 AND 100` |  |
| `execution_position` | TEXT |  |  |  |  |
| `issue` | TEXT |  |  |  |  |
| `note` | TEXT |  |  |  |  |
| `note_voided_at` | INTEGER |  |  |  | 执行备注作废时刻 |
| `voided_at` | INTEGER |  |  |  |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (id, business_date)`
- `FOREIGN KEY (review_sequence_id, task_id) REFERENCES review_sequence (id, task_id) ON DELETE RESTRICT`
- `CHECK ((is_review = 1) = (review_sequence_id IS NOT NULL))`
- `CHECK ((review_sequence_id IS NULL) = (review_round IS NULL))`
- `CHECK (is_review = 0 OR task_id IS NOT NULL)`
- `CHECK (note_voided_at IS NULL OR note IS NOT NULL)`
- 索引 `INDEX ix_unplanned_activity_date ON unplanned_activity (business_date)`
- 索引 `INDEX ix_unplanned_activity_review ON unplanned_activity (review_sequence_id)`
- 索引 `INDEX ix_unplanned_activity_task ON unplanned_activity (task_id)`

#### `execution_segment`

一次真实执行的开始与结束时刻，属于一个计划项或一条计划外活动；全局不重叠，同时最多一个运行中计时。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `plan_item_id` | INTEGER |  |  | 复合 FK → `plan_item(id, business_date)` |  |
| `unplanned_activity_id` | INTEGER |  |  | 复合 FK → `unplanned_activity(id, business_date)` |  |
| `business_date` | TEXT | 是 |  | 复合 FK → `unplanned_activity(id, business_date)`；复合 FK → `plan_item(id, business_date)`；FK → `business_day(business_date)` | 开始时刻所属业务日期，等于承载记录的业务日期 |
| `started_at` | INTEGER | 是 |  |  |  |
| `ended_at` | INTEGER |  |  |  |  |
| `voided_at` | INTEGER |  |  |  |  |
| `void_source` | TEXT |  |  | `CHECK void_source IN ('SELF', 'ACTIVITY')` | ACTIVITY：随计划外活动作废，恢复活动时一并恢复 |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK ((voided_at IS NULL) = (void_source IS NULL))`
- `CHECK (void_source IS NOT 'ACTIVITY' OR unplanned_activity_id IS NOT NULL)`
- `FOREIGN KEY (plan_item_id, business_date) REFERENCES plan_item (id, business_date) ON DELETE RESTRICT`
- `FOREIGN KEY (unplanned_activity_id, business_date) REFERENCES unplanned_activity (id, business_date) ON DELETE RESTRICT`
- `CHECK ((plan_item_id IS NULL) <> (unplanned_activity_id IS NULL))`
- `CHECK (ended_at IS NULL OR ended_at > started_at)`
- 索引 `INDEX ix_execution_segment_date ON execution_segment (business_date)`
- 索引 `INDEX ix_execution_segment_plan_item ON execution_segment (plan_item_id)`
- 索引 `INDEX ix_execution_segment_started ON execution_segment (started_at)`
- 索引 `INDEX ix_execution_segment_unplanned ON execution_segment (unplanned_activity_id)`
- 索引 `UNIQUE INDEX uq_execution_segment_running ON execution_segment ((ended_at IS NULL)) WHERE ended_at IS NULL AND voided_at IS NULL`
- 触发器 `trg_execution_segment_activity_voided`：所属计划外活动已作废时，时段不能单独恢复
- 触发器 `trg_execution_segment_day_ins`：开始时刻须属于记录的业务日期
- 触发器 `trg_execution_segment_day_upd`：修改开始时刻后仍须属于记录的业务日期
- 触发器 `trg_execution_segment_overlap_ins`：新增有效时段不得与其他有效时段重叠（`SEGMENT_OVERLAP`）
- 触发器 `trg_execution_segment_overlap_upd`：修改、停止计时或撤销作废后不得重叠

#### `quick_feedback`

计划项上的快捷反馈；同类有效记录唯一，「时间不够」与「时间太长」互斥由服务层校验。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `plan_item_id` | INTEGER | 是 |  | FK → `plan_item(id)` |  |
| `kind` | TEXT | 是 |  | `CHECK kind IN ('TIME_SHORT', 'TIME_LONG', 'NOT_NOW')` |  |
| `reasonable_minutes` | INTEGER |  |  | `CHECK reasonable_minutes IS NULL OR reasonable_minutes > 0` | 「时间太长」的合理分钟数 |
| `reconsider_date` | TEXT |  |  | `CHECK date(reconsider_date) IS reconsider_date` | 「暂时不想做」的重新考虑日期 |
| `voided_at` | INTEGER |  |  |  |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK (reasonable_minutes IS NULL OR kind = 'TIME_LONG')`
- `CHECK (reconsider_date IS NULL OR kind = 'NOT_NOW')`
- 索引 `UNIQUE INDEX uq_quick_feedback_active ON quick_feedback (plan_item_id, kind) WHERE voided_at IS NULL`

#### `disposition`

计划项或已关联任务的计划外活动上的处置意愿；普通清除设置 `cleared_at`，有效记录每个承载对象最多一条。并发冲突按承载对象的版本与其 `field_revision(field_name = 'disposition')` 检测，本表 `version` 只用于历次记录（4.5）。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `plan_item_id` | INTEGER |  |  | 复合 FK → `plan_item(id, business_date)` |  |
| `unplanned_activity_id` | INTEGER |  |  | 复合 FK → `unplanned_activity(id, business_date)` |  |
| `business_date` | TEXT | 是 |  | 复合 FK → `unplanned_activity(id, business_date)`；复合 FK → `plan_item(id, business_date)`；FK → `business_day(business_date)` | 承载记录的业务日期，「最近一次」依据 |
| `kind` | TEXT | 是 |  | `CHECK kind IN ('CONTINUE', 'DEFER', 'PAUSE', 'CANCEL')` |  |
| `not_before_date` | TEXT |  |  | `CHECK date(not_before_date) IS not_before_date` | 延期的「不早于」日期 |
| `cleared_at` | INTEGER |  |  |  | 普通清除：保留行与修订历史，不参与「最近一次有效处置意愿」 |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `FOREIGN KEY (plan_item_id, business_date) REFERENCES plan_item (id, business_date) ON DELETE RESTRICT`
- `FOREIGN KEY (unplanned_activity_id, business_date) REFERENCES unplanned_activity (id, business_date) ON DELETE RESTRICT`
- `CHECK ((plan_item_id IS NULL) <> (unplanned_activity_id IS NULL))`
- `CHECK (not_before_date IS NULL OR kind = 'DEFER')`
- 索引 `INDEX ix_disposition_date ON disposition (business_date)`
- 索引 `INDEX ix_disposition_plan_item ON disposition (plan_item_id)`
- 索引 `INDEX ix_disposition_unplanned ON disposition (unplanned_activity_id)`
- 索引 `UNIQUE INDEX uq_disposition_plan_item_active ON disposition (plan_item_id) WHERE plan_item_id IS NOT NULL AND cleared_at IS NULL`
- 索引 `UNIQUE INDEX uq_disposition_unplanned_active ON disposition (unplanned_activity_id) WHERE unplanned_activity_id IS NOT NULL AND cleared_at IS NULL`


### `repetition`：复习默认间隔、复习序列与复习达标

#### `repetition_setting`

全局默认复习间隔（五轮，单位天）单行。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK；`CHECK id = 1` |  |
| `interval_days_1` | INTEGER | 是 | `1` | `CHECK interval_days_1 > 0` |  |
| `interval_days_2` | INTEGER | 是 | `3` | `CHECK interval_days_2 > 0` |  |
| `interval_days_3` | INTEGER | 是 | `7` | `CHECK interval_days_3 > 0` |  |
| `interval_days_4` | INTEGER | 是 | `14` | `CHECK interval_days_4 > 0` |  |
| `interval_days_5` | INTEGER | 是 | `30` | `CHECK interval_days_5 > 0` |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

#### `review_sequence`

一个已完成任务的复习序列；开启时快照默认间隔，未完成轮次可调；每个任务最多一个进行中或已暂停的序列。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `task_id` | INTEGER | 是 |  | FK → `task(id)` |  |
| `status` | TEXT | 是 | `'ACTIVE'` | `CHECK status IN ('ACTIVE', 'PAUSED', 'ENDED', 'VOIDED')` | `ACTIVE`/`PAUSED`/`ENDED`/`VOIDED` |
| `base_business_date` | TEXT | 是 |  | FK → `business_day(business_date)` | 任务完成确认所属业务日期 |
| `interval_days_1` | INTEGER | 是 |  | `CHECK interval_days_1 > 0` | 开启时的默认间隔快照，未完成轮次可调 |
| `interval_days_2` | INTEGER | 是 |  | `CHECK interval_days_2 > 0` |  |
| `interval_days_3` | INTEGER | 是 |  | `CHECK interval_days_3 > 0` |  |
| `interval_days_4` | INTEGER | 是 |  | `CHECK interval_days_4 > 0` |  |
| `interval_days_5` | INTEGER | 是 |  | `CHECK interval_days_5 > 0` |  |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `UNIQUE (id, task_id)`
- 索引 `UNIQUE INDEX uq_review_sequence_live ON review_sequence (task_id) WHERE status IN ('ACTIVE', 'PAUSED')`

#### `review_pass`

一轮复习达标确认，承载于计划项或计划外活动；同一轮最多一条有效记录，撤销保留原行。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `review_sequence_id` | INTEGER | 是 |  | FK → `review_sequence(id)` |  |
| `round_no` | INTEGER | 是 |  | `CHECK round_no BETWEEN 1 AND 5` |  |
| `plan_item_id` | INTEGER |  |  | 复合 FK → `plan_item(id, business_date)` |  |
| `unplanned_activity_id` | INTEGER |  |  | 复合 FK → `unplanned_activity(id, business_date)` |  |
| `completion_business_date` | TEXT | 是 |  | 复合 FK → `unplanned_activity(id, business_date)`；复合 FK → `plan_item(id, business_date)`；FK → `business_day(business_date)` | 等于承载记录的业务日期 |
| `confirmed_at` | INTEGER | 是 |  |  |  |
| `revoked_at` | INTEGER |  |  |  | 撤销时刻；只允许撤销最近一次达标（服务层） |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` | 确认达标的操作 |
| `revoked_operation_id` | INTEGER |  |  | FK → `operation_record(id)` | 撤销达标的操作（[契约草案：stats 与 audit](../../../.scratch/planloom-clarify/issues/51-contract-stats-audit.md) 第二轮 Q17） |

表级约束、索引与触发器：

- `FOREIGN KEY (plan_item_id, completion_business_date) REFERENCES plan_item (id, business_date) ON DELETE RESTRICT`
- `FOREIGN KEY (unplanned_activity_id, completion_business_date) REFERENCES unplanned_activity (id, business_date) ON DELETE RESTRICT`
- `CHECK ((plan_item_id IS NULL) <> (unplanned_activity_id IS NULL))`
- `CHECK (revoked_at IS NULL OR revoked_at >= confirmed_at)`
- `CHECK ((revoked_at IS NULL) = (revoked_operation_id IS NULL))`
- 索引 `INDEX ix_review_pass_sequence ON review_pass (review_sequence_id)`
- 索引 `INDEX ix_review_pass_plan_item ON review_pass (plan_item_id)`
- 索引 `INDEX ix_review_pass_unplanned ON review_pass (unplanned_activity_id)`
- 索引 `UNIQUE INDEX uq_review_pass_active ON review_pass (review_sequence_id, round_no) WHERE revoked_at IS NULL`


### `dayreview`：复盘确认

#### `day_review_confirmation`

某业务日期复盘的一次性确认；不可改、不可删。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `business_date` | TEXT | 是 |  | PK；FK → `business_day(business_date)` |  |
| `confirmed_at` | INTEGER | 是 |  |  |  |
| `operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |

表级约束、索引与触发器：

- 触发器 `trg_day_review_confirmation_immutable`：复盘确认不可改
- 触发器 `trg_day_review_confirmation_no_delete`：复盘确认不可撤销


### `rule`：规则与适用范围

#### `rule`

规则正文、业务日期区间与启停状态；修订进入 `field_revision`。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `body` | TEXT | 是 |  |  |  |
| `date_from` | TEXT |  |  | `CHECK date(date_from) IS date_from` |  |
| `date_to` | TEXT |  |  | `CHECK date(date_to) IS date_to` |  |
| `status` | TEXT | 是 | `'ACTIVE'` | `CHECK status IN ('ACTIVE', 'DISABLED')` |  |
| `disabled_reason` | TEXT |  |  | `CHECK disabled_reason IN ('USER', 'GOAL_SCOPE_EMPTIED')` | `USER` 或 `GOAL_SCOPE_EMPTIED` |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK ((date_from IS NULL) = (date_to IS NULL))`
- `CHECK (date_to IS NULL OR date_to >= date_from)`
- `CHECK ((status = 'DISABLED') = (disabled_reason IS NOT NULL))`
- 索引 `INDEX ix_rule_dates ON rule (date_from, date_to)`

#### `rule_goal`

规则适用范围中的目标集合。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `rule_id` | INTEGER | 是 |  | FK → `rule(id)` |  |
| `goal_id` | INTEGER | 是 |  | FK → `goal(id)` |  |

表级约束、索引与触发器：

- `PRIMARY KEY (rule_id, goal_id)`
- 索引 `INDEX ix_rule_goal_goal ON rule_goal (goal_id)`


### `decision`：决策、关联与依赖

#### `decision`

规划决策：问题、结论与状态（已确认、跳过、待处理）。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `question` | TEXT | 是 |  |  |  |
| `conclusion` | TEXT |  |  |  |  |
| `status` | TEXT | 是 | `'PENDING'` | `CHECK status IN ('CONFIRMED', 'SKIPPED', 'PENDING')` | `CONFIRMED` 只表示规划结论已确认，不是重大操作的真实确认 |
| `version` | INTEGER | 是 | `0` |  |  |
| `created_at` | INTEGER | 是 |  |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK (status <> 'CONFIRMED' OR conclusion IS NOT NULL)`
- 索引 `INDEX ix_decision_status ON decision (status)`

#### `decision_link`

决策关联的业务对象，多态引用，由服务层校验。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `decision_id` | INTEGER | 是 |  | FK → `decision(id)` |  |
| `target_type` | TEXT | 是 |  | `CHECK target_type IN ('GOAL', 'PHASE', 'MILESTONE', 'TASK', 'RULE')` |  |
| `target_id` | INTEGER | 是 |  |  | 多态引用，服务层校验 |

表级约束、索引与触发器：

- `PRIMARY KEY (decision_id, target_type, target_id)`
- 索引 `INDEX ix_decision_link_target ON decision_link (target_type, target_id)`

#### `decision_dependency`

决策之间的直接依赖；无环由递归 CTE 校验。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `decision_id` | INTEGER | 是 |  | FK → `decision(id)` |  |
| `depends_on_decision_id` | INTEGER | 是 |  | FK → `decision(id)` |  |

表级约束、索引与触发器：

- `PRIMARY KEY (decision_id, depends_on_decision_id)`
- `CHECK (decision_id <> depends_on_decision_id)`
- 索引 `INDEX ix_decision_dependency_depends_on ON decision_dependency (depends_on_decision_id)`


### `pendingchange`：待确认变更

#### `pending_change`

AI 经 MCP 提议的重大操作；`payload` 为拟执行变更，`preview` 为服务端生成的确认依据，`bound_versions` 为确认时须重新校验的对象版本。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK |  |
| `target_type` | TEXT | 是 |  | `CHECK target_type IN ('GOAL', 'MILESTONE', 'TASK', 'RULE')` |  |
| `target_id` | INTEGER |  |  |  | 多态引用，服务层校验；只有尚未确认的 `RULE_CREATE` 为 NULL，确认时写入新规则 ID |
| `change_type` | TEXT | 是 |  |  | 每种对应一个 Java `record`，反序列化后做完整校验 |
| `payload` | TEXT | 是 |  |  | 拟执行的结构化变更（JSON） |
| `preview` | TEXT | 是 |  |  | 服务端生成的前后值与关联影响（JSON） |
| `bound_versions` | TEXT | 是 |  |  | {"TYPE:id": version}（JSON） |
| `ai_note` | TEXT |  |  |  | AI 说明，不作为变更事实或授权依据 |
| `status` | TEXT | 是 | `'PENDING'` | `CHECK status IN ('PENDING', 'APPLIED', 'REJECTED', 'INVALIDATED', 'SUPERSEDED')` |  |
| `invalid_reason` | TEXT |  |  |  |  |
| `reject_reason` | TEXT |  |  |  |  |
| `supersedes_id` | INTEGER |  |  | UNIQUE；FK → `pending_change(id)` |  |
| `proposed_operation_id` | INTEGER | 是 |  | FK → `operation_record(id)` |  |
| `resolved_operation_id` | INTEGER |  |  | FK → `operation_record(id)` |  |
| `resolved_at` | INTEGER |  |  |  |  |
| `created_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK ((status = 'PENDING') = (resolved_at IS NULL))`
- `CHECK ((status = 'PENDING') = (resolved_operation_id IS NULL))`
- `CHECK (invalid_reason IS NULL OR status = 'INVALIDATED')`
- `CHECK (reject_reason IS NULL OR status = 'REJECTED')`
- `CHECK (status <> 'INVALIDATED' OR invalid_reason IS NOT NULL)`
- `CHECK (target_id IS NOT NULL OR (change_type = 'RULE_CREATE' AND target_type = 'RULE' AND status <> 'APPLIED'))`
- 索引 `INDEX ix_pending_change_target ON pending_change (target_type, target_id, created_at)`
- 索引 `UNIQUE INDEX uq_pending_change_pending ON pending_change (target_type, target_id) WHERE status = 'PENDING'`


### `snapshot`：HTML 快照设置与最近结果

#### `snapshot_state`

HTML 快照的「包含备注与反馈」开关、最近成功与失败结果，以及快照失效与残留状态单行（[契约草案：setup、settings、snapshot 与 integration](../../../.scratch/planloom-clarify/issues/52-contract-setup-settings.md) 第一轮 Q5–Q7）。快照文件固定为 `<规划空间>/snapshot/planloom-snapshot.html`。

| 列 | 类型 | 非空 | 默认 | 列约束 | 说明 |
|---|---|---|---|---|---|
| `id` | INTEGER | 是 |  | PK；`CHECK id = 1` |  |
| `include_notes` | INTEGER | 是 | `1` | `CHECK include_notes IN (0, 1)` | 快照是否包含备注与反馈 |
| `last_success_at` | INTEGER |  |  |  | 最近一次新快照成功替换的时刻 |
| `last_failure_at` | INTEGER |  |  |  | 最近一次生成失败的时刻 |
| `last_failure_code` | TEXT |  |  | `CHECK last_failure_code IN ('DISK_FULL', 'PERMISSION_DENIED', 'ATOMIC_REPLACE_UNSUPPORTED', 'TIMEOUT', 'IO_ERROR', 'DATA_READ_FAILED')` | 失败原因枚举（取值第二轮确认） |
| `last_failure_detail` | TEXT |  |  |  | 经过安全处理的系统错误文本，不含业务内容、凭据与堆栈 |
| `stale_since_at` | INTEGER |  |  |  | 最早一项尚未解除的失效原因出现的时刻；NULL 表示未失效 |
| `stale_by_deletion` | INTEGER | 是 | `0` | `CHECK stale_by_deletion IN (0, 1)` | 失效原因：永久删除了可能出现在快照中的数据 |
| `stale_by_notes_excluded` | INTEGER | 是 | `0` | `CHECK stale_by_notes_excluded IN (0, 1)` | 失效原因：关闭了「包含备注与反馈」 |
| `invalidation_seq` | INTEGER | 是 | `0` | `CHECK invalidation_seq >= 0` | 每次标记失效加 1；生成开始时读取，只有完成时仍等于该值才能解除失效 |
| `old_file_removed_at` | INTEGER |  |  |  | 失效后生成失败、旧快照已成功移除的时刻（当前没有快照文件） |
| `residue_at` | INTEGER |  |  |  | 失效后生成与移除都失败的时刻（快照残留） |
| `version` | INTEGER | 是 | `0` |  |  |
| `updated_at` | INTEGER | 是 |  |  |  |

表级约束、索引与触发器：

- `CHECK ((last_failure_at IS NULL) = (last_failure_code IS NULL))`
- `CHECK (last_failure_detail IS NULL OR last_failure_code IS NOT NULL)`
- `CHECK ((stale_since_at IS NULL) = (stale_by_deletion = 0 AND stale_by_notes_excluded = 0))`
- `CHECK (old_file_removed_at IS NULL OR stale_since_at IS NOT NULL)`
- `CHECK (residue_at IS NULL OR stale_since_at IS NOT NULL)`
- `CHECK (old_file_removed_at IS NULL OR residue_at IS NULL)`

状态规则（Service 保证）：

1. 标记失效与业务写入同一事务：永久删除可能出现在快照中的数据时置 `stale_by_deletion`，关闭「包含备注与反馈」时置 `stale_by_notes_excluded`；已有失效原因时只追加，不覆盖，`stale_since_at` 保留最早时刻；每次标记 `invalidation_seq` 加 1。
2. 生成在业务事务提交后执行；全部自动与手动入口共用一个串行化的生成流程（第二轮 Q20）：在一致的数据库读快照中取得内容与 `invalidation_seq`，在任何写事务之外生成临时文件。发布在一个短的 `IMMEDIATE` 写事务中完成，以 SQLite 写锁作为与「标记失效」业务事务的互斥，不另设与业务事务交叉持有的锁：读取 `invalidation_seq`，已变化（期间有永久删除、关闭备注等）则放弃并丢弃临时文件、重新读取并生成，不发布旧内容；未变化则在事务内把临时文件原子替换为正式文件（毫秒级重命名，不在写事务中生成 HTML），再以 `WHERE invalidation_seq = :seq` 条件清除失效并写 `last_success_at`，然后提交。替换后、提交前进程退出时失效状态保留，启动时重新处理。串行化生成流程的 JVM 锁只能在进入任何 SQLite 写事务之前获取，避免与业务事务互相等待。手动生成等待正在进行的生成有上限，超时只报告仍在进行，不宣称已停止。
3. 新快照发布成功：同一事务内写 `last_success_at`，清除全部失效原因、`old_file_removed_at` 与 `residue_at`（条件为 `invalidation_seq` 等于生成时读取的值；不满足时不清除，按第 2 条重新生成）。
4. 生成失败：写 `last_failure_*`；存在失效原因时尝试移除旧快照，移除成功写 `old_file_removed_at` 并清空 `residue_at`，移除失败写 `residue_at`；不存在失效原因时保留旧快照。
5. 只依据真实文件操作结果改变状态；进程在生成或移除中途退出时失效原因保留，服务启动时重新处理遗留的失效状态并清理受控的临时文件（临时文件同样可能含敏感内容），不宣称内容安全。文件替换成功而发布事务提交失败时保守保留失效状态，之后重新检查或生成；数据库事务与文件操作不具备跨资源原子性，各中断位置的恢复行为须实测（ticket 52 第三轮）。
6. 发布事务内的原子文件替换是「外部操作不在数据库事务中执行」（`code-structure.md` 第 13 条第 8 项）的唯一明确例外：事务内只做失效序号复核、同目录重命名与状态更新，不生成 HTML，不调用外部进程。

快照刷新触发清单（07 Q11 到 operation 的唯一对照，各模块不重复定义判断规则；ticket 52 第三轮）：

| 07 Q11 | 触发方式 | 标记失效 |
|---|---|---|
| 1 正式计划发布 | `publishDraft` 提交后 | 否 |
| 2 复盘确认（含补做） | `confirmDayReview` 提交后，业务日期在快照窗口内 | 否 |
| 3 永久删除可能出现在快照中的数据 | `deleteExecutionSegment`（累计实际耗时）、`deleteUnplannedActivity`、`deleteQuickFeedback`、`deletePlanItemNote`、`deleteUnplannedActivityNote`、`deleteGoal`（计划项的所属目标）、`deleteTask` 提交后；不受窗口限制 | 是，`stale_by_deletion` |
| 4 用户手动生成 | `generateSnapshot` | 否 |
| 5 已发布正式计划的计划层修改 | `createPlanItem`、`updatePlanItem`、`deletePlanItem` 提交后，可合并 | 否 |
| 6 运行中到达业务日界 | 服务内定时 | 否 |
| 7 服务正常停止前 | 停机钩子 | 否 |
| 8 服务启动成功后 | 启动后，同时处理遗留失效与临时文件 | 否 |
| 9 关闭「包含备注与反馈」 | `updateSnapshotSettings` 提交后 | 是，`stale_by_notes_excluded` |
| 10 日界或业务时区变更实际生效 | 生效日期开始时由服务内定时触发 | 否 |

核对依据：快照内容（07 Q2）只含日期分区、发布与复盘状态、计划项（时段、任务、所属目标、预计时长、执行状态、累计实际耗时、进度自估、备注与反馈）与计划外记录。`deletePhase`、`deleteMilestone` 不改变这些内容或其派生数据（阶段、里程碑不出现在快照中，有任务归属时删除被阻断），不触发；删除作息例外是普通配置删除，作息不在快照中。新增永久删除 operation 时须更新本表。

## 7. 需求覆盖对照表

核对方法：逐条抽取数据库设计 ticket Comments 引用的上游 Q 编号与本 ticket Question 的必须覆盖项，确认每项都有对应行（Comments 中「与本 ticket Q6.2、Q7.2 一致」指本 ticket 第一轮条目，由「13 Q32」「13 Q34」两行覆盖）。「DB Verified」指 DDL 经 Flyway 加载与 `sqlite3` 场景脚本验证；「Service Unverified」指须由 Service 或 Mapper 实现、尚未实现。出处编号指 [数据库设计](../../../.scratch/planloom-clarify/issues/14-database-design.md) 的 Question 与 Comments 所引 ticket 的条目。

| 需求编号/规则 | 对应表 | 数据库约束 | Service/Mapper 规则 | 验证状态 |
|---|---|---|---|---|
| Question：版本号 | 全部可变实体 | `version NOT NULL DEFAULT 0` | `@Version` + `OptimisticLockerInnerInterceptor`；`baseVersion` 与 `field_revision` 取交集判同字段冲突 | 乐观锁 Verified（探针）；冲突检测 Service Unverified |
| Question：幂等键 | `idempotency_record` | 主键 `idempotency_key` | 同事务插入；422；重放与「资源已删除」；30 天清理 | DB Verified；Service Unverified |
| Question：跨午夜计划项按开始日期归属 | `draft_revision_item`、`plan_version_item`、`execution_segment` | 开始时刻落在业务日内的触发器；时段业务日期复合外键 | 由开始时刻计算业务日期 | DB Verified；Service Unverified |
| Question：未记录与零的区分 | `execution_segment`、`plan_item_execution`、`unplanned_activity` | 不存耗时总数；`estimated_progress` 可空 | 聚合返回 NULL，不补 0 | Mapper Unverified（口径 SQL 已验证） |
| Question：历史版本不可追溯覆盖 | 快照表、`operation_record`、`field_revision`、`deletion_record`、`attribution_correction`、`day_boundary_setting`、`business_day` | 不可改、不可删触发器 | 只追加写入 | DB Verified |
| Question：操作来源追溯（F86） | `operation_record`、`field_revision`、`pending_change` | `channel` `CHECK`；只追加 | 渠道由令牌或同源校验判定；每次写入记录来源与字段前后值 | DB Verified；Service Unverified |
| 02 Q3：同字段冲突由发起渠道二选一，后端不持久化待裁决冲突 | `field_revision`、`draft_revision_item`、`operation_record`、各实体 `version` | `version` 非空；修订只追加 | `baseVersion` 与 `field_revision` 取交集；草稿单个计划项按 `plan_item_id` 比较草稿修订快照取交集；`VERSION_CONFLICT` 含当前值、拟写入值、版本与来源；合并后整行仍须校验 | Service Unverified |
| 02 Q12：提议状态 | `pending_change` | `status` `CHECK`；状态与解决信息一致性 `CHECK` | 合法转换；终态不可重新执行 | DB Verified；Service Unverified |
| 02 Q10：绑定目标版本 | `pending_change` | `bound_versions` 非空 | 确认时同事务重新校验，差异转 `INVALIDATED` | Service Unverified |
| 02 Q13：每个主目标对象最多一条 `PENDING` | `pending_change` | 部分唯一索引 | 取代同事务；返回 `PENDING_CHANGE_EXISTS` | DB Verified；Service Unverified |
| 02 Q12、Q16：失效原因、拒绝理由 | `pending_change` | `invalid_reason`、`reject_reason` 与状态一致 | 失效原因不因回滚丢失 | DB Verified；Service Unverified |
| 02 Q10.6：确认渠道与方式 | `pending_change`、`operation_record` | `resolved_operation_id` 外键 | Web 确认记为 Web 操作 | DB Verified；Service Unverified |
| 02 Q5：AI 取舍理由随草稿与正式版本保存 | `draft_revision`、`draft_revision_item`、`draft_revision_unscheduled`、`day_plan` | `published_draft_revision_id` 唯一外键 | 无理由时不编造 | DB Verified；Service Unverified |
| 02 Q8：初始化步骤状态 | `planning_space`、`flyway_schema_history` | 单行 | 按迁移进度与 `setup_completed_at` 接续，不覆盖已有数据 | Service Unverified（动态初始化 Verified，见探针） |
| 03 Q1、Q2：业务日期、IANA 时区、时间信息 | `business_day`、`day_boundary_setting`；各表 `business_date`、`*_at` | 日期格式 `CHECK`；区间 `end_at > start_at` | `java.time` 计算 | DB Verified；Service Unverified |
| 03 Q4–Q6：草稿状态、每日期一份活动草稿、过期派生 | `draft` | `status` `CHECK`；`ACTIVE`、`PUBLISHED` 部分唯一索引 | 过期由日期派生；过期草稿只读 | DB Verified；Service Unverified |
| 03 Q7、Q13：草稿修订历史与稳定计划项标识 | `draft_revision`、`draft_revision_item`、`plan_item` | 快照不可改；复合外键 | 整份替换生成新修订；按 `plan_item_id` 比较差异 | DB Verified；Service Unverified |
| 03 Q5：草稿与首个正式版本的关联 | `day_plan` | `published_draft_revision_id` 唯一 | 发布事务一致 | DB Verified；Service Unverified |
| 03 Q9：计划层版本（字段、前后值、时间、来源）与执行层分离 | `plan_version`、`plan_version_item`、`plan_item_execution` | 版本号唯一；快照不可改；执行层独立版本 | 无变化不建版本；差异由相邻快照得出 | DB Verified；Service Unverified |
| 03 Q10：冻结 | `business_day`、`day_plan` | `end_at` 不可改 | `now >= end_at` 时拒绝计划层修改 | Service Unverified |
| 03 Q11：日界与时区配置生效历史 | `day_boundary_setting`、`business_day` | 不可改写；业务日连续 | 生效日期校验；作息例外重新解析 | DB Verified；Service Unverified |
| 03 Q3：每个业务日期最多发布一次 | `day_plan`、`business_day` | `day_plan.business_date` 唯一；`published_at` 只写一次 | 返回 `PLAN_ALREADY_PUBLISHED` | DB Verified；Service Unverified |
| 04 Q1：计划项四态执行状态 | `plan_item_execution` | `status` `CHECK` | 状态与有效执行事实一致；只由用户改变 | DB Verified；Service Unverified |
| 04 Q15、Q16：执行时段归属、前闭后开、不重叠、同时一个运行中计时 | `execution_segment` | 来源二选一 `CHECK`；复合外键；重叠与日内触发器；运行中部分唯一索引 | 写事务内预检并返回冲突时段 | DB Verified；Service Unverified |
| 04 Q5：实际耗时由执行时段累计，计时由服务端持久化，防重复或并发计时 | `execution_segment` | 不存耗时总数；运行中计时部分唯一索引；`ended_at > started_at` | 开始、停止、补录；未结束时段不自动结束 | DB Verified；Service Unverified |
| 04 Q6、Q7：执行事实修订、作废、永久删除清除历史 | `field_revision`、`deletion_record`、各执行表 `voided_at` | 字段修订只允许整行删除 | 永久删除矩阵与字段级清除 | DB Verified；Service Unverified |
| 04 Q9、Q17：计划外活动可关联一个任务 | `unplanned_activity` | `task_id` 外键 | 计入关联任务与目标投入 | DB Verified；Service Unverified |
| 04 Q22：估计进度、执行位置、问题 | `plan_item_execution`、`unplanned_activity` | `estimated_progress` 0–100 | 不累加；最近有效估计 | DB Verified；Service Unverified |
| 04 Q23：快捷反馈每种最多一条有效记录 | `quick_feedback` | 部分唯一索引；附加字段与类型一致 `CHECK` | 「时间不够」与「时间太长」互斥 | DB Verified；Service Unverified |
| 04 Q24：按计划项保留历史的处置意愿 | `disposition` | 两个部分唯一索引；承载记录复合外键 | `cleared_at` 清除；最近一次按业务日期；须关联任务 | DB Verified；Service Unverified |
| 04 Q10：复盘首次确认时间 | `day_review_confirmation` | 主键 `business_date`；不可改、不可删 | 不可撤销 | DB Verified |
| 04 Q13、Q19、Q20：统计四口径、去重、按开始业务日期 | `execution_segment`、`execution_segment_goal`、`plan_version_item` | 无统计表 | Mapper XML 实时聚合 | 口径 SQL Verified；Mapper Unverified |
| 05 Q3、Q4：四类对象状态枚举与归档 | `goal`、`phase`、`milestone`、`task` | 状态 `CHECK`；状态与时间戳一致；只有完成或取消可归档 | 显式状态转换；完成与达成只在 Web | DB Verified；Service Unverified |
| 05 Q1、Q2：阶段先后、父子、依赖无环，不指向自己、祖先或后代 | `phase_precedence`、`task`、`task_dependency` | 自环 `CHECK`；同目标复合外键 | 递归 CTE（Mapper XML），批量校验完整关系 | CTE SQL Verified；Mapper 与事务 Unverified |
| 05 Q1：里程碑属于目标，可选归入同目标阶段 | `milestone` | 复合外键 `(phase_id, goal_id)` | — | DB Verified |
| 05 Q2：任务归属多对多，每个目标一条，阶段与里程碑一致 | `task_goal_link` | `UNIQUE (task_id, goal_id)`；阶段、里程碑同目标复合外键 | 里程碑已归入阶段时阶段须一致；只有根任务 | DB Verified；Service Unverified |
| 05 Q2：子任务继承根任务归属 | `task_goal_period` | — | 区间按已解析继承关系维护 | Service Unverified |
| 05 Q9、ADR 0002：投入按发生时归属，更正保留审计 | `task_goal_period`、`execution_segment_goal`、`attribution_correction` | 区间不重叠；开放区间唯一；更正不可改 | 物化、按顺序应用更正、持续生效 | DB Verified；Service Unverified |
| 05 Q5、Q13：成果条件与逐条成果证明 | `outcome_condition`、`outcome_evidence` | 条件归属二选一；引用里程碑须属本阶段（复合外键）；每条条件最多一条未撤回证明（部分唯一索引） | 证明有效性与「达成后有修改」派生；只在 Web 写入；重新记录同事务先撤回旧证明 | DB Verified；Service Unverified |
| 02 Q6：依赖的已记录未满足原因 | `task_dependency` | `unmet_reason` 与 `unmet_reason_at` 同为空或同不为空 | 只由 MCP `update_task` 写入，时刻由服务端生成；计入任务版本与 `dependencies` 字段修订；依赖已满足时不作为当前原因展示 | DB Verified；Service Unverified |
| 05 Q12：目标、阶段、里程碑、任务字段修订历史 | `field_revision` | 只追加 | 每次修改写修订 | Service Unverified |
| 05 Q14、Q20：永久删除关联检查与删除同事务 | 第 4.8 节各表 | 外键 `RESTRICT` | 阻断检查、清理与 `deletion_record` | 阻断 DB Verified；Service Unverified |
| 05 Q16：更正按日期区间与原、新目标，不改执行时段 | `attribution_correction` | 日期区间 `CHECK`；原、新目标不同 | 新目标须为当前归属或无 | DB Verified；Service Unverified |
| 05 Q17：取消前驱须保存确认的「跳过」 | `phase` | `skip_confirmed_at` 仅限 `CANCELLED` | 后继进入判定 | DB Verified；Service Unverified |
| 05 Q20：删除目标时内部结构删除与归属解除同事务 | 第 4.8 节 | — | 预览、确认、同事务执行 | Service Unverified |
| 06 Q1、Q14、Q15：周模板、作息例外、未配置、专注与休息、生效历史 | `week_template_version`、`week_template_slot`、`schedule_exception`、`schedule_setting` | 生效日期唯一；时段格式 | 未配置按日期判定；生效前可改 | DB Verified；Service Unverified |
| 06 Q17：周模板默认从下一个业务日生效，可选更晚；作息例外只能编辑今天及未来；保留生效历史 | `week_template_version`、`schedule_exception` | `effective_from_date` 唯一 | 生效日期校验；生效后版本不可改；过去例外只读；生效后重判冲突 | DB Verified；Service Unverified |
| 06 Q3、Q18：时段按本地时刻定义，按业务日切分后连续无重叠无缺口 | 同上 | 本地时刻格式 | 切分与覆盖校验 | Service Unverified |
| 第三轮 Q24：作息例外锚定与日界、时区变更 | `schedule_exception_slot` | 锚定部分唯一索引；锚定端无偏移；非锚定开始唯一 | 解析、覆盖校验与变更预览 | DB Verified；解析算法示意 Verified；Service Unverified |
| 06 Q26：活动标签稳定标识、分类不变、已使用只能停用 | `activity_tag` | 改名、删除、分类触发器；外键阻断 | 新增安排不得用停用标签 | DB Verified；Service Unverified |
| ticket 29 用户决定 4 / ticket 48 Q5：AI 容量快照 | `draft_revision` | `capacity_*` 三态互斥 CHECK；分钟非负；修订不可改 | AI 修订写入事务内计算，不接受 AI 自报；Web 修订沿用来源 AI 修订；剩余派生可为负 | DB Verified；Service Unverified |
| ticket 48 Q4：处置意愿的版本域 | `disposition`、`plan_item_execution`、`unplanned_activity`、`field_revision` | 无新增约束 | 写入、清除、重设时承载对象版本加 1 并写 `field_revision(field_name = 'disposition')` | Service Unverified |
| 06 Q26 / ticket 36：自定义标签颜色持久化 | `activity_tag` | `builtin_code`/`color_key` 互斥；十种颜色键 CHECK | 色板、色带与快照按 `color_key` 渲染 | DB Verified；Service Unverified |
| 06 Q16：生活类标签「纳入计划与记录」与生活计划项 | `activity_tag`、快照表 | `include_in_plan` 仅生活类；`LIFE` 不带任务 | 生活计划项落在同标签作息时段内 | DB Verified；Service Unverified |
| ticket 20 Q2：生活计划项名称固化 | `draft_revision_item`、`plan_version_item` | `life_title` 只在 `LIFE` 时非空且非空白 | 生成、重新生成或更换标签时复制活动标签名，后续版本继承固化标题 | DB Verified；Service Verified |
| 06 Q5、Q26：规则范围（目标集合 × 日期区间），目标删除时移除并在集合变空时停用 | `rule`、`rule_goal` | 日期两端同空 `CHECK`；停用原因一致 | 同事务移除并停用 | DB Verified；Service Unverified |
| 06 Q8、Q30：「需要复习」标记，完成后锁定 | `task` | `needs_review` 0/1 | 完成后锁定 | Service Unverified |
| 06 Q22、Q29：每次完成确认最多一个复习序列，四种状态 | `review_sequence` | 状态 `CHECK`；进行中或暂停部分唯一 | 撤销完成使序列作废 | DB Verified；Service Unverified |
| 06 Q7：复习在原任务的序列内推进，不为每轮新建任务；同一序列最多一个待完成轮次 | `review_sequence`、`review_pass`、快照表 | 进行中或暂停序列部分唯一；有效达标按轮唯一；复习计划项经复合外键关联原任务 | 当前轮次与到期日派生；重复规划不生成重复轮次 | DB Verified；Service Unverified |
| 06 Q10：D1/D3/D7/D14/D30 是相邻两轮之间的间隔 | `repetition_setting`、`review_sequence` | 五个间隔列大于零 | 到期日 = 上一次复习完成日期（第一轮为完成确认日期）+ 对应间隔 | DB Verified；Service Unverified |
| 06 Q11：开启时快照间隔，单序列可调剩余间隔 | `review_sequence`、`repetition_setting` | 间隔大于零 | 只改未完成轮次 | DB Verified；Service Unverified |
| 06 Q19：复习可排程（原任务已完成、序列进行中且已到期、存在有效归属路径，不检查依赖） | `task`、`review_sequence`、`task_goal_link`、`goal`、`phase`、`milestone` | — | Service 派生，不拼接不同归属路径 | Service Unverified |
| 06 Q25、Q29：暂停与恢复复习序列；已结束、已作废不可恢复 | `review_sequence` | `status` `CHECK` | 显式状态转换；恢复后继续当前轮次 | DB Verified；Service Unverified |
| 06 Q20、Q21：达标按轮唯一，可撤销仅限最近一次 | `review_pass` | 有效达标部分唯一 | 只撤销最近一次；轮次顺序 | DB Verified；Service Unverified |
| 06 Q23、Q24、Q27：达标引用承载记录且不悬空；计划外活动复习标记 | `review_pass`、`unplanned_activity` | 承载二选一；复合外键；复习标记与序列、轮次一致 | 撤销达标后才能作废或删除承载记录 | DB Verified；Service Unverified |
| 06 Q9、Q28：复习完成日期取承载记录的业务日期 | `review_pass` | `completion_business_date` 复合外键 | 补确认不早于到期日、不颠倒顺序 | DB Verified；Service Unverified |
| 07 Q5：启动方式不入库 | — | 无表 | 以 macOS 实际配置为准 | 不适用 |
| 07 Q2、Q3：「包含备注与反馈」开关，最近成功与失败 | `snapshot_state` | 单行；失败时间与原因同空 | 生成与残留处理 | DB Verified；Service Unverified |
| 07 Q14：请求渠道由服务端判定 | `operation_record` | `channel` `CHECK` | 依据令牌或同源校验 | Service Unverified |
| 13 Q3、Q15–Q17：MyBatis-Plus + SQLite + Flyway；主键、乐观锁、分页、审计填充对齐；不用逻辑删除 | 全部 | 第 1 节约定 | `BaseMapper`；复杂查询用 XML；分页 `DbType.SQLITE` + `mybatis-plus-jsqlparser` | 组合 Verified（探针）；业务 Mapper Unverified |
| 13 Q23、Q24：entity、Mapper XML、迁移位置；表归属模块与 tag 一致 | 第 2 节 | — | `model/entity/`、`resources/mapper/<模块>/`、`resources/db/migration/` | 模块清单已同步 |
| 13 Q32：递归 CTE 与写入同一 `IMMEDIATE` 事务 | 第 4.9 节 | 自环 `CHECK` | Mapper XML；批量校验完整关系；不重复 `BEGIN` | SQL Verified；事务集成 Unverified |
| 13 Q33、Q36：排程冲突用 `java.time` 与 Service；严格依赖 | 快照表、`task_dependency` | — | 统一校验入口；只有前置已完成才满足 | Service Unverified |
| 13 Q34：状态 `TEXT` + `CHECK` + Service 显式转换 | 各状态表 | `CHECK` | 显式转换方法 | DB Verified；Service Unverified |
| F09：避免循环决策依赖 | `decision_dependency` | 自环 `CHECK` | 递归 CTE | SQL Verified；Mapper Unverified |
| 补记：永久删除前提示自由文本残留，不改写、不阻断 | 第 4.8 节所列文本字段与 `field_revision` | — | Mapper 名称子串匹配（当前名与历史名）；预览列出记录、字段与片段，声明可能遗漏；操作称「删除对象及其关联数据」 | Service Unverified |
| ADR 0001：已固化业务日不追溯修改，夏令时规则 | `business_day` | 不可改、连续触发器 | `ZonedDateTime.of` 解析 | DB Verified；Service Unverified |
| ADR 0005：写事务 `IMMEDIATE`、读池只读、BUSY 驱逐 | 全部 | — | 事务管理器路由；Hikari 驱逐 | Verified（探针与第一轮） |
| ADR 0011：操作记录与字段修订、永久删除清理 | `operation_record`、`field_revision`、`deletion_record` | 只追加；字段修订只能整行删除 | 同事务写入与清理 | DB Verified；Service Unverified |

## 8. 验证状态

**Verified（数据库级）**：

- Flyway `12.4.0` + `sqlite-jdbc` `3.53.4.0` 经探针副本 `/setup` 加载完整 DDL：49 张表、73 个索引、33 个触发器，触发器体完整，`PRAGMA foreign_key_check` 为空，重叠触发器生效。
  2026-11-18 新增的 `draft_revision.capacity_*` 列与 CHECK 已用同一锁定版本重新经 Flyway 加载：49 张表、73 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空，三态 CHECK 拒绝非法组合。
  2026-11-18 [契约草案：goal、task、pendingchange 与 decision](../../../.scratch/planloom-clarify/issues/49-contract-goal-task.md) 第一轮新增的 `task_dependency.unmet_reason*` 与 `uq_outcome_evidence_current`（74 个索引）已在该 ticket 第二轮经 Flyway 重新加载验证。
  [契约草案：schedule、rule 与 repetition](../../../.scratch/planloom-clarify/issues/50-contract-schedule-rule.md) 第一轮把 `pending_change.target_id` 改为可空（只限未确认的 `RULE_CREATE`），已在该 ticket 第二轮经 Flyway 重新加载验证。
  [契约草案：stats 与 audit](../../../.scratch/planloom-clarify/issues/51-contract-stats-audit.md) 第二轮新增的 `deletion_record.owner_entity_*`、`review_pass.revoked_operation_id`、三个索引与第三轮的 `ix_review_pass_sequence` 已用同一锁定版本重新经 Flyway 加载：49 张表、78 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空。
  [契约草案：setup、settings、snapshot 与 integration](../../../.scratch/planloom-clarify/issues/52-contract-setup-settings.md) 改写的 `snapshot_state`（失效原因、`invalidation_seq`、已移除与残留时刻、失败原因枚举）已用同一锁定版本重新经 Flyway 加载：49 张表、78 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空，失效原因与时刻成对、残留与已移除互斥的 CHECK 生效。
- `sqlite3` CLI `3.54.0` 运行 [constraints.sh](../../../.scratch/planloom-clarify/assets/schema-checks/constraints.sh) 的 126 个场景：业务日连续（向前、向后）、只发布一次、区间不可改；作息例外不固化业务日、锚定唯一、单时段全天、锚定端不能带偏移、NULL 偏移的唯一性；活动标签改名、删除、分类与停用；跨目标、跨阶段引用；归属区间不重叠；草稿与快照约束（含生活计划项 `life_title` 的非空白约束）；AI 容量快照三态与不可改；执行时段日期一致、作废来源、活动作废时不能单独恢复、按来源恢复；处置意愿清除后重建；复习达标唯一与日期一致；`PENDING` 唯一；复盘确认不可改；历史表不可改写；快照开始时刻在业务日内；作废时段阻止删除目标；多目标去重与当前版本口径；任务依赖、父子、阶段先后与决策依赖的递归 CTE（含批量形成的环与跨目标的环）；`RULE_CREATE` 未确认时可无目标、确认后必须有目标；依赖未满足原因与记录时刻同为空或同不为空；每条成果条件最多一条未撤回证明、撤回后可重新记录；复习达标撤销必须带撤销操作；删除记录的所属对象成对出现；父任务按 `parent` 前后值查找子任务移入、移出，子任务永久删除后只剩最后父任务的删除记录；快照失效原因可并存、失败原因成对且取值受限、残留须有失效原因且与已移除互斥。
- `sqlite3` CLI 运行 [query-plans.sh](../../../.scratch/planloom-clarify/assets/schema-checks/query-plans.sh)：统计（四项口径、目标分类与筛选、四小时分桶、当前版本计划预计时长、按归属区间的计划预计时长、计划项标签回退、运行中计时）与变更历史（目标复合流分页与总数、当前页修订、归属更正、删除记录所属对象、规则内容版本）的主查询均走索引（`review_pass` 按序列走 `ix_review_pass_sequence`）；`pending_change` 按 `resolved_operation_id` 为全表扫描，按真实数据量再决定是否加索引。空库上的计划不代表数据量下的实际性能。
- `java.time` 执行的作息例外锚定解析示意 [exception-anchor.jsh](../../../.scratch/planloom-clarify/assets/schema-checks/exception-anchor.jsh)：只改时区、日界提前与推后通过；首段、末段无效与越界被检出；内部缺口、重叠、锚定位置错误、无效显式偏移被检出；单时段全天在改日界与时区后通过；夏令时开始日（23 小时，内部时刻落在 Gap）与结束日（25 小时，重复时刻用显式偏移区分）通过。这是算法示意，不是 Service 实现。
- 第一轮：雪花 ID 存取、`Instant`/`LocalDate`/`LocalTime` 往返、空 `@Transactional` 即持有写锁、各数据源外键开启、约束违例经 Spring + MyBatis 后的异常形态。

**Unverified（由实现切片验证）**：

- 全部 Service 与 Mapper 逻辑：业务日固化与生效日期校验、作息例外解析与变更预览、归属区间维护与物化、更正应用、同字段冲突、幂等重放、待确认变更重新校验、永久删除矩阵与 `field_revision` 清理、作废与恢复、统计查询、排程冲突、状态转换。
- 递归 CTE 经 MyBatis XML 在 Spring `IMMEDIATE` 写事务中执行：校验与写入在同一事务与同一连接、无重复 `BEGIN`、并发写入无法绕过、批量变更成环时整体回滚。
- 触发器与部分唯一索引违例在业务代码中的错误映射（第一轮只验证了代表性异常形态）。
- 永久删除前的自由文本残留匹配与预览。
- 服务停止期间时钟回拨导致的雪花 ID 碰撞（理论情形）。
