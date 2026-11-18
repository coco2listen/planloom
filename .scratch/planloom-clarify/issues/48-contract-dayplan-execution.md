# 48: 契约草案：dayplan、execution 与 dayreview

Type: grilling
Status: open
Blocked by: 15, 47

## Question

按 [API 草案与 MCP 工具映射](15-api-draft.md) 的全局约定、MCP 工具清单与读取模型，以及 [契约生成探针](47-contract-codegen-probe.md) 的结论，在 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 中写出 `dayplan`、`execution`、`dayreview` 模块的全部 operation、请求与响应 schema、错误码与 `x-mcp-tool` 映射。写入接口与错误码依据 [数据库设计](14-database-design.md) 与业务规则 ticket；读取接口按已定稿页面设计的数据需求设计（页面 ticket 的 Answer 中「本页的数据需求」）。涉及页面：`day-plan`、`day-draft`、`day-review`、`day-versions`；本 ticket 先于其他模块，负责落地 [API 草案与 MCP 工具映射](15-api-draft.md) 中 `day-plan`、`day-draft` 的读取模型。各模块 ticket 串行修改同一契约文件，公共 schema 的改动在 ticket 中记录。

## Comments

- 来自 [契约生成探针](47-contract-codegen-probe.md)（2026-11-18）：2xx `data` 类型不同的写入一律用 `Result<WriteOutcomeVO>`；单例子资源不存在时的 `data: null` 用 `anyOf: [{$ref}, {type: 'null'}]`（不带同级关键字，用户决定），落到 `getDraft` 等读取，并改写骨架 `DayPlanVO` 描述中「可空对象暂用可选」的暂定说明；嵌套对象没有时缺省（可选不可空）；无效 MCP 令牌的状态码（401/403）与是否声明到每个 MCP operation 由本 ticket 或 ticket 52 决定；占位 VO 补全字段后 Java 不再生成 `Object`；契约须通过 Redocly 规则 `planloom/mcp-security`、`planloom/result-wrapper`、`planloom/nullable-ref-idiom`（探针 `assets/contract-probe/redocly/`）。
- 继承要求：[API 草案与 MCP 工具映射](15-api-draft.md) 的 Comments 中与本 ticket 模块相关的条目（错误码、细节结构、渠道权限与幂等要求）须逐条落实或在本 ticket 中说明去向。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第二轮：落地 `getDayPlan`、`getDraft` 的字段级 schema（契约骨架中的 `*VO` 外壳）、Q24 的按字段差异来源、Q25 的 `allowedActions` 枚举与禁用原因、Q22 的预览依据传递方式；MCP 工具 `get_day_plan`、`get_draft`、`list_draft_revisions`、`replace_draft`、`update_plan_item_disposition`、`update_unplanned_activity_disposition`、`get_day_review`。
- **强制执行规则（[API 草案与 MCP 工具映射](15-api-draft.md) 第三轮）**：本 ticket 以 [初步覆盖对照](../assets/api-coverage/initial-coverage.md) 中所属模块的行为起点，用 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig` 中相关页面的全部画板（含状态变体与局部状态板），逐页做字段级与交互级对账：页面展示的字段、列表、详情与统计指标；按钮、菜单、表单、筛选、排序与搜索；弹窗、抽屉、确认预览与历史；加载、空白、错误、只读、冻结与冲突状态；数据刷新、版本冲突与操作权限。产出本模块的覆盖对照表（页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态），写入 `assets/api-coverage/<模块>.md` 并从 Answer 链接。优先复用已有 operation 与页面聚合读取，不为每个 UI 元素单独建接口；初步对照中标为「待定」的接口形态须提交用户确认；设计文件与已定稿业务规则冲突时列出画板、组件与冲突内容交用户确认，不擅自修改业务规则或设计。所有 operation 遵守 `Result<T>` 与 DTO/VO 命名（ADR 0012）。
- **第四轮补充（[API 草案与 MCP 工具映射](15-api-draft.md) Q30 与验证边界）**：同一对象两个渠道可写字段不同时按渠道拆分 operation（不同 Method 或 Path、独立 DTO、`additionalProperties: false`、越权字段明确拒绝、共用 Service 与版本号）；渠道权限相同的 operation 继续共用。对账必须读取相关页面 ticket 的完整 Answer、实际画板、Components 与业务规则，不能只依据画板可见文字；初步对照中的「待定」项在本 ticket 逐项讨论。
- 第四轮落实：执行层拆为 `updatePlanItemExecution`（Web）与 `updatePlanItemDisposition`（MCP）；明确 `DRAFT_CHANGED` 与 `VERSION_CONFLICT` 的分工并落到 `publishDraft`；核实 `VersionConflict.changedAt` 能否由修订记录稳定提供，决定是否改为非空；待定项 1、2（停止并开始计时、标为已完成并确认任务完成）。
