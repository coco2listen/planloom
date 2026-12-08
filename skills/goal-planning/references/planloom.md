# Planloom 操作规则

## 连接与读取

先用 `get_health` 检查服务。缺少 MCP 时提示在客户端配置当前项目的 Planloom MCP。服务未启动时提示从源码启动。读取失败时说明实际错误与受影响的判断，继续能独立完成的工作。

- 用 `list_goals`、`get_goal_detail` 定位目标、阶段及进度，用 `list_tasks`、`get_task_detail` 读取工作范围、父子关系、依赖和当前归属。对象重名时结合阶段和目标定位。工具使用读到的字符串 ID。
- 用 `get_business_day_settings` 确定业务日期，按日期和目标用 `list_rules` 读适用规则，按对象用 `list_decisions` 读已有决定。规则冲突需用户裁决时给出原文与影响。
- 核对实际进展时，用目标或任务详情、`list_task_notes`、`get_day_notes`、`search_task_execution_facts` 查事实。投入用 `get_stats` 或 `get_day_review`，区分计划预计、计划内外实际与无有效记录。目标和阶段的投入按任务当前归属计算。

- 涉及目标先后时，从目标列表和详情读取 `predecessorGoalIds`、`successorGoalIds` 与 `unmetPredecessorGoals`。详情头部另有 `predecessorGoals`、`successorGoals`。用 `dependencyLocked` 看目标汇总，用 `dependencyBlockers`、阶段的 `unmetPredecessorGoals` / `unmetPredecessorPhases` 及任务详情追查具体来源。前置列表是直接连边，未满足列表可包含更早的祖先。目标汇总也可能因全部待办任务受阻而锁定。

## 创建前查重

1. 按所属及相关目标的 `goalIds` 调用 `list_tasks`，带 `includeScope: true`。已完成、取消或归档的同类工作可能影响判断时，用 `status: ["ALL"]`、`includeArchived: true` 扩大范围。可用名称搜索独立任务，范围重叠时读详情和有关实际记录。
2. 比较已有任务与本批候选的目的、范围和预期结果。同一交付沿用原任务 ID，同一任务只属于一个阶段，移动前需要用户确认。共用资料但交付不同的事项独立建立。仍有实质歧义时说明差异，请用户决定。
3. 提交前为每项候选确定复用、独立创建或待决定。查重改变用户已授权的内容时，请用户确认受影响的范围。

## 提交

按授权范围和依赖顺序提交。更新时只发送要改的字段，可清空的值用 `null`。重大改动先在对话中确认对象、内容和影响，确认后直接调用业务工具。使用成功返回的业务 ID 推进依赖步骤。遇到失败时报告实际错误及影响，继续独立且已获授权的事项。

- **新目标。** `create_goal` 可以只建目标，也可以一次保存目标、阶段和任务。整组提交中给每个阶段和任务唯一 `clientRef`。用 `predecessorRefs` 关联前置阶段，每项任务用 `phaseRef` 指定所属阶段；子任务另传 `parentRef` 或已知 `parentTaskId`。任务依赖用 `taskRef` 或 `taskId`，写明实际阻塞原因。从响应的 `goal.goal.goalId` 和 `idMappings` 取得实际 ID。
- **目标先后。** 在后续目标上维护关系。用 `create_goal` 的 `predecessorGoalIds` 指定已存在前置目标的字符串 ID。同批创建时先保存前置目标并取得真实 ID，再保存后续目标。给既有后续目标加边、移除或替换时，用 `update_goal({goalId,predecessorGoalIds})` 发送已确认的完整列表。省略保持原值，`[]` 清空。提交前核对当前列表，保留授权范围内仍有效的边。
- **读回目标先后。** 对受影响两端调用 `get_goal_detail`，核对后续目标的 `goal.predecessorGoalIds`、前置目标的 `goal.successorGoalIds` 及当前实际锁因。多个目标分别报告已核实的关系与失败或待核实项。结果未知时先读回事实，避免自动重发。
- **既有目标和任务。** 用 `update_goal`、`update_phase`、`update_task` 修改字段。用 `create_phase` 增加阶段，`create_task` 用 `phaseId` 指定唯一阶段，子任务另设 `parentTaskId`。独立任务可省略 `phaseId`。已确认的阶段归属变更用 `update_task` 提交 `phaseId`。
- **路线操作。** 用 `change_goal_route` 原子提交已确认的关联编辑。合并任务时修订继续项并明确取消其余任务，拆分时修订原范围并新增独立工作。用 `switch_phase` 启动用户选择的阶段。目标与阶段完成状态由下属进度推导，任务完成由用户在任务详情确认。
- **规则、决定和备注。** 获得具体授权后保存。重大规则及决定先确认内容、适用日期和对象。备注续写先读现有文本，保留用户还需要的内容，再用 `update_task_note` 或 `update_day_note` 保存。
