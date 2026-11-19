# 50: 契约草案：schedule、rule 与 repetition

Type: grilling
Status: open
Blocked by: 49

## Question

按 [API 草案与 MCP 工具映射](15-api-draft.md) 的全局约定、MCP 工具清单与读取模型，以及 [契约生成探针](47-contract-codegen-probe.md) 的结论，在 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 中写出 `schedule`、`rule`、`repetition` 模块的全部 operation、请求与响应 schema、错误码与 `x-mcp-tool` 映射。写入接口与错误码依据 [数据库设计](14-database-design.md) 与业务规则 ticket；读取接口按已定稿页面设计的数据需求设计（页面 ticket 的 Answer 中「本页的数据需求」）。涉及页面：`schedule`、`rules`，以及各页的复习序列与达标入口。各模块 ticket 串行修改同一契约文件，公共 schema 的改动在 ticket 中记录。

## Comments

- 继承要求：[API 草案与 MCP 工具映射](15-api-draft.md) 的 Comments 中与本 ticket 模块相关的条目（错误码、细节结构、渠道权限与幂等要求）须逐条落实或在本 ticket 中说明去向。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第二轮：工具 `get_effective_schedule`、`list_activity_tags`、`list_rules`、`create_rule`、`update_rule_text`、`change_rule_scope`、`disable_rule`、`enable_rule`、`list_due_repetitions`。
- **强制执行规则（[API 草案与 MCP 工具映射](15-api-draft.md) 第三轮）**：本 ticket 以 [初步覆盖对照](../assets/api-coverage/initial-coverage.md) 中所属模块的行为起点，用 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig` 中相关页面的全部画板（含状态变体与局部状态板），逐页做字段级与交互级对账：页面展示的字段、列表、详情与统计指标；按钮、菜单、表单、筛选、排序与搜索；弹窗、抽屉、确认预览与历史；加载、空白、错误、只读、冻结与冲突状态；数据刷新、版本冲突与操作权限。产出本模块的覆盖对照表（页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态），写入 `assets/api-coverage/<模块>.md` 并从 Answer 链接。优先复用已有 operation 与页面聚合读取，不为每个 UI 元素单独建接口；初步对照中标为「待定」的接口形态须提交用户确认；设计文件与已定稿业务规则冲突时列出画板、组件与冲突内容交用户确认，不擅自修改业务规则或设计。所有 operation 遵守 `Result<T>` 与 DTO/VO 命名（ADR 0012）。
- **第四轮补充（[API 草案与 MCP 工具映射](15-api-draft.md) Q30 与验证边界）**：同一对象两个渠道可写字段不同时按渠道拆分 operation（不同 Method 或 Path、独立 DTO、`additionalProperties: false`、越权字段明确拒绝、共用 Service 与版本号）；渠道权限相同的 operation 继续共用。对账必须读取相关页面 ticket 的完整 Answer、实际画板、Components 与业务规则，不能只依据画板可见文字；初步对照中的「待定」项在本 ticket 逐项讨论。
- 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md)（2026-11-18 结案）：
  1. 复习达标的确认与撤销（`confirmRepetitionRound`、`undoRepetitionRound`）由本 ticket 提供，计划项与计划外活动的 `allowedActions` 已含 `CONFIRM_REVIEW_PASS`、`UNDO_REVIEW_PASS`（禁用原因 `LATER_ROUND_PASSED`）。读取字段见 `ReviewRoundVO`：轮次、到期日、锁定范围、完成标准、达标时间、同轮计划项。
  2. day-review 的三种补确认拒绝（早于到期日、颠倒轮次顺序、同轮已达标）由本 ticket 定错误码。
  3. day-plan 新增计划项与记录计划外活动依赖 `listActivityTags` 与 `listDueRepetitions`。
  4. 遵守 ticket 48 的先例：`allowedActions`/`blockedActions`、401/403、`x-problem-codes` 与 `ProblemCode.x-status`，以及 `contract-checks.py`。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第一轮（2026-11-18 用户决定）：
  1. 预览依据：规则适用范围、停用与恢复的预览及作息变更预览，统一用 `previewBasis`（`PreviewBasis`，执行时同一写事务重新计算，不一致返回 409 `PREVIEW_OUTDATED`）。
  2. 重大操作：共用 operation，Web 必填 `previewBasis`，MCP 可带 `aiNote`、`supersedesPendingChangeId`，由后端按渠道校验。200 与 202 的 `data` 不同时用 `RuleWriteOutcomeVO`（`APPLIED` 只带规则块，`PENDING_CHANGE` 只带 `pendingChange`）。
  3. 待确认变更：规则类 `changeType` 与对应字段块由本 ticket 追加到 ticket 49 的 `PendingChangeVO`，字段块与 Web 预览响应共用同一个 VO。确认、拒绝、重新校验、列表与详情由 ticket 49 提供，对所有 `targetType` 通用；`AppShellVO.pendingRuleChangeCount` 只统计主目标类型为 RULE 的提议。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第二轮（2026-11-18 用户决定）：
  1. repetition 实现 task 定义的 `TaskCompletionParticipant`（完成时开启序列、撤销完成时作废序列），在 task 的写事务内以 `REQUIRED` 传播执行（Q24，`code-structure.md` 第 3 节第 13 条）。
  2. 复用 `ReviewSequenceVO` 与 `ReviewRoundStateVO`，可按复习操作的需要追加字段，不重复定义（Q26）。
  3. 规则类 `changeType` 追加到 `PendingChangeType`，在 `PendingChangeVO` 上增加对应字段块；引用用 `PreviewRefVO`（Q25）。rule 实现 goal 定义的 `GoalDeletionParticipant`：移除 `rule_goal`，失去全部目标的规则以 `GOAL_SCOPE_EMPTIED` 停用，并提供目标删除预览里的「将停用的规则」。
  4. `createTask` 与 `createIndependentTask` 校验活动标签时沿用 `ACTIVITY_TAG_UNAVAILABLE`；task-list 的类型筛选选项由 `listActivityTags` 提供。
