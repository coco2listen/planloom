# MCP 定向成功对账

契约版本 `1.2.0`。以下每项都在实际 Codex JSONL 中取得成功结果，对应投影保留工具状态及适用的 Web 读回。完整工具调用输入见 [stdio tools/list](../../../local/src/tools-list.snap)。

| 工具 | operationId | 结果 | 主证据 |
| --- | --- | --- | --- |
| `cancel_goal` | `cancelGoal` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `cancel_milestone` | `cancelMilestone` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `cancel_task` | `cancelTask` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `change_goal_route` | `changeGoalRoute` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `change_rule_scope` | `changeRuleScope` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `correct_task_attribution_history` | `correctTaskAttributionHistory` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `create_decision` | `createDecision` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `create_goal` | `createGoal` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `create_milestone` | `createMilestone` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `create_phase` | `createPhase` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `create_rule` | `createRule` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `create_task` | `createTask` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `disable_rule` | `disableRule` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `enable_rule` | `enableRule` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `get_business_day_settings` | `getBusinessDaySettings` | Verified | 05 · [期望](../../../local/evals/expected/MCP-directed-plan.snap) |
| `get_day_plan` | `getDayPlan` | Verified | 05 · [期望](../../../local/evals/expected/MCP-directed-plan.snap) |
| `get_day_review` | `getDayReview` | Verified | 09 · [期望](../../../local/evals/expected/MCP-directed-read-context.snap) |
| `get_draft` | `getDraft` | Verified | 05 · [期望](../../../local/evals/expected/MCP-directed-plan.snap) |
| `get_effective_schedule` | `getEffectiveSchedule` | Verified | 05 · [期望](../../../local/evals/expected/MCP-directed-schedule-default.snap) |
| `get_goal_detail` | `getGoalDetail` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `get_health` | `getHealth` | Verified | 01 · [期望](../../../local/evals/expected/MCP-directed-get_health.snap) |
| `get_pending_change` | `getPendingChange` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `get_stats` | `getStats` | Verified | 09 · [期望](../../../local/evals/expected/MCP-directed-read-context.snap) |
| `get_task_detail` | `getTaskDetail` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `list_activity_tags` | `listActivityTags` | Verified | 05 · [期望](../../../local/evals/expected/MCP-directed-plan.snap) |
| `list_decisions` | `listDecisions` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `list_draft_revisions` | `listDraftRevisions` | Verified | 05 · [期望](../../../local/evals/expected/MCP-directed-plan.snap) |
| `list_due_review_rounds` | `listDueReviewRounds` | Verified | 09 · [期望](../../../local/evals/expected/MCP-directed-read-context.snap) |
| `list_entity_history` | `listEntityHistory` | Verified | 09 · [期望](../../../local/evals/expected/MCP-directed-read-context.snap) |
| `list_goals` | `listGoals` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `list_pending_changes` | `listPendingChanges` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `list_rules` | `listRules` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `list_tasks` | `listTasks` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `pause_goal` | `pauseGoal` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `pause_milestone` | `pauseMilestone` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `pause_task` | `pauseTask` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `replace_draft` | `replaceDraft` | Verified | 05 · [期望](../../../local/evals/expected/MCP-directed-plan.snap) |
| `restore_task` | `restoreTask` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `resume_goal` | `resumeGoal` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `resume_milestone` | `resumeMilestone` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `resume_task` | `resumeTask` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `switch_phase` | `switchPhase` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `update_decision` | `updateDecision` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `update_goal` | `updateGoal` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `update_milestone` | `updateMilestone` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `update_phase` | `updatePhase` | Verified | 06 · [期望](../../../local/evals/expected/MCP-directed-goal-tools.snap) |
| `update_plan_item_disposition` | `updatePlanItemDisposition` | Verified | 05 · [期望](../../../local/evals/expected/MCP-directed-plan.snap) |
| `update_rule_text` | `updateRuleText` | Verified | 08 · [期望](../../../local/evals/expected/MCP-directed-rule-tools.snap) |
| `update_task` | `updateTask` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `update_task_attributions` | `updateTaskAttributions` | Verified | 07 · [期望](../../../local/evals/expected/MCP-directed-task-tools.snap) |
| `update_unplanned_activity_disposition` | `updateUnplannedActivityDisposition` | Verified | 05 · [期望](../../../local/evals/expected/MCP-directed-plan.snap) |
