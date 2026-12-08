---
name: plan-tomorrow
description: 在 Planloom 中选择事项、预览或保存业务日计划，或调整已有计划项时使用。默认规划下一业务日，按用户明确指定的日期处理今天或未来多天。
---

# Plan Tomorrow

## 1. 确定业务日期和范围

1. 用 `get_health` 检查 Planloom MCP。工具缺失时引导用户配置当前项目的 MCP，服务不可用时提示从源码启动。业务对象 ID 使用工具返回的十进制字符串。
2. 用 `get_business_day_settings` 取得当前和下一业务日、业务时区及日界。默认只规划明天一个业务日；明确指定今天、其他未来日期或连续多天时，按指定范围逐日规划。过去日期只查已有事实。跨午夜或重复钟点时标明实际日期、时间及所属业务日。
3. 用 `get_day_plan` 逐日读取计划和已安排的事项。只查事实时直接回答，只选事项时交付候选，只预览时止于预览。长期目标与路线的取舍交给 Goal Planning。

## 2. 读取排程依据

- **作息与预算。** 用 `get_effective_schedule({from,to})` 取得基础模板或单日例外形成的有效区间、固定占用、`budget` 和默认专注及休息时长，结合各日现有计划、`freeSlots` 与 `list_activity_tags`。无作息时说明预算未知，按用户给出的可用区间安排，可提供 [作息](/schedule) 入口。已配置但零预算时说明实际限制。需要改变当日作息时，使用 `/day/<业务日期>` 的「调整当日作息」。
- **有效约束。** 用 `list_rules({date,goalIds})` 读目标日适用规则，用 `list_decisions` 读已确认决定，用 `get_day_notes` 读该日期的 `DATE_REQUIREMENT`。有冲突时先沿用已有裁决及用户最新明确要求，剩余取舍交由用户决定。
- **任务与阶段。** 用 `list_goals`、`list_tasks` 查看近期重点、优先级、任务状态和期限。按需用 `includeScope: true` 及详情核对范围、唯一归属阶段、预计时长、有效处置意愿、外部等待和强制前置。优先用 `list_tasks({schedulable:true})` 选可新排入的普通任务。解释某项为何受阻时，另查不限可排程的任务列表并传 `includeUnmetPredecessors:true`，用 `notSchedulableReasons` 及 `unmetPredecessorGoals`、`unmetPredecessorPhases`、`unmetPredecessors` 指明对象及来源。任务详情读 `schedulability` 和未满足的 `predecessors`（`satisfied:false`）。目标与阶段详情用于追溯上游，目标汇总可能因所有待办受阻而锁定。保留任务状态、暂停或取消等其他资格限制。
- **实际执行与估算。** 用 `get_day_review` 读今天或过去的时段、处置意愿和备注，必要时用任务详情、`list_task_notes`、`search_task_execution_facts` 和 `search_day_notes` 补查。以已结束且未作废的时段计实际耗时，区分无记录和零投入。`FACT` 说明当次经过，`EXPERIENCE` 只用于相关工作。推断出的长期偏好先与用户确认，再按相应规则或作息入口保存。另行授权记录执行处置意愿时，传指定计划项或计划外活动 ID 和 `disposition`，显式 `null` 清除。仅 `DEFER` 可指定 `notBeforeDate`。

- **已排入与计划外执行。** `get_day_plan` 的既有计划项可带 `dependencyLock`，按其 `goals`、`phases`、`tasks` 说明回锁来源。既有计划项仍可开始计时、标记进行中及按原有规则调整当天时段；保留已定安排，按授权处理调整。三层锁定阻止普通任务新排入、关联该任务的计划外活动开始计时或把运行中的计划外活动改挂到该任务。已有执行记录保护和任务完成确认规则继续适用。

## 3. 选择事项并排程

1. 按日期把续排、重复工作、普通任务和复习放在同一预算内比较。结合真实期限、优先级、当前阶段、实际投入和剩余范围说明推荐及延期影响。遵守明确的延期、暂停或取消意愿。外部等待和后台处理期间可安排其他工作，仅给用户实际参与留时间。
2. 涉及复习时读 [Review Scheduler](references/review-scheduler.md)，逐日核对轮次、到期日与原任务截止日。用独立的复习资格判断复习可排程与执行，即使原任务因目标、阶段或任务依赖回锁。多天预览可分配同一轮的不同工作范围，后续轮次等实际达标后重新计算。
3. 从可用时段扣除既有计划、固定占用、睡眠、自由时间、用户预留及休息，再按标签、可用区间和分标签预算分配工作。默认遵循 `focusMinutes`、`restMinutes`，相邻相关短任务可共用专注周期，长任务可分为多个周期。确需改变时长或延后休息时，在预览中列明例外、原因和随后休息的时段，经用户确认后采用。仅在 `researchAdviceEnabled` 开启时提供有可核验依据的相关排程建议，由用户决定是否采纳。
4. 工作成果明确时用 `workIntent: OUTCOME`，按实际参与推进时用 `PARTICIPATION`。对启用「纳入计划与记录」且适合的生活标签生成 `LIFE` 项，同一作息时段只安排一次。预留、休息和其他空档按实际预览保留。
5. 逐日预览时段、固定安排、专注和休息、工作范围、空档及未安排事项。说明预算缺口、作息或计划项重叠及其影响，优先给可执行的方案。需要按目标汇总时，每项按当前阶段所属目标计时，复习沿用原任务归属。无法满足所有工作时，请用户明确取舍。保存由 Agent 拟定的首份计划，或进行影响范围、时段和执行承诺的重大调整前，在对话中请用户确认具体方案及写入范围。

## 4. 按确认范围保存

- **首次保存。** 对尚无正式计划的每个已确认业务日，单独调用 `create_day_plan({businessDate,items})`。多天请求逐日提交并分别报告结果。
- **已有计划。** 用 `apply_plan_item_change({businessDate,change})` 逐项提交已授权的 `{kind:"ADD",item}`、`{kind:"MOVE",planItemId,timeRange}` 或 `{kind:"REMOVE",planItemId}`。多个改动先列出具体差异，按依赖顺序执行。各项独立保存。开始执行的计划项起止时间锁定，有有效执行或复习达标记录的计划项须保留。
- 计划项传 `kind`、`activityTagId` 和 `timeRange`，按需传简短 `aiReason`。`TASK` 传 `taskId`。`REVIEW` 传 `review:{reviewSequenceId,round}`，如传 `taskId` 则须匹配原任务。仅 `TASK` 和 `REVIEW` 可传 `workIntent`。`LIFE` 使用生活标签并省略任务和复习引用。`start.local`、`end.local` 使用业务时区的 `YYYY-MM-DDTHH:mm`，重复钟点附实际时刻对应的 `offsetMinutes`。
- 按工具响应说明哪些业务日和计划项已保存、哪些被拒绝或结果未知，并给出 `/day/<业务日期>` 入口。部分失败时保留已成功的项，说明剩余范围和原因。需要实质改动方案时先确认新范围。
