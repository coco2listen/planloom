# 修订历史用「操作记录 + 字段修订」两张通用表，日计划用整份快照

Planloom 要为目标、阶段、里程碑、任务、规则与执行事实保留字段级修订历史（变更字段、前后值、时间与来源，F15、F86、[执行记录与复盘口径](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/04-execution-and-review.md) Q6），也要用修订历史追溯每次操作（F85），又要在永久删除后不残留被删内容（04 Q7.4），且原文要求「不建设独立审计系统」。决定：每次逻辑写入在 `operation_record` 记一行只含元数据的操作记录（渠道 `WEB`/`MCP`/`SYSTEM` 由服务端依据 MCP 令牌或 Web 同源校验判定；MCP 客户端自报名称只作标签，不作为可信身份；操作类型；时间）；与待确认变更的关联由 `pending_change.proposed_operation_id`、`resolved_operation_id` 表达，避免两表循环外键。实体创建及之后每个业务字段的每次变化，都在 `field_revision` 记一行（`operation_id`、`entity_type`、`entity_id`、变化后的实体版本、字段名、前值、后值，前后值为 JSON 文本）：创建时为每个需要审计的非空初始业务字段写一行，`entity_version = 0`、`old_value = NULL`，与实体初始版本号 0 一致。按 `entity_type + entity_id` 多态引用实体，不建外键。数据库内部字段（`version`、`created_at`、`updated_at` 等）不记录，密码、令牌等凭据不进入修订历史。正式计划版本是整份日计划的快照，另建快照表，不写入 `field_revision`。决策细节见 [数据库设计](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/14-database-design.md) 第一轮 Q3、Q4 与第三轮 Q14、Q23；表结构见 [数据库结构](../design/database/schema.md) 第 4.6、4.8 节。

## Consequences

- 普通编辑仅应用明确提交的字段，在写事务内以当前状态校验并记录实际差异。不同字段可各自生效，同一普通字段以最后一次成功写入为准。仅在受保护的操作契约要求时检查版本或用字段修订判断冲突，例如任务父子关系、依赖或成果条件的整组替换。里程碑延期以当前预计日期判定，批准时重新核对提议及其前置条件。字段修订和操作记录与业务写入同事务提交。
- 成功写入的 `Operation-Id` 标识相应审计记录，可与计划版本或领域历史关联。正文提供此操作的业务结果。写入结果不明时，按当前状态与历史事实核实。当前状态一致只能确认目的已达成。需要继续写入时，经用户明确授权后按最新状态独立提交。 [写入结果的业务读回](../engineering/write-recovery.md)
- 多态引用没有外键保护：引用完整性由写入服务保证。永久删除实体时，同一事务内删除该实体的全部 `field_revision` 行，并写一行不含内容的 `deletion_record`（`field_name` 为 NULL）；只永久删除某个字段的内容（如执行备注）时，按字段名删除该字段的修订行，`deletion_record.field_name` 记该字段名。`operation_record` 不含业务内容，保留。
- 系统生成的 JSON（`field_revision` 中的关联字段、`pending_change` 的 `payload` 与 `preview`）引用其他实体时只存标识，名称等内容在读取时解析；被引用实体永久删除后只剩标识，读取时显示为已删除。用户或 AI 填写的自由文本（如决策正文、AI 安排理由）不自动改写或清理；永久删除时允许按被删对象的名称（当前名与历史名）做有限的子串匹配，在删除预览中列出残留位置并提示风险，说明匹配可能遗漏、未发现匹配不代表没有残留，提示不阻断删除（见 [数据库结构](../design/database/schema.md) 第 4.8 节）。
- 应用层永久删除只保证应用可访问的数据不再含被删内容，不代表 SQLite 文件空闲页、WAL 或外部副本中的历史字节已被物理擦除。
- 快照表中引用被永久删除内容的行同样须在同一事务中清除或阻止删除；能被快照引用的对象（如任务）按既定阻断规则拒绝永久删除，因此快照不会残留应删除的内容。
- 前后值存 JSON 文本，不能按字段值建索引查询；历史只用于展示、冲突判定与追溯，不承担业务查询。
- 新增可修订实体只需约定 `entity_type` 取值，不新增历史表。

## Considered Options

- 每个实体一张整行快照历史表（约 15 张）：有类型、可建外键，但差异须逐行比较，冲突检测要逐表实现，永久删除要逐表清理。
- 事件溯源：与「不建设独立审计系统」和 MyBatis-Plus 的常规 CRUD 方式不符。
