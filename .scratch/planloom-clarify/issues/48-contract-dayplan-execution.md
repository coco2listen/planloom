# 48: 契约草案：dayplan、execution 与 dayreview

Type: grilling
Status: resolved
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

## Answer

### 第一轮（Q1–Q18，2026-11-18 用户确认）

用户以最终决定文本确认：Q8、Q16、Q18 选方案 2，其余选方案 1，并附补充约束；与本 ticket 提问时的选项措辞冲突处以用户文本为准。本轮只定跨模块约定、schema 缺口与两项待定接口形态；逐个 operation 的路径与字段在第二轮确认后才写入契约。

**Q1 用户输入的时刻按业务时区本地时刻提交，由服务端解析。** 请求传本地日期时刻与可选 `offsetMinutes`，后端用 `java.time` 解析：落在 DST Gap 的时刻直接拒绝，不自动移到合法时间；落在 Overlap 的时刻默认取较早偏移，允许显式指定；显式偏移必须属于该本地时刻的有效偏移集合。历史执行记录按所属业务日已固化的时区解释，不用修改后的当前时区重新解释。正常开始与停止计时使用服务端当前时刻，不接受客户端指定。响应中的绝对时刻仍为 RFC 3339 UTC；[API 草案与 MCP 工具映射](15-api-draft.md) Q7「时刻为 RFC 3339 UTC」此后只约束响应与非用户输入的时刻。

**Q2 版本冲突按字段给出最后一次变更来源（公共 schema 改动）。** 删除 `VersionConflict` 顶层的 `source` 与 `changedAt`；每个冲突字段带 `lastChange`：`channel` 非空；`changedAt` 非空，必须取自实际的 `operation_record.occurred_at`（经 `field_revision`、`draft_revision` 或 `deletion_record` 的 `operation_id`）；`clientLabel` 可空，只在有真实客户端标识（MCP 自报名称）时返回，Web 与 `SYSTEM` 不编造。同一字段有多次修订时取最后一次真实变更。永久删除造成的字段变化同样参与检测，但不为展示冲突而恢复已删除的内容。

**Q3 计划时段是一个逻辑字段 `timeRange`。** 草稿计划项与正式计划项统一以 `timeRange` 提交、修订、比较与检测冲突；`timeRange` 一旦出现，`start` 与 `end` 必须同时提供。解决冲突只能选择完整时段，不自动拼接不同版本的开始与结束。草稿差异计算、正式计划版本差异与审计记录统一遵守。

**Q4 处置意愿纳入承载对象的版本域（数据库设计补记，不改表结构）。** 计划项用执行层版本（`plan_item_execution.version`），计划外活动用活动自身版本（`unplanned_activity.version`）。Web 与 MCP 共用同一版本与字段冲突检测。写入、清除或重新设置处置意愿时，同一事务内承载对象版本加 1，并以承载对象为实体写 `field_revision(field_name = 'disposition')`；清除后重建 `disposition` 行不丢失并发冲突检测。`disposition` 行与其 `version` 保留，用于历次记录。快捷反馈保留独立的版本与生命周期。

**Q5 AI 容量快照结构化持久化（数据库设计补记，改表结构）。** `draft_revision` 增加 `capacity_status`、`capacity_allocatable_minutes`、`capacity_scheduled_minutes`：

1. 由后端在 AI 修订写入事务中按既定的任务类活动、固定占用与有效作息规则计算，不接受 AI 自报数字。
2. 保存当时的可分配与已安排容量；剩余容量读取时相减派生，已安排超过可分配时为负数，不修正为 0。
3. 作息未配置（`SCHEDULE_NOT_CONFIGURED`，可分配为 NULL）、快照缺失（三列均为 NULL）与真实容量为 0 三者明确区分。
4. Web 修订三列为 NULL（由 Service 保证，数据库不按渠道约束，Unverified），读取时沿用来源 AI 修订；修订不可改，Web 后续修改与作息变化不覆盖历史快照。
5. 容量快照、AI 取舍理由（`ai_summary` 与未安排任务）及其来源修订一致。

**Q6 执行状态只经独立动作 operation 修改。** 普通 PATCH DTO 不含 `status`。需要同时停止计时时在同一事务完成，并且必须携带用户此前看到并确认的运行中时段 ID（`stopRunningSegmentId`），不能只用布尔值，防止误停其他标签页之后启动的计时。

**Q7（待定 1）停止当前计时并开始新的计时是一个原子动作。**

1. `stopRunningSegmentId` 必须与实际运行中的计时一致；指定计时已停止或已被其他计时替代时拒绝，要求重新读取，不静默继续启动。
2. 校验新计时的业务日期、对象状态与时间冲突。
3. 停止旧计时与开始新计时使用同一个服务端时刻；任一步失败整体回滚。
4. 原计划项停止计时后保持「进行中」；新计划项从「未开始」改为「进行中」。
5. 遵守幂等、版本控制与全局最多一个运行中计时。
6. 支持计划项与计划外活动之间任意方向的切换（见 Q18）。

**Q8（待定 2）「标为已完成并同时确认任务完成」是一个组合动作、一个事务。** 跨模块不是拆成两个 HTTP 请求的理由；Planloom 是单体应用，允许有业务依据的 Service 协作。保留两种业务操作：只把计划项或活动标为已完成；标为已完成并同时确认关联任务完成。组合动作：

1. 是 `execution` 模块的 operation，经 task Service 复用任务完成逻辑；禁止内部 HTTP 调用、直接操作其他模块的 Mapper 或重复实现任务完成逻辑。
2. 需要时同时停止计时（同 Q6，绑定运行中时段 ID）。
3. 校验执行层版本、任务版本与任务完成预览依据。
4. 更新执行状态并确认任务完成；满足条件时自动开启复习序列；写必要的审计与字段修订。
5. 全部业务写入在同一事务中，任一步失败全部回滚。

`previewTaskCompletion` 与任务完成规则由 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 定稿，本模块引用；组合动作必须使用同一预览依据，不得绕过。确认弹窗缺少的「未完成子任务」（05 Q15.7）与「将自动开启复习序列」（06 Q8）记为前端设计缺口，补进现有确认弹窗（day-plan「变体 / 标为已完成 任务完成确认」、day-review「变体 / 计划外活动详情 复习待确认」的「确认任务完成」）。

**Q9 可用操作与禁用原因：`allowedActions` 与 `blockedActions`。** `allowedActions` 列允许执行的操作；`blockedActions` 列需要显示为禁用并说明原因的操作；两者都不含的操作不显示；同一操作不得同时出现在两个集合。操作、禁用原因及相关细节用每类对象各自的类型化枚举与模型。前端不重复推导业务规则，后端写入时仍重新校验。该形态由后续模块 ticket 沿用。

**Q10 安全错误响应（公共 schema 与 Redocly 规则改动）。** 401 `MCP_TOKEN_INVALID`：MCP 令牌无效，响应带 `WWW-Authenticate` 头；403 `CHANNEL_FORBIDDEN`：有效身份不具有当前渠道权限；403 `REQUEST_REJECTED`：CSRF、Host、Origin 等请求安全检查失败。无效 Bearer 不回退为 Web 渠道。契约声明实际可能产生的安全错误：ADR 0008 的 Host 校验与按请求类别的 Origin、`Sec-Fetch-Site` 校验作用于所有请求（含读取与健康检查），任何请求都可能带无效 Bearer，因此全部 operation（含 `getHealth`）都声明 401 与 403。同步公共 responses、`ProblemCode`、Redocly 规则与安全验收要求。

**Q11 草稿整体版本冲突统一用 `DRAFT_CHANGED`（公共 schema 改动）。** `replaceDraft`、`publishDraft`、`rejectDraft` 遇到草稿版本变化都返回 409 `DRAFT_CHANGED`；`VERSION_CONFLICT` 只用于字段级冲突，不用空 `fields` 表达整体冲突。`DraftChanged` 含当前草稿版本、最近一次修改来源（同 Q2 的 `lastChange`）与最近 AI 修订时间；不存在 AI 修订时 `latestAiRevisionAt` 为空，不编造。03 Q7.6「整份替换返回 `VERSION_CONFLICT`」的措辞由本条取代。

**Q12 业务错误码按客户端要采取的不同处理细分。** 409 表示请求与资源当前状态或版本冲突；422 表示格式合法的请求内容不符合业务要求。「刷新后一定能解决」不是 409 的判断条件（例如已冻结的计划不会因刷新而解冻）。各模块对相同业务错误沿用相同状态码与错误码，不重复创建语义相同的错误。完整清单随第二轮 operation 列出。

**Q13 写入成功响应。** 所有业务 API 成功响应强制 `Result<T>`。普通写入返回目标对象的当前 VO 与必要版本信息，前端随后刷新对应页面聚合；永久删除等没有业务数据的成功操作用 `Result<Void>`（`data: null`）。允许带排程冲突保存的场景返回成功响应并附冲突信息，不把合法保存描述为失败。幂等重放遵守资源当前表示规则，不重复执行写入与副作用。

**Q14 简单 DELETE 的版本参数。** 用查询参数 `baseVersion`，并继续携带 `Idempotency-Key`。需要绑定复杂影响预览的永久删除由 ticket 49 决定契约形态。

**Q15 预览依据。** `publishDraft` 携带 `baseDraftVersion`，发布事务内以最新业务状态重新校验排程、作息、日期、任务可排程状态及其他约束，不满足则拒绝发布。通用重大操作预览依据的传递机制由 ticket 49 决定；Q8 的组合完成同样复用 ticket 49 的任务完成预览机制。

**Q16（方案 2）严格维持 Plan Tomorrow 的边界。** MCP 新建与整份替换草稿都只允许下一个业务日期。昨日生成、仍有效的今日草稿只能按既定规则由 Web 修改与发布；不允许 AI 在日界变化后整份替换今日草稿；不新增当天重新排程。日期限制由后端强制执行，不依赖 Skill 提示词。已有正式计划的日期继续禁止创建或替换草稿。

**Q17 被拒草稿与修订历史。** `getDraft` 没有活动草稿时返回 `Result<DraftVO>`、`data: null`，不改单例子资源的空响应规则，不新增 MCP 工具。经 `listDraftRevisions` 读取活动、被拒与已发布草稿的修订历史；被拒草稿必须能查到拒绝理由、拒绝时间与草稿身份，以便关联其修订。「最近三份被拒草稿」与「最近三条草稿修订」是不同口径，多次修订不能占满被拒草稿摘要（具体形态见第二轮）。

**Q18（方案 2）保留全部已确认的业务操作。** 执行时段的修改、作废、恢复与永久删除；快捷反馈与执行备注的合法作废、恢复与永久删除；计划外活动的恢复与永久删除；计划外活动的开始计时、停止计时与补录（04 Q9.1 照常适用，不收窄）。这些操作为 Web 专属，遵守既定业务约束。画板缺少入口属于前端设计缺口，不据此删除或收窄已确认的业务功能；缺口记入本模块覆盖对照表，交 [契约对账与冻结](20-contract-freeze.md) 统一核对。

**全局强制要求（用户重申）。**

1. 所有业务 API 成功响应使用 `Result<T>`，禁止降级。
2. 请求模型以 `DTO` 结尾，响应视图模型以 `VO` 结尾，实体不加 `Entity` 后缀。
3. 遵守按业务模块分包的架构。
4. 优先复用 Spring、MyBatis-Plus、JDK、Hutool 的已有能力。
5. 跨模块业务协作保持事务一致，不重复实现通用业务逻辑。
6. OpenAPI 是唯一契约来源。
7. `anyOf` 只用于已确认的可空引用写法，不用于业务多态。
8. 接口设计同时核对业务规则、数据库设计、实际画板与交互规范。
9. Skill 与 MCP 的实际评估与验收只使用 Codex。
10. 未实际执行的生成器、事务、Mapper 与 Service 行为标为 Unverified。

**第一轮同步（2026-11-18）。**

1. 契约公共部分（[docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml)，记为公共 schema 改动）：
   - `info.description` 增补 Q1、Q9、Q10、Q12 的全局约定。
   - 新增 `components/responses/Unauthorized`（带 `WWW-Authenticate` 头）与 `ProblemCode.MCP_TOKEN_INVALID`；`Forbidden` 的说明区分 `CHANNEL_FORBIDDEN` 与 `REQUEST_REJECTED`。
   - 现有 5 个 operation（`getHealth`、`getAppShell`、`getDayPlan`、`getDraft`、`getGoalDetail`）都声明 401 与 403。
   - 新增共用值对象 `LastChange`（`channel`、`changedAt` 非空，`clientLabel` 为必有可空）；`VersionConflict` 删除顶层 `source`、`changedAt`，`VersionConflictField` 增加必填 `lastChange`；`DraftChanged` 增加必填 `lastChange`，`latestAiRevisionAt` 改为必有可空。
   - `DraftVOResult.data` 改为 `anyOf: [{$ref: DraftVO}, {type: 'null'}]`，说明放在外层 schema，`anyOf` 不带同级关键字；改写 `DayPlanVO` 的暂定说明。
2. Redocly 规则（[contract-probe/redocly](../assets/contract-probe/redocly/)）：新增 `planloom/security-responses`（每个 operation 声明 401 与 403），反向夹具新增 `/api/d`。
3. 数据库设计：见 [数据库设计](14-database-design.md) 2026-11-18 补记（Q3、Q4、Q5）。
4. 下游：[契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md)（Q8 任务完成 Service 与预览依据回填、Q9、Q10、Q12–Q14 先例）、[契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md)（Q10 与健康检查）、[契约对账与冻结](20-contract-freeze.md)（Q8、Q18 设计缺口与 Q10 安全验收）、[日计划生命周期](03-daily-plan-lifecycle.md)（Q11 取代 Q7.6 措辞、Q16）各加 Comment。

**第一轮验证。**

- **Verified**：Redocly 2.78.0 用 `plugin.mjs` 的四条规则 lint 契约，0 error；8 个 warning 为既有的 `info-license` 与 7 个暂未引用的公共组件（`IdempotencyKey`、`HistoryBefore`、`HistoryLimit`、`VoidResult`、`Gone`、`UnprocessableEntity`、`csrfHeader`，第二轮的写入 operation 会引用）。
- **Verified**：反向夹具 lint 报 13 个 error，其中 `planloom/security-responses` 7 个（3 个 operation 各缺 401 与 403，`/api/d` 缺 403），符合预期；日志为 `contract-probe/redocly-bad-fixture.log`。
- **Verified**：`sqlite3` CLI 运行 `constraints.sh` 共 90 个场景，新增 8 个容量快照场景符合预期，原 82 个场景输出与改动前逐字一致。首次实现的三态 CHECK 用 `=` 比较，`capacity_status` 为 NULL 时 CHECK 得 NULL 而放行「快照缺失却带分钟数」，场景脚本发现后改为 `IS` 比较。
- **Unverified**（第一轮时）：新 DDL 未重新经 Flyway 加载（第二轮已验证，见下）；探针 `ChannelFilter` 对无效令牌仍返回 403，改为 401 并带 `WWW-Authenticate` 是实现切片的验收项；Host、Origin、`Sec-Fetch-Site` 过滤器在健康检查上的实际响应由实现切片验证；全部 Service 行为。

### 第二轮（Q19–Q35，2026-11-18 用户确认）

用户全部选方案 1，并附补充约束；以用户文本为准。同意第一轮同步内容与 `LastChange.clientLabel`「必有但可空」。完整 operation 与 schema 已写入 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml)，覆盖对照见 [dayplan-execution-dayreview.md](../assets/api-coverage/dayplan-execution-dayreview.md)。

**Q19 MCP 专属写入。** `replaceDraft`、`updatePlanItemDisposition`、`updateUnplannedActivityDisposition` 的 `security` 为 `[{mcpBearer: []}]`。Web 使用各自独立的 operation，不增加重复入口；后端必须实际执行渠道校验，不只依赖契约声明。

**Q20 草稿计划项写入返回 `Result<DraftVO>`。** 新增、修改、删除都返回最新草稿版本、差异与排程冲突。

**Q21 草稿历史按草稿分页。** `listDraftRevisions` 每项是一份草稿及其全部修订，`limit` 默认 3、最多 10。不提前引入复杂分页，不静默截断修订；自动保存产生大量修订时的响应大小与 MCP 上下文消耗由实现切片实测。

**Q22 开始计时的版本控制。**

1. 携带承载对象的 `baseVersion`（计划项执行层或计划外活动）。
2. 无关字段的变化不阻止计时。
3. 本次会自动修改执行状态或经 `resumeExecution` 恢复执行时，`status` 参与字段级冲突检测。
4. 承载对象已作废、计划项已移出当前计划或其他条件不满足时拒绝。
5. 校验、停止旧计时、开始新计时与状态更新在同一写事务内完成。

**Q23 恢复执行。** 「已完成」「未完成」的计划项再次计时，必须提交 `resumeExecution: true`。恢复状态与开始计时原子完成，开始计时失败时不保留恢复后的状态。恢复执行的确认入口记为设计缺口。

**Q24 停止计时与修正结束时刻（补充版本参数）。**

1. `stopTimer` 携带 `baseVersion`（`execution_segment.version`）。
2. 未提交 `endedAt` 时用服务端当前时刻；提交时按该时段所属业务日的时区解析。
3. 结束须晚于开始、不晚于服务端当前时刻，并重新校验全局时段重叠。
4. 目标计时已停止或冲突时拒绝。
5. 不自动修改执行状态；返回 `Result<ExecutionSegmentVO>`。

**Q25 执行备注普通清除。** PATCH 中 `note: null` 是普通清除，保留字段修订；作废、恢复与永久删除用独立 operation。普通修改不得绕过作废记录的恢复规则，也不得恢复已永久删除的内容。`schema.md` §4.5 已同步。

**Q26 快捷反馈作废与原子切换。** 取消勾选即作废，不永久删除。互斥切换提交 `replaces: {quickFeedbackId, baseVersion}`。同一事务内校验：原反馈属于当前计划项、仍然有效、版本与用户确认时一致、确属互斥类型；校验通过后作废旧反馈并创建新反馈，任一步失败整体回滚；不静默覆盖其他标签页之后的修改。

**Q27 计划外活动可以不填时段。** 没有有效且已结束的时段时 `actualSeconds` 为 `null`。原补录表单仍可要求起止时刻；新增的计时入口支持先建活动再计时。不为计划外活动新增执行状态。

**Q28 计划外活动永久删除预览。** 保留独立的预览与执行 operation。预览含合法删除范围、阻断原因、关联记录与自由文本残留提示；执行时重新校验影响范围与预览依据。通用预览依据的传递机制由 ticket 49 定稿，本模块复用。

**Q29 草稿计划项删除冲突（补充草稿身份校验）。**

1. 目标项在基准版本之后有字段变化时返回 `VERSION_CONFLICT`，`operation: DELETE`，只列实际变化的字段，不把删除表示为所有字段置空。
2. 目标项已在同一份草稿中被删除，且确认它存在于请求所依据的基准修订时，直接返回当前草稿。
3. 不存在、属于其他草稿或从未出现在基准修订中的计划项返回 404，不视为删除成功。
4. 草稿已被拒绝或被另一份草稿取代时返回 `DRAFT_CHANGED`。

**Q30 重复确认复盘。** 不同幂等键的重复确认返回 409 `DAY_REVIEW_ALREADY_CONFIRMED`，附首次确认时间（`Problem.dayReviewConfirmedAt`）；相同幂等键与相同请求的重放返回原来的 201，不重复写入。

**Q31 永久删除的幂等重放（公共 schema 改动）。**

1. 已成功的永久删除，用相同幂等键和相同请求重放时，返回原成功状态码与 `Result<Void>`。
2. 普通写入成功后资源被永久删除，再重放该写入返回 410 `RESOURCE_DELETED`。
3. 同一幂等键对应不同请求返回 422 `IDEMPOTENCY_KEY_REUSED`。
4. 完成认证与渠道校验后先识别合法重放，不能先因资源不存在而返回 404 或 410。
5. 重放不再次执行业务写入、审计或其他副作用。
6. 永久删除后保留的幂等元数据不含被删内容。

`IdempotencyKey` 说明与 `schema.md` §4.6 已同步。

**Q32 时段冲突定位（公共 schema 改动）。** `SegmentConflict` 增加必填的 `segmentId`、`ownerId`，保留对象类型、业务日期、时段与状态；前端用真实 ID 定位对象，不按名称猜测。

**Q33 排程冲突错误码。** 422 `SCHEDULING_CONFLICTS`：MCP 提交的草稿内容有冲突，调整后重新提交。409 `SCHEDULING_CONFLICTS_UNRESOLVED`：当前草稿有未解决冲突，不能发布。两者共用 `Problem.schedulingConflicts`（`SchedulingConflictVO`）。Web 可带冲突保存草稿的规则不变。

**Q34 补录或恢复时段时的执行状态。**

1. 未开始的计划项新增或恢复有效时段时，同一事务内改为进行中。
2. 为计划项补录时携带执行层 `baseVersion`；恢复时段校验时段版本，并在事务内检查承载对象的当前状态与有效时段。
3. 自动改变状态时同步更新执行层版本与字段修订。
4. 补录或恢复历史时段不恢复「已完成」「未完成」的计划项。
5. 任一步失败整体回滚。
6. 成功响应为 `Result<ExecutionSegmentVO>`，不含执行状态；前端刷新聚合读取获得最新状态。

**Q35 计划外活动不增加执行状态。** 只有计划项有执行四态；「标为已完成」与「标为已完成并同时确认任务完成」只适用于计划项。关联任务的计划外活动直接使用 ticket 49 的 `completeTask` 与任务完成预览，不改 `unplanned_activity` 表。第一轮 Q8 中的「活动」按此理解。

**补充约束：草稿身份与版本一致性。**

1. 针对已有草稿的写入同时绑定 `draftId` 与 `baseDraftVersion`。
2. 新建草稿时两者都为 `null`，并校验不存在活动草稿。
3. 整份替换、发布、拒绝与草稿计划项增删改都遵守。
4. 草稿 ID 不匹配时返回 `DRAFT_CHANGED`，不允许修改新草稿。
5. `DraftChanged` 表达请求的草稿及其当前状态、当前活动草稿的身份与版本（没有活动草稿时为 `null`）、最近一次修改与最近 AI 修订时间。
6. `replaceDraft` 检查 `planItemId` 属于该草稿的修订，同一请求内不得重复，不得非法复用历史身份。
7. 草稿计划项与发布、拒绝的路径改为 `/api/drafts/{draftId}/…`；DELETE 的版本用查询参数。

**补充约束：接口清单与模型一致性检查。** 写入前逐项检查，结果见下方验证：

1. `Result<T>` 与 `Result<Void>`。
2. DTO/VO 命名。
3. 运行中时段的 `endedAt` 可为 `null`（`ExecutionSegmentVO` 不复用要求两端都有的 `TimeRange`）。
4. 每个 operation 按实际效果选择版本域。
5. 没有 `Object`、`Map` 或 `any`。
6. 同一错误码只对应一个状态码，细节结构一致。
7. 核对画板、页面 Answer、业务规则与数据库。

**写入时相对第二轮清单的细化（依据已定规则，未改变已确认的决定）。**

1. 草稿写入路径按补充约束 7 改为 `/api/drafts/{draftId}/items`、`/items/{planItemId}`、`/publish`、`/reject`；`replaceDraft` 仍为 `PUT /api/days/{businessDate}/draft`，请求体带 `draftId` 与 `baseDraftVersion`。
2. 按补充约束 4，删除 `DRAFT_NOT_EDITABLE`：草稿已拒绝、已发布或被取代时返回 `DRAFT_CHANGED`，已过期返回 409 `DRAFT_EXPIRED`。
3. `ACTIVITY_NOT_LINKED_TO_TASK` 改名为 `NOT_LINKED_TO_TASK`，也用于未关联任务的计划项调用 `completePlanItemWithTask`。新增四个错误码：
   - 422 `INVALID_TIME_RANGE`：结束不晚于开始，或晚于当前时刻；
   - 422 `FIELD_NOT_APPLICABLE`：生活计划项只有状态、时段与备注（06 Q16.3、ticket 28）；
   - 409 `TASK_CHANGED`：组合完成时任务版本已变化；
   - 422 `TASK_NOT_COMPLETABLE`。
4. Web 新增或修改草稿计划项、新增正式计划项时，选到不可排程的任务照常保存，以 `NOT_SCHEDULABLE` 排程冲突报告（05 Q15.6、03 Q8）。422 `TASK_NOT_SCHEDULABLE` 只用于 `replaceDraft`。第二轮清单曾把它列在 `createDraftItem` 下，与 05 Q15.6 不符，已按规则更正。
5. 为满足「不能用 Object 或 any」，`VersionConflictField.currentValue/proposedValue` 由「任意 JSON」改为类型化的 `FieldValue`（`type` + 按类型的值块，含 `TimeRange`、`DispositionVO`、`EntityRef`）；`VersionConflict` 增加 `operation`（`MODIFY`/`DELETE`）。这是公共 schema 改动。
6. `DependencyConflictDetailVO.predecessorCancelled` 落实 05 Q17「依赖已取消」标记（ticket 15 Comments 遗漏项）。
7. `Problem` 新增细节块：`schedulingConflicts`、`executionFacts`、`conflictingQuickFeedback`、`dayReviewConfirmedAt`。`segmentConflicts` 也用于 `TIMER_RUNNING` 与 `RUNNING_TIMER_CHANGED`。
8. 每个 operation 带 `x-problem-codes`（各状态码下可能的错误码），`ProblemCode` 带 `x-status`（每个后端错误码唯一的状态码）。新增检查脚本 [contract-checks.py](../assets/contract-probe/tools/contract-checks.py)，供 ticket 49–52 与 20 复用。
9. 依赖 ticket 49 的部分：
   - `completePlanItemWithTask` 先只绑定 `taskBaseVersion`，任务完成预览依据字段待 ticket 49 回填；
   - `TaskCompletionResultVO` 可由 ticket 49 扩展；
   - `deleteUnplannedActivity` 的预览依据参数待 ticket 49 回填；
   - 回填前，删除事务仍重新校验阻断项与范围。
10. 生活计划项的 `title` 读取时派生，见覆盖对照「待对账事项」1。

**必测用例（实现切片）。**

1. 拒绝草稿 A 后创建版本号相同的草稿 B，再提交针对 A 的任意草稿写入：返回 `DRAFT_CHANGED`，`requestedDraftId` 为 A，`currentDraftId` 为 B，B 不变。
2. 停止并开始：`stopRunningSegmentId` 与实际运行中的计时不符，或新计时校验失败时整体回滚，旧计时仍在运行。
3. 永久删除的同键重放返回原来的 200；普通写入的资源被永久删除后同键重放返回 410；认证与渠道校验之后先识别重放，再做存在性校验。
4. 快捷反馈互斥切换：被替换项的版本已变化或已作废时整体回滚。
5. 组合完成：任务完成失败时执行状态与计时都回滚。
6. 无效 Bearer 返回 401 并带 `WWW-Authenticate`，不回退为 Web；有效令牌调用 Web 专属 operation 返回 403 `CHANNEL_FORBIDDEN`。

**下游。**

- [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md)：预览依据回填（组合完成、计划外活动删除）、`TaskCompletionResultVO`、共用的 `FieldValue`、`EntityRef`、`NotSchedulableReason`、`ResidualTextMatchVO` 与检查脚本。
- [契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md)：复习达标动作与 `ReviewRoundVO`、`listActivityTags`、`listDueRepetitions`。
- [契约草案：stats 与 audit](51-contract-stats-audit.md)：`HistoryEntryVO`。
- [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md)：永久删除的快照残留报告。
- [契约对账与冻结](20-contract-freeze.md)：设计缺口与待对账事项。

**第二轮验证。**

- **Verified**：Redocly 2.78.0 用四条自定义规则 lint 最终契约，0 个 error，1 个 warning（既有的 `info-license`）；反向夹具仍报 13 个 error。
- **Verified**：`contract-checks.py` 检查最终契约通过，共 49 个 operation、159 个 schema、9 个 MCP 工具；只剩 6 个属于 ticket 49 与 51 的占位 VO（PENDING）。向契约副本注入 4 处错误，全部检出：请求体不是 DTO、写入缺幂等键、错误码状态不一致、空对象。
- **Verified**：openapi-generator 7.27.0（探针配置副本，Java 25，离线）生成并编译通过。`schemaMappings` 由 `result-mappings.py` 推导，共 19 条 `*Result` 映射加 `ResultCode`。49 个 endpoint 全部返回 `com.planloom.common.result.Result<…>`，5 个永久删除返回 `Result<java.lang.Void>`。本 ticket 的模型中没有 `Object`；`Object` 只出现在 ticket 49 的 `GoalDetailVO` 占位字段上。
- **Verified**：Orval 8.48.0 生成 Web（react-query）、MCP fetch 与 zod，`tsc` 通过；本 ticket 的模型中没有 `any`、`unknown`，zod 中没有 `z.any` 或 `z.unknown`。`DraftVOResult.data` 生成为 `DraftVO | null`，`ExecutionSegmentVO.endedAt` 为 `string | null`，可空枚举含 `null`。
- **Verified**：`schema-draft.sql` 用锁定版本重新经 Flyway 加载（Flyway 12.4.0 + sqlite-jdbc 3.53.4.0，mp-probe 副本，Spring Boot 测试离线运行）：49 张表、73 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空，`draft_revision` 三态 CHECK 拒绝 3 种非法组合；`constraints.sh` 90 个场景通过。
- **Unverified**：
  - 全部 Spring 与 MyBatis-Plus 事务、Service、Mapper 行为，包括渠道校验、幂等重放顺序、原子切换与组合完成的回滚、按字段冲突检测与草稿身份校验。
  - 生成代码在运行时的序列化与校验（本轮只做了编译和类型检查）。
  - MCP 适配与 Codex 实际调用。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第二轮（2026-11-18 用户决定）：已回填 `deleteUnplannedActivity` 的 `previewBasis` 查询参数、`CompletePlanItemWithTaskDTO.taskPreviewBasis` 与两处 409 `PREVIEW_OUTDATED`；`TaskCompletionResultVO` 增加必填的 `task: TaskVO`；`TASK_NOT_COMPLETABLE` 改为 409（Q22），取代本 ticket 第二轮「写入时细化」第 3 条中的 422。
