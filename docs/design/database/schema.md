# Planloom 数据库结构

Planloom 业务数据库使用 SQLite，源码运行固定打开 `~/Planloom/planloom.db`。[V30 Flyway 迁移](../../../server/src/main/resources/db/migration/V30__simplify_business_schema.sql) 简化业务结构，[V31 Flyway 迁移](../../../server/src/main/resources/db/migration/V31__goal_precedence.sql) 新增目标先后关系表，目前共 29 张业务表。Flyway 独立维护 `flyway_schema_history`。结构来源见 [架构简化 #87](https://github.com/coco2listen/planloom/issues/87) 和 [终态 Schema #93](https://github.com/coco2listen/planloom/issues/93)。

## 初始化、升级与回退

空库依次执行已发布的迁移，由启动初始化补齐默认全局配置、日界及预置标签。`global_setting.setup_completed_at` 记录初始配置完成时刻。已有库沿用原标记，历史迁移脚本及 Flyway 校验值保留。运行时使用 WAL，所有连接启用 `foreign_keys`。

应用启动在迁移现有数据库前创建升级备份。V30 在一个 Flyway 事务内暂存源数据，按外键依赖顺序删除旧表并建立终态各表，回填后执行 `foreign_key_check` 及关键事实数量核对。迁移失败时数据库及 Flyway 版本一起回滚。V31 新增空的目标先后关系表与后继索引，保留 V30 的业务数据。需要回退时，先另存当前数据库及迁移后写入，再使用对应的升级前备份恢复。

## 字段约定

有独立身份的表使用 `INTEGER PRIMARY KEY`。服务生成的实体 ID 使用 MyBatis-Plus `ASSIGN_ID`。日期使用 `YYYY-MM-DD` 文本，瞬时值使用 UTC 毫秒整数，本地时刻使用 `HH:MM`，带本地日期的作息例外锚点使用 `YYYY-MM-DDTHH:MM`。可空日期字段用 `date(column) IS column` 允许空值，布尔字段在数据库保存为 `0` 或 `1`。以下清单中普通实体字段均按迁移中同名定义处理。

## 设置与作息

| 表 | 字段与约束 |
| --- | --- |
| `global_setting` | `id` 固定为 1，`setup_completed_at` 可空。默认 `focus_minutes` 为 50，`rest_minutes` 为 10，`research_advice_enabled` 为 0，`interval_days_1` 至 `interval_days_5` 依次为 1、3、7、14、30，另有 `updated_at`。专注时长及复习间隔为正，休息时长可为 0。 |
| `day_boundary_setting` | `id`、唯一 `effective_from_date`、`boundary_time`、`zone_id`、`created_at`。配置从指定业务日生效。 |
| `business_day` | `business_date` 为主键。`start_at`、`end_at` 各自唯一，结束晚于开始。`zone_id`、`boundary_time` 和 `day_boundary_setting_id` 固化历史日界，配置受 `RESTRICT` 保护。`published_at` 可空，有值即已创建正式计划，含空计划。数据库保护业务日连续插入及一次性发布时间。日界调整由 Service 保留今天及以前的既有时段。 |
| `activity_tag` | `id`、`name`、`category`（`TASK`、`LIFE`）、`builtin_code`、`color_key`、`include_in_plan`、`disabled_at`、`created_at`、`updated_at`。启用标签名称唯一。预置代码唯一，允许 `STUDY`、`REVIEW`、`MEAL`、`EXERCISE`、`SLEEP`、`REST`、`FREE`；自定义标签使用颜色令牌。仅生活标签可加入计划。预置标签名称、预置代码与类别受保护。 |
| `schedule_template_slot` | `id`、唯一 `start_time`、`end_time`、`activity_tag_id`（`RESTRICT`）、`fixed_occupied`。每行表示基础模板的一段时段。 |
| `schedule_exception` | `id`、唯一 `business_date`、`created_at`、`updated_at`。每个日期最多一条例外。 |
| `schedule_exception_slot` | `id`、`schedule_exception_id`（`CASCADE`）、`start_local`、`end_local`、`start_offset_minutes`、`end_offset_minutes`、`activity_tag_id`（`RESTRICT`）、`fixed_occupied`。起点和终点可各用一次空锚点表示业务日边界。具体起点和偏移的组合在例外内唯一，空锚点没有偏移。 |

从 V29 合并作息与复习偏好。基础模板使用最近一份尚未被取代的基础模板内容，例外保留未删除的日期及其当前时段。停用的自定义标签保留。旧工作、规划、实践三个预置标签在旧记录仍引用时保留原 ID、名称与颜色并转换为自定义标签，其他旧预置标签由初始化保证存在。

## 目标、阶段与任务

| 表 | 字段与约束 |
| --- | --- |
| `goal` | `id`、`name`、`description`、`current_level`、`expected_outcome`、`completion_criteria`、`deadline_date`、`resource_limits`、`priority`、`status`、`archived_at`、`nature`、`progress_note`、`recent_focus`、`created_at`、`updated_at`。`status` 记录人工状态 `ACTIVE`、`PAUSED`、`CANCELLED`。 |
| `phase` | `id`、`goal_id`（`CASCADE`）、`name`、`description`、`expected_date`、`status`、`display_order`、`created_at`、`updated_at`。`status` 记录人工状态 `NOT_STARTED`、`IN_PROGRESS`、`CANCELLED`。`(id, goal_id)` 唯一供阶段先后关系校验。 |
| `goal_precedence` | `predecessor_goal_id` 与 `successor_goal_id` 组成主键，禁止自连，目标删除时级联清理关联。后继列有独立索引。 |
| `phase_precedence` | `goal_id`、`predecessor_phase_id`、`successor_phase_id`。前后两阶段组成主键，复合外键确保两阶段同属一个目标，阶段删除时级联清理关联，禁止自连。 |
| `task` | `id`、`parent_id`（`RESTRICT`）、`phase_id`（`RESTRICT`）、`name`、`description`、`activity_tag_id`（`RESTRICT`）、`priority`、`due_date`、`estimated_minutes`、`completion_criteria`、`execution_scope`、`materials`、`steps`、`needs_review`、`status`、`completed_business_date`（`RESTRICT`）、`archived_at`、`waiting_for`、`created_at`、`updated_at`。父任务及阶段可空，父任务不能指向自身。完成状态和完成业务日期同时存在。 |
| `task_dependency` | `(task_id, depends_on_task_id)` 为主键，两端删除均级联，禁止自连。`unmet_reason` 和 `unmet_reason_at` 同时存在或同时为空，另有 `created_at`。 |
| `task_note` | `(task_id, stage_name, kind)` 为主键，任务删除时级联。`kind` 支持 `FACT`、`EXPERIENCE`，另有 `content`、`updated_at`。 |
| `item_collection` | `id`、`name`、`created_at`。 |
| `collection_item` | `id`、`collection_id`（`CASCADE`）、`title`、`content`、`created_at`、`updated_at`。有处理事实的条目受记录外键保护。 |
| `task_item_collection` | `id`、`task_id`、`collection_id`，任务和集合组合唯一，两端删除均级联。 |
| `item_processing_record` | `id`、`item_id`（`RESTRICT`）、`task_id`（`SET NULL`）、`task_name`、`business_date`、`result`、`recorded_at`。失去任务引用时必须有保底任务名。通过条目查询所属集合。 |

任务的当前目标经 `task.phase_id → phase.goal_id` 确定。旧任务的归属优先使用自身连接，其次将原根任务归属物化至后代。在可用连接中优先采用带阶段的连接，兼容原里程碑所属阶段。多个带阶段的连接按 `created_at`、`id` 降序选最近一条。仅有目标时采用最近建立的目标连接，每个目标按需建立专用「未分阶段」，分配从低位空闲正整数中选取的迁移 ID。无有效目标连接的任务仍可独立存在。

关联统计按当前归属重算。保留任务实际完成业务日期。目标和阶段旧完成状态改由下属数据动态计算，旧完成状态分别转入可计算的 `ACTIVE`、`IN_PROGRESS`。迁移将未取消的旧里程碑名称和描述汇入所属阶段描述，并取最晚预计日期。只归属目标的里程碑汇入该目标的「未分阶段」，按需生成该阶段并与同目标的迁移任务共用。已软删除的目标和任务作为已删除处理，任务历史载体保留事实及可读名称。

## 计划、执行与复习

| 表 | 字段与约束 |
| --- | --- |
| `plan_item` | `id`、`business_date`（`RESTRICT`）、`kind`、`task_id`（`SET NULL`）、`task_name`、`review_sequence_id`（`RESTRICT`）、`review_round`、`activity_tag_id`（`RESTRICT`）、`start_at`、`end_at`、`life_title`、`ai_reason`、`work_intent`、`time_range_locked`、`status`、`estimated_progress`、`execution_position`、`issue`、`note`、共用处置和反馈列、`created_at`、`updated_at`。复习项须有序列与正整数轮次，生活项须有非空标题，任务及复习项解除任务引用时须有保底名，计划结束晚于开始。 |
| `unplanned_activity` | `id`、`business_date`（`RESTRICT`）、`name`、`activity_tag_id`（`RESTRICT`）、`task_id`（`SET NULL`）、`task_name`、`review_sequence_id`（`RESTRICT`）、`review_round`、`estimated_progress`、`execution_position`、`issue`、`note`、`schedule_start_at`、`schedule_end_at`、`execution_result`、`voided_at`、共用处置和反馈列、`created_at`、`updated_at`。作息卡记录按日期、标签和原定时段唯一，复习序列与正整数轮次同时存在或同时为空。 |
| `execution_segment` | `id`、`plan_item_id` 和 `unplanned_activity_id` 二选一（均为 `RESTRICT`）、`business_date`（`RESTRICT`）、`started_at`、`ended_at`、`voided_at`、`void_source`、`timer_paused`、`timer_deadline_at`、`timer_stopped_at`、`created_at`、`updated_at`。实际开始时间确定业务日期，计划项或作息卡允许与执行日期不同。部分唯一索引限制全库最多一个未结束且未作废的时段。 |
| `review_sequence` | `id`、`task_id`（`SET NULL`）、`task_name`、`status`、`base_business_date`、`interval_days`（JSON 数组，至少 5 轮）、`learning_topic`、`learning_content`、`created_at`、`updated_at`。失去任务引用时必须有保底任务名。按任务分别约束已登记的整项学习及具名主题唯一。 |
| `review_pass` | `id`、`sequence_id`（`RESTRICT`）、`round_no`、`plan_item_id` 和 `unplanned_activity_id` 二选一（均为 `RESTRICT`）、`actual_completion_business_date`（`RESTRICT`）、`batch_id`、`confirmed_at`。`(sequence_id, round_no)` 唯一且轮次为正整数；同批记录共用 `batch_id`。承载日期经计划项或计划外活动查询。 |
| `day_note` | `(business_date, kind)` 为主键，备注类型为 `FACT`、`DATE_REQUIREMENT`、`EXPERIENCE`，另有 `content`、`updated_at`。允许为尚无计划的日期记录备注。 |

计划项和计划外活动共用 `disposition_kind`、`not_before_date`、`time_short`、`time_long`、`reasonable_minutes`、`not_now`、`reconsider_date`、`notice_used`。仅 `DEFER` 能设置最早重排日期。两项时长反馈互斥。仅 `time_long` 能设置合理时长，仅 `not_now` 能设置重新考虑日期。通知发送资格通过同一行的 `notice_used` 原子抢占。

V30 使用每个业务日最终版本的安排，保留已有有效执行或达标事实的载体和空正式计划。执行状态、已锁定时间、有效备注、进度、问题、处置、反馈和通知去重状态并入载体。旧库若同时存在两种有效时长反馈，按最近更新时间、再按 ID 取一条。时段的实际日期、起止时间和运行状态沿用原记录。作废属于执行事实的有效性标记，数据库仍保存相关状态；旧已移出计划且只剩作废执行记录的计划项在升级时清除。

复习以已记录的学习日期为起算日，未记录学习日期时使用原起算日。人工结束和旧已作废状态沿用，旧自然结束按现有轮次及达标记录重新计算。续用旧有效达标记录的确认操作 ID 作为迁移批次 ID。已有实际复习日期直接保存，旧库仅有载体日期的达标则以载体日期补齐。撤销使用批次物理删除达标记录，真实执行时段由执行模块独立维护。

## 规则与决策

| 表 | 字段与约束 |
| --- | --- |
| `rule` | `id`、`body`、`date_from`、`date_to`、`status`、`disabled_reason`、`created_at`、`updated_at`。有效期首尾同时设置且有序。停用规则保存停用原因，按当前业务日推导过期。 |
| `rule_goal` | `(rule_id, goal_id)` 为主键，两端删除均级联。如果最后一个适用目标被移除，业务事务将规则标为 `GOAL_SCOPE_EMPTIED`，避免范围扩大。V30 为旧软删除目标应用同样处理。 |
| `decision` | `id`、`question`、`conclusion`、`status`、`created_at`、`updated_at`。确认状态须有结论。 |
| `decision_link` | `(decision_id, target_type, target_id)` 为主键，决策端级联。保留目标、阶段、任务、规则类型；被引用对象由 Service 校验引用并在删除时清理。 |
| `decision_dependency` | `(decision_id, depends_on_decision_id)` 为主键，两端删除均级联，禁止自连。 |

## 约束与主要查询

任务物理删除前，同一写事务内向计划项、计划外活动、复习序列和条目处理记录回填保底任务名，再由 `SET NULL` 解除引用。阶段对所属任务保留 `RESTRICT`。阶段先后、任务父子和依赖、决策依赖的候选图校验由对应 Service 在写事务内执行。业务日连续插入、实际时间归属和单计时器由数据库约束保护。时段重叠检查由执行 Service 负责。

| 查询 | 索引 |
| --- | --- |
| 按日期列出正式计划项并按原定开始时间排序 | `ix_plan_item_date_start` |
| 查找指定实际开始区间内的有效执行时段 | `ix_execution_segment_active_start` |
| 按业务日期生成执行汇总，或按载体追溯各次时段 | `ix_execution_segment_date`、`ix_execution_segment_plan_item`、`ix_execution_segment_unplanned` |
| 按当前目标及阶段聚合任务事实 | `ix_phase_goal`、`ix_task_phase` |
| 按实际达标日期汇总复习，或按批次撤销 | `ix_review_pass_actual_completion_date`、`ix_review_pass_batch` |
| 按条目查询处理事实并按最近处理时间排序 | `ix_item_processing_record_item` |

迁移回归测试通过 `EXPLAIN QUERY PLAN` 校验计划项排序查询、有效时段范围查询、目标归属关联查询和达标批次查询。
