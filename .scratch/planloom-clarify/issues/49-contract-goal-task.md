# 49: 契约草案：goal、task、pendingchange 与 decision

Type: grilling
Status: open
Blocked by: 48

## Question

按 [API 草案与 MCP 工具映射](15-api-draft.md) 的全局约定、MCP 工具清单与读取模型，以及 [契约生成探针](47-contract-codegen-probe.md) 的结论，在 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 中写出 `goal`、`task`、`pendingchange`、`decision` 模块的全部 operation、请求与响应 schema、错误码与 `x-mcp-tool` 映射。写入接口与错误码依据 [数据库设计](14-database-design.md) 与业务规则 ticket；读取接口按已定稿页面设计的数据需求设计（页面 ticket 的 Answer 中「本页的数据需求」）。涉及页面：`goal-detail`、`goal-list`、`task-detail`、`task-list`、`rules` 的决策区；负责落地 `goal-detail` 的读取模型。各模块 ticket 串行修改同一契约文件，公共 schema 的改动在 ticket 中记录。

## Comments

- 继承要求：[API 草案与 MCP 工具映射](15-api-draft.md) 的 Comments 中与本 ticket 模块相关的条目（错误码、细节结构、渠道权限与幂等要求）须逐条落实或在本 ticket 中说明去向。
- 来自 [task-list 设计](34-task-list-design.md) Answer 第 11 条：任务列表查询的筛选、排序、每行字段、去重总数与 `status` 缺省与 `all` 的区分（同见 [契约对账与冻结](20-contract-freeze.md) Comments）。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第二轮：落地 `getGoalDetail` 的字段级 schema、动作 operation 与 Web 专属预览（Q21、Q22），以及第二轮 Q23 中 goal、task、pendingchange、decision 的工具。
- **强制执行规则（[API 草案与 MCP 工具映射](15-api-draft.md) 第三轮）**：本 ticket 以 [初步覆盖对照](../assets/api-coverage/initial-coverage.md) 中所属模块的行为起点，用 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig` 中相关页面的全部画板（含状态变体与局部状态板），逐页做字段级与交互级对账：页面展示的字段、列表、详情与统计指标；按钮、菜单、表单、筛选、排序与搜索；弹窗、抽屉、确认预览与历史；加载、空白、错误、只读、冻结与冲突状态；数据刷新、版本冲突与操作权限。产出本模块的覆盖对照表（页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态），写入 `assets/api-coverage/<模块>.md` 并从 Answer 链接。优先复用已有 operation 与页面聚合读取，不为每个 UI 元素单独建接口；初步对照中标为「待定」的接口形态须提交用户确认；设计文件与已定稿业务规则冲突时列出画板、组件与冲突内容交用户确认，不擅自修改业务规则或设计。所有 operation 遵守 `Result<T>` 与 DTO/VO 命名（ADR 0012）。
- **第四轮补充（[API 草案与 MCP 工具映射](15-api-draft.md) Q30 与验证边界）**：同一对象两个渠道可写字段不同时按渠道拆分 operation（不同 Method 或 Path、独立 DTO、`additionalProperties: false`、越权字段明确拒绝、共用 Service 与版本号）；渠道权限相同的 operation 继续共用。对账必须读取相关页面 ticket 的完整 Answer、实际画板、Components 与业务规则，不能只依据画板可见文字；初步对照中的「待定」项在本 ticket 逐项讨论。
- 第四轮落实：里程碑拆为 `updateMilestone`（MCP）与 `updateMilestoneInfo`（Web），任务拆为 `updateTask`（MCP）与 `updateTaskDetails`（Web），字段范围按 05 Q11、Q12；待定项 2（与 ticket 48 共同决定）。
- 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 第一轮（2026-11-18 用户决定）：
  1. Q8：「标为已完成并同时确认任务完成」是 `execution` 模块的一个组合 operation、一个事务，经 task Service 复用任务完成逻辑（含满足条件时自动开启复习序列与必要审计）。本 ticket 须把任务完成确认实现为可被 execution 在同一事务中调用的 Service 能力，禁止 execution 走内部 HTTP、直接用 task 的 Mapper 或重复实现。ticket 48 的组合 operation 中「任务完成预览依据」字段标为「由 ticket 49 定稿」，本 ticket 定稿 `previewTaskCompletion` 与预览依据的传递方式（Q15）后回填该字段，组合动作不得绕过预览依据。
  2. Q9：`allowedActions` + `blockedActions`（两者互斥；都不含即不显示；操作与原因为各对象类型自己的枚举）。
  3. Q10：每个 operation 声明 401 `MCP_TOKEN_INVALID` 与 403（`CHANNEL_FORBIDDEN` 或 `REQUEST_REJECTED`），Redocly 规则 `planloom/security-responses` 强制。
  4. Q12：错误码按客户端处理细分；409 为与资源当前状态或版本冲突，422 为内容不符合业务要求；相同业务错误沿用已有状态码与错误码。
  5. Q13、Q14：普通写入返回目标对象当前 VO 与版本，无业务数据的成功操作用 `Result<Void>`；简单 DELETE 的 `baseVersion` 用查询参数并携带 `Idempotency-Key`，绑定复杂影响预览的永久删除由本 ticket 决定形态。
  6. Q2：`VersionConflict` 已改为逐字段 `lastChange`（公共 schema `LastChange`）。
- 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 第二轮（2026-11-18 结案）：
  1. 预览依据回填：`completePlanItemWithTask`（`CompletePlanItemWithTaskDTO` 目前只有 `taskBaseVersion`）与 `deleteUnplannedActivity`（目前只有 `baseVersion`），在本 ticket 定稿通用预览依据后补上；组合完成不得绕过 `previewTaskCompletion`。`TaskCompletionResultVO` 可按任务完成的实际结果扩展。
  2. 本 ticket 须提供可在 execution 事务中调用的任务完成 Service（含满足条件时自动开启复习序列）；错误码沿用 `TASK_CHANGED`（409）与 `TASK_NOT_COMPLETABLE`（422），或在这里细化。
  3. 可复用的公共 schema：`FieldValue` 与 `FieldValueType`（冲突值，按需追加类型）、`EntityRef`、`LastChange`、`NotSchedulableReason`（task-list 的不可排程原因应共用并按需追加）、`ResidualTextMatchVO`（永久删除预览的自由文本残留）、`DependencyConflictDetailVO.predecessorCancelled`。
  4. `GoalHeaderVO`、`PendingChangeVO`、`StageVO`、`MilestoneVO`、`GoalProgressVO` 仍是空占位，Java 生成为 `Object`、TypeScript 生成为 `{[key: string]: unknown}`，须在本 ticket 补全。新增 operation 带 `x-problem-codes`，并通过 `assets/contract-probe/tools/contract-checks.py`。
