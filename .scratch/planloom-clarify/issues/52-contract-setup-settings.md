# 52: 契约草案：setup、settings、snapshot 与 integration

Type: grilling
Status: open
Blocked by: 51

## Question

按 [API 草案与 MCP 工具映射](15-api-draft.md) 的全局约定、MCP 工具清单与读取模型，以及 [契约生成探针](47-contract-codegen-probe.md) 的结论，在 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 中写出 `setup`、`settings`、`snapshot`、`integration` 模块的全部 operation、请求与响应 schema、错误码与 `x-mcp-tool` 映射。写入接口与错误码依据 [数据库设计](14-database-design.md) 与业务规则 ticket；读取接口按已定稿页面设计的数据需求设计（页面 ticket 的 Answer 中「本页的数据需求」）。涉及页面：`setup`、`settings`、HTML 只读快照，以及健康检查与连接状态。各模块 ticket 串行修改同一契约文件，公共 schema 的改动在 ticket 中记录。

## Comments

- 来自 [契约生成探针](47-contract-codegen-probe.md)（2026-11-18）：无效 MCP 令牌的响应未声明在可由 MCP 调用的读取 operation 上（validator 报 `Response status 403 not defined`）；状态码（401/403）与声明方式若 ticket 48 未定，由本 ticket 决定。
- 继承要求：[API 草案与 MCP 工具映射](15-api-draft.md) 的 Comments 中与本 ticket 模块相关的条目（错误码、细节结构、渠道权限与幂等要求）须逐条落实或在本 ticket 中说明去向。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第二轮：`getAppShell`（未初始化时可用）、工具 `get_health`、`get_business_day_settings`。
- **强制执行规则（[API 草案与 MCP 工具映射](15-api-draft.md) 第三轮）**：本 ticket 以 [初步覆盖对照](../assets/api-coverage/initial-coverage.md) 中所属模块的行为起点，用 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig` 中相关页面的全部画板（含状态变体与局部状态板），逐页做字段级与交互级对账：页面展示的字段、列表、详情与统计指标；按钮、菜单、表单、筛选、排序与搜索；弹窗、抽屉、确认预览与历史；加载、空白、错误、只读、冻结与冲突状态；数据刷新、版本冲突与操作权限。产出本模块的覆盖对照表（页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态），写入 `assets/api-coverage/<模块>.md` 并从 Answer 链接。优先复用已有 operation 与页面聚合读取，不为每个 UI 元素单独建接口；初步对照中标为「待定」的接口形态须提交用户确认；设计文件与已定稿业务规则冲突时列出画板、组件与冲突内容交用户确认，不擅自修改业务规则或设计。所有 operation 遵守 `Result<T>` 与 DTO/VO 命名（ADR 0012）。
- **第四轮补充（[API 草案与 MCP 工具映射](15-api-draft.md) Q30 与验证边界）**：同一对象两个渠道可写字段不同时按渠道拆分 operation（不同 Method 或 Path、独立 DTO、`additionalProperties: false`、越权字段明确拒绝、共用 Service 与版本号）；渠道权限相同的 operation 继续共用。对账必须读取相关页面 ticket 的完整 Answer、实际画板、Components 与业务规则，不能只依据画板可见文字；初步对照中的「待定」项在本 ticket 逐项讨论。
- 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 第一轮 Q10（2026-11-18 用户决定）：无效 MCP 令牌返回 401 `MCP_TOKEN_INVALID` 并带 `WWW-Authenticate`，不回退为 Web；有效令牌调用 Web 专属 operation 返回 403 `CHANNEL_FORBIDDEN`；CSRF、Host、Origin、`Sec-Fetch-Site` 拒绝返回 403 `REQUEST_REJECTED`。Host 等请求防护作用于所有请求，健康检查 `getHealth` 也已声明 401 与 403；本 ticket 定稿健康检查字段时保留这两个响应，并核实安全过滤器在健康检查上实际可能产生的全部响应。契约探针 `ChannelFilter` 对无效令牌返回 403，实现切片须改为 401（Unverified）。
- 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 第二轮（2026-11-18 结案）：ticket 15 Comments（07 Q3.6）要求永久删除的响应能报告 HTML 快照残留警告，但 ticket 48 的永久删除按第一轮 Q13 返回 `Result<Void>`。快照残留如何告知用户（删除预览、快照模块的「最近生成结果」或其他方式）由本 ticket 决定，并与 [契约对账与冻结](20-contract-freeze.md) 对账。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第一轮（2026-11-18 用户决定）：日界与时区变更等 Web 专属预览统一用 `previewBasis`（执行时同一写事务重新计算，不一致返回 409 `PREVIEW_OUTDATED`）。目标与任务的永久删除同样返回 `Result<Void>`；goal-detail 与 task-detail 的「永久删除结果 快照残留」弹窗与 ticket 48 的删除一并由本 ticket 决定告知方式。
