# 51: 契约草案：stats 与 audit

Type: grilling
Status: open
Blocked by: 50

## Question

按 [API 草案与 MCP 工具映射](15-api-draft.md) 的全局约定、MCP 工具清单与读取模型，以及 [契约生成探针](47-contract-codegen-probe.md) 的结论，在 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 中写出 `stats`、`audit` 模块的全部 operation、请求与响应 schema、错误码与 `x-mcp-tool` 映射。写入接口与错误码依据 [数据库设计](14-database-design.md) 与业务规则 ticket；读取接口按已定稿页面设计的数据需求设计（页面 ticket 的 Answer 中「本页的数据需求」）。涉及页面：`stats`，以及各页的修订历史、变更历史抽屉与浮层。各模块 ticket 串行修改同一契约文件，公共 schema 的改动在 ticket 中记录。

## Comments

- 继承要求：[API 草案与 MCP 工具映射](15-api-draft.md) 的 Comments 中与本 ticket 模块相关的条目（错误码、细节结构、渠道权限与幂等要求）须逐条落实或在本 ticket 中说明去向。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第二轮：`HistoryEntryVO` 与游标分页的完整历史读取，工具 `get_stats`、`list_entity_history`。
- **强制执行规则（[API 草案与 MCP 工具映射](15-api-draft.md) 第三轮）**：本 ticket 以 [初步覆盖对照](../assets/api-coverage/initial-coverage.md) 中所属模块的行为起点，用 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig` 中相关页面的全部画板（含状态变体与局部状态板），逐页做字段级与交互级对账：页面展示的字段、列表、详情与统计指标；按钮、菜单、表单、筛选、排序与搜索；弹窗、抽屉、确认预览与历史；加载、空白、错误、只读、冻结与冲突状态；数据刷新、版本冲突与操作权限。产出本模块的覆盖对照表（页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态），写入 `assets/api-coverage/<模块>.md` 并从 Answer 链接。优先复用已有 operation 与页面聚合读取，不为每个 UI 元素单独建接口；初步对照中标为「待定」的接口形态须提交用户确认；设计文件与已定稿业务规则冲突时列出画板、组件与冲突内容交用户确认，不擅自修改业务规则或设计。所有 operation 遵守 `Result<T>` 与 DTO/VO 命名（ADR 0012）。
- **第四轮补充（[API 草案与 MCP 工具映射](15-api-draft.md) Q30 与验证边界）**：同一对象两个渠道可写字段不同时按渠道拆分 operation（不同 Method 或 Path、独立 DTO、`additionalProperties: false`、越权字段明确拒绝、共用 Service 与版本号）；渠道权限相同的 operation 继续共用。对账必须读取相关页面 ticket 的完整 Answer、实际画板、Components 与业务规则，不能只依据画板可见文字；初步对照中的「待定」项在本 ticket 逐项讨论。
- 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md)（2026-11-18 结案）：`HistoryEntryVO` 仍为空占位，须在本 ticket 补全。统计口径沿用复盘的四个口径（`DayReviewSummaryVO`），未结束时段不计入；遵守 ticket 48 的先例（401/403、`x-problem-codes`、`contract-checks.py`）。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第二轮（2026-11-18 用户决定）：`GoalDetailVO.recentHistory` 与 `TaskDetailVO.recentHistory`（各最多 2 条）引用 `HistoryEntryVO`，它仍是本 ticket 的占位。条目须能表达 goal-detail 与 task-detail 画板上的历史，例如「阶段切换：「基础」已完成……」「AI 提议，Web 确认」「预计耗时 5 小时 → 6 小时」，以及逻辑字段 `route`、`attributions`、`dependencies`、`parent`、`evidence` 的修订。
- 来自 [契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md) 第二轮（2026-11-18 用户决定）：rules 页变更历史浮层（创建、修改正文、调整适用范围，「AI 提议，Web 确认」）与 schedule 的作息设置修订需要 `listEntityHistory` 覆盖实体类型 RULE、ACTIVITY_TAG、SCHEDULE_SETTING、REPETITION_SETTING、SCHEDULE_EXCEPTION 与 REVIEW_SEQUENCE；规则逻辑字段为 `body`、`scope`、`status`。
