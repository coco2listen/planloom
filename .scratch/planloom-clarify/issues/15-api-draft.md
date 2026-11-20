# 15: API 草案与 MCP 工具映射

Type: grilling
Status: resolved
Blocked by: 14, 27, 28, 29

## Question

用 api-design 与 contract-first 设计接口、DTO、响应结构与错误码，写出 docs/contracts/openapi.yaml 草案；按 F65/F66 的允许范围列出 MCP 工具，并用 x-mcp-tool 标注映射到 operation（不得包含发布、永久删除、确认完成等禁止操作）。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q3、Q8、Q9、Q13、Q15：MCP 只能创建与查询待确认变更，不提供确认工具；错误码含 `VERSION_CONFLICT`（含当前值、拟写入值与版本）、`PENDING_CHANGE_EXISTS`、`NOT_INITIALIZED`；Web 直接操作与确认复用同一后端校验与事务逻辑（Q11）。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q3、Q5、Q7、Q8、Q11：错误码 `PLAN_ALREADY_PUBLISHED`、`VERSION_CONFLICT`；发布携带草稿版本并保证幂等与事务一致；Web 与 MCP 共用排程冲突定义与报告结构（Web 保存附报告、MCP 拒绝）；日界与业务时区修改的影响预览与生效日期计算。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q5、Q8、Q15、Q16、Q18、Q21、Q24：开始、停止计时与人工补录接口；时段重叠、跨业务日归属、未来日期操作及删除有执行事实的计划项须返回明确错误（重叠时返回冲突时段）；MCP 可读全部执行事实，执行侧只能写处置意愿且须指定计划项或关联任务的计划外活动，限制由后端校验保证；处置意愿适用同字段冲突规则。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q4、Q8、Q10、Q11、Q14、Q15：MCP 写入权限表见该 ticket Q11（目标完成、里程碑达成、任务完成及其撤销、成果证明、归档、永久删除均无 MCP 工具）；目标恢复、规则停用与恢复、重大路线变更、历史归属更正走待确认变更，权限由后端按结构化业务效果判定；阶段切换在一个事务内完成并在确认时重新校验成果证明与被引用任务的完成状态；「是否已开始」与「可排程」由后端派生，Plan Tomorrow 写入不可排程任务时拒绝；永久删除返回阻断项清单。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q16–Q20：历史归属更正有 MCP 待确认变更与 Web 直接操作两个入口，确认时重新校验；「依赖已取消」作为「依赖不满足」冲突内的标记；阶段切换只在目标进行中时可确认，已取消目标的下级对象拒绝写入；目标删除返回预览清单（将删除的阶段、里程碑、成果条件与将解除的任务归属）。
- 来自 [作息、规则与复习](06-schedule-rules-review.md) Q4、Q9、Q11、Q25、Q30：MCP 只读有效作息、可分配预算、规则（按范围匹配返回）与复习序列派生值（当前轮次、到期日、逾期天数、历次完成日期），不提供作息、间隔、序列状态、达标的写入工具；「需要复习」随任务普通属性写入、完成后锁定。Q14、Q31：区分「作息未配置」与零预算，MCP 草稿写入返回「作息未配置」原因。Q15、Q19、Q22：排程冲突新增「缺少必要休息」判定口径与「不可排程」类型，复习计划项按复习可排程校验、未到期拒绝，发布时以最新状态重新校验。Q20、Q21、Q23、Q24、Q27、Q28：复习达标确认与撤销须幂等、按轮唯一、校验轮次顺序与到期日，作废或删除承载记录时校验引用。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md) Q8、Q9、Q12、Q14：MCP 在服务停止时返回 `SERVICE_UNAVAILABLE` 并提示 `planloom start`（由 MCP 进程本身生成，不经后端）；最小化的健康检查端点（运行状态与 Planloom 服务标识，不含业务数据，无需令牌）；每个 operation 标注渠道权限，Web 专属操作（发布、确认待确认变更、复盘确认、永久删除、复习达标、任务完成与目标达成确认等）拒绝 MCP 令牌；Web 写入须带 CSRF Token，不用 GET 修改；快照设置、手动生成、最近生成结果，以及启动方式读取与切换（含「无法识别」状态）的接口；永久删除的响应须能报告快照残留警告（Q3.6）；「结果待核实」依赖幂等标识，重试时返回原结果。
- 来自 [技术选型确认](13-tech-selection.md) 第一轮 Q8、Q9、Q11：`/settings` 的「AI 集成」需要接口：读取 Claude Code 与 Codex 各自的 MCP、Skill 安装状态（含冲突与失败原因），以及「一键安装全部」与按客户端安装；这些属于 Web 专属写入（CSRF 与来源校验，拒绝 MCP 令牌），安装须幂等、不覆盖已有配置，响应返回安装后实际读到的配置核验结果。安装配置与任何响应都不得包含 MCP 令牌；未初始化阶段的初始化接口同样受请求防护。
- 来自 [技术选型确认](13-tech-selection.md) 第二轮 Q18：「AI 集成」安装接口的请求只接受受支持客户端（Claude Code、Codex）与集成类型（MCP、Skill）的枚举值，不接受自由路径或命令参数；响应报告冲突、失败原因与安装后核验结果，不含 MCP 令牌。
- 来自 [技术选型确认](13-tech-selection.md) 第三轮 Q24–Q26：每个 OpenAPI tag 对应一个后端业务模块与一个前端 feature（`openapi-generator` 按 tag 生成 `*Api` 接口），tag 名即模块名，唯一清单见 [代码结构与复用规范](../../../docs/engineering/code-structure.md) 第 2 节；公共响应结构与错误格式（例如是否采用 Spring `ProblemDetail`）在本 ticket 决定，`common/result/` 只承载契约规定的结构。HTTP 请求与响应直接使用生成模型，不另写同形 DTO/VO（见 [代码结构与复用规范](../../../docs/engineering/code-structure.md)）。
- 排序调整（2026-11-15，用户确认）：新增阻塞 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md)。写入接口与错误码依据 [数据库设计](14-database-design.md) 与业务规则；读取接口按 `day-plan`、`day-draft`、`goal-detail` 三个核心页面的实际数据需求设计（每页需要的数据与聚合方式），避免按表 CRUD 设计后在 [契约对账与冻结](20-contract-freeze.md) 时返工；其他页面的数据需求仍在契约冻结时对账。
- 来自 [数据库设计](14-database-design.md) 第一轮至第三轮：
  - 雪花 ID 在契约中一律为十进制 `string`（请求、响应、路径参数与嵌套引用）。
  - 写入请求携带 `baseVersion` 与 `Idempotency-Key`。
  - `VERSION_CONFLICT` 含当前值、拟写入值、当前版本与来源。
  - 同一幂等键配不同请求体时返回 `422`；幂等键对应的资源已永久删除时返回「资源已删除」，不返回原成功状态码。
  - 日界与时区变更的影响预览须列出不能恰好覆盖新区间的作息例外。
  - 普通清除（估计进度、执行位置、问题、处置意愿）与永久删除（执行备注、执行时段、计划外活动、快捷反馈）是不同 operation。
  - 计划外活动的作废与恢复须返回冲突时段。
  - 目标删除预览须包含作废时段的物化归属造成的阻断。
  - `pending_change` 的 `payload`、`preview` 引用其他实体时只放标识，名称在读取时解析。
  - 实际耗时为空表示「未记录耗时」，响应不得把它填成 0。
- 来自 [数据库设计](14-database-design.md) 定稿（结构以 [schema.md](../../../docs/design/database/schema.md) 为准）：作息例外时段的首段开始、末段结束可为「业务日起点 / 终点」锚定（存储为 NULL），契约须能表达锚定与可选的显式偏移；日界与时区变更预览按例外逐个返回无效、重叠、缺口或不能覆盖的原因；图结构写入（依赖、父子、阶段先后、决策依赖）成环或指向祖先、后代时返回明确错误；统计实际耗时为空即「未记录耗时」。
- 来自 [数据库设计](14-database-design.md) 补记（自由文本残留）：永久删除在界面与契约中称为「删除对象及其关联数据」；删除预览响应须包含自由文本残留列表（记录类型与标识、字段、必要的文本片段）和固定说明「名称子串匹配可能遗漏简称、旧称、代称或间接引用，未发现匹配不代表不存在残留；部分历史记录只读，删除后其中文字仍可能显示」；残留提示不阻断删除，确认后照常执行；片段只用于展示，不写入任何历史记录。匹配范围见 [schema.md](../../../docs/design/database/schema.md) 第 4.8 节。
- 阻塞调整（2026-11-15，用户确认）：核心页面改为 `goal-detail` 先行复现、`day-plan` 与 `day-draft` 在 OpenPencil 中直接设计，阻塞由 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md) 改为 [day-draft 设计](27-day-draft-design.md)（其前置为 [day-plan 设计](26-day-plan-design.md)），使读取接口仍以三个核心页面的定稿设计为依据。
- 来自 [day-draft 设计](27-day-draft-design.md)（已定稿，以其 Answer 为准）：草稿读取接口须返回
  - 差异基准：最近一次 AI 整份替换之前的那个修订（用户决定，细化 [日计划生命周期](03-daily-plan-lifecycle.md) Q13.1）；草稿从未被 AI 更新过时不返回差异，页面不显示差异开关。
  - 每个计划项的差异：类型（新增、删除、移动、字段变化）、来源渠道（AI / Web）与原值（原时段、原关联任务或活动标签）；删除的计划项也要返回，供页面留在原位置显示。
  - AI 取舍理由所属的 AI 修订及其时间（容量、未安排的任务及原因、各计划项理由）。
  - 最近一次 AI 更新的时间，以及之后是否有 Web 修改；界面不显示内部修订序号，修订 ID 与草稿版本仍用于版本校验与历史追踪。
  - 排程冲突报告的每条冲突须带涉及的计划项与时段（用于「定位到计划项」）。
  - **Unconfirmed**：基准之后 AI 与 Web 都改过同一计划项时，差异标记显示哪个来源（暂按最后写入者），由本 ticket 决定。

- 2026-11-16 来自 [day-draft 状态变体](29-day-draft-state-variants.md) 的用户决定，影响草稿相关接口（day-draft 的页面确认以该 ticket 为准，故加入 Blocked by）：
  1. Web 修改草稿的单个计划项：请求带所基于的草稿版本；后端按 `plan_item_id` 比较该修订与最新修订得出变化字段，与本次提交字段取交集，交集为空则合并为新修订，非空则返回与其他实体相同结构的 `VERSION_CONFLICT`（当前值、拟写入值、当前版本、来源）。AI 整份替换仍是任何版本变化都冲突。
  2. 草稿读取模型需提供：差异基准（最近一次 AI 整份替换之前的修订）与当前内容；每个计划项的差异类型（新增、删除、移动、字段变化）、原值与来源（AI / Web）；草稿是否被 AI 更新过（否则不显示差异开关）；按字段的修订推导事实（该字段在最近一次 AI 更新前被 Web 修改过，AI 更新后保持或改动了它）；排程冲突报告；AI 取舍理由及其来源修订的时间与类型（生成 / 更新）。界面不显示内部修订序号。
  3. 发布：以草稿版本为前置条件，版本已变化时拒绝并要求重新审核；重试沿用原幂等标识，不重复发布（03 Q5）。
  4. 拒绝：理由选填（03 Q4）。
- 2026-11-16 来自 [day-review 状态变体](42-day-review-state-variants.md) 的用户决定 1，影响执行时段写入接口：补录、记录计划外活动、修改时段、撤销作废与恢复计划外活动被时段重叠拒绝时，错误详情逐条返回冲突时段的类型（已结束 / 运行中）、所属对象类型（计划项 / 计划外活动）与名称、业务日期、开始时刻，已结束时段另返回结束时刻；前端据此区分「与已结束执行时段重叠」与「与运行中计时重叠」，见 [执行时段冲突反馈规范](../../../docs/design/frontend/execution-segment-conflict.md)。修正运行中计时的结束时刻只校验结束时刻晚于开始时刻。

## Answer

### 第一轮（Q1–Q18，2026-11-18 用户确认）

用户以最终决定文本确认，与此前回复冲突处以该文本为准。统一响应包装与模型命名是不可降级的架构约束，见 [ADR 0012](../../../docs/adr/0012-result-wrapper-and-api-model-naming.md)；契约骨架为 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml)。

**Q1 本 ticket 范围。** 本 ticket 负责全局约定、MCP 工具清单与映射规则、`day-plan`、`day-draft`、`goal-detail` 的读取模型，以及契约骨架。其余 operation 按业务模块拆成后续 ticket（[契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 至 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md)，串行），前置为 [契约生成探针](47-contract-codegen-probe.md)；全部模块完成并在 [契约对账与冻结](20-contract-freeze.md) 对账通过后才能冻结。

**Q2 写入结果按业务效果区分状态码。** 同一写入 operation：`200` 业务变更已生效；`201` 资源已创建；`202` 已生成待确认变更，需用户在 Web 确认。所有成功响应都用 `Result<T>`。若生成器无法处理 `200` 与 `202` 的不同 `data` 类型，改用类型化的 `WriteOutcomeVO` 作为 `Result<WriteOutcomeVO>` 的 `data`（明确的 `outcome` 与对应数据字段）。不得因此取消 `Result`、丢失真实状态码或新增重复的 propose operation。

**Q3 统一响应包装（不可降级）。** `com.planloom.common.result` 定义 `public record Result<T>(ResultCode code, String message, T data)`。

1. 所有业务 API 的成功响应用 `Result<T>`：单对象、列表、分页结果、页面聚合模型与待确认变更。
2. 不返回业务数据的成功操作用 `Result<Void>`，`data: null`，不用 `204` 绕过包装；HTTP 协议本身禁止响应体的情况除外。
3. 不用 `ApiResponse<T>`、独立包装类或其他结构替代 `Result<T>`。
4. 错误用 RFC 9457 `application/problem+json` 与契约生成的 `Problem` 模型：稳定的问题类型 URI、业务错误码 `code`、类型化细节字段。
5. 全局异常处理统一返回错误，覆盖业务异常、参数校验、JSON 解析与 Spring Security 拒绝。
6. 保留真实 HTTP 状态码，不统一返回 `200`；不向客户端暴露堆栈、令牌、数据库路径等敏感信息。

示例：`{"code":"SUCCESS","message":"操作成功","data":{"id":"10001","name":"Java 后端"}}`。

**Q4 PATCH 三态语义。** 修改用 `PATCH`（`application/json`）+ `jackson-databind-nullable`：字段缺失不修改，显式 `null` 普通清除，具体值更新；不允许清除的字段收到 `null` 返回校验错误。前端只提交实际修改的字段；请求中出现的业务字段即「本次提交字段」，用于与 `field_revision` 取交集判定同字段冲突，`baseVersion` 等控制字段不参与。幂等请求比较须区分字段缺失与显式 `null`。计划层与执行层分别使用独立版本号；普通清除不代替永久删除（永久删除仍是独立 operation）。

**Q5 渠道权限标注。** 有 `x-mcp-tool` 的 operation 允许 MCP 令牌，未声明的业务 operation 不允许 MCP 调用，不另设 `x-channel`。

1. 声明 `csrfHeader` 与 `mcpBearer`，operation 的 `security` 与实际安全策略一致。
2. CSRF Token 只用于 Web 请求防护，不是身份凭据；GET 等安全方法不加 CSRF 要求。
3. 保留只监听本机、Host、Origin、`Sec-Fetch-Site` 等既定约束。
4. 无效 MCP 令牌不得回退为 Web 渠道。
5. Service 按实际业务效果决定直接执行还是生成待确认变更。
6. Redocly 规则校验标记一致性，真实 HTTP 测试验证权限限制。

**Q6 路径。** 前缀 `/api/`，不带版本段；资源名复数 kebab-case；版本由 `info.version` 与契约 git tag 管理。

**Q7 数据表示。** ID 为雪花 ID 的 `string`；JSON 字段 camelCase；枚举 UPPER_SNAKE（与数据库一致）；时刻为 RFC 3339 UTC 字符串；业务日期 `YYYY-MM-DD`；本地时刻 `HH:mm`；作息例外本地日期时刻与锚定遵守 ADR 0001 与 [schema.md](../../../docs/design/database/schema.md)；实际耗时为整数秒，预计耗时与配置时长为整数分钟。后端按原始精度计算、不逐条提前取整；前端统一处理分钟级展示与取整余数，保证可加总的统计分组与合计一致。多目标共享投入遵守全局去重；未记录耗时为 `null`，不填 0。

**Q8 列表。** 业务对象列表不分页，历史记录用游标分页；都在 `Result` 内，`data` 为 `{items, total}`，历史记录另带 `nextCursor`（普通列表不含）。游标基于稳定排序字段 + 唯一 ID，为不透明字符串；`total` 是当前查询条件下的匹配总数。页面聚合模型内部的数组不再包装。

**Q9 MCP 工具命名。** 工具与 operation 一一对应；工具名由 `operationId` 转为 snake_case、动词开头、不加 server 前缀（`getDayPlan` → `get_day_plan`）。工具描述与参数 `description` 用英文，面向人的 `summary` 用中文；工具描述须准确说明直接执行、待确认变更与 Web 专属的适用条件。

**Q10 契约文件。** 单文件 `docs/contracts/openapi.yaml`，按业务模块分段；不维护多份契约，不开发合并工具。后续模块 ticket 串行修改，协调公共 schema，避免并发会话互相覆盖。

**Q11 Java 侧统一映射到 `Result<T>`（不可降级）。** 契约可为每种 `data` 定义具体响应 schema（如 `GoalDetailVOResult`），只用于准确描述 HTTP 契约；生成的 Java 接口必须是 `ResponseEntity<Result<GoalDetailVO>> getGoalDetail(String goalId)`。

1. `Result<T>` 是后端唯一的成功响应包装类；不生成或使用 `GoalVOResult` 等独立 Java 包装类。
2. 优先用 OpenAPI Generator 原生配置；不行时允许最小化定制 Mustache 模板或生成机制，纳入版本管理与回归验证。
3. 不用 `Result<Object>`、原始类型 `Result`、无约束 Map、`any` 或不安全转换绕过泛型。
4. `200`/`202` 冲突时可用 `WriteOutcomeVO`，外层仍为 `Result<T>`。
5. 前端生成类型、Zod 校验、MCP 响应转换与实际 HTTP 响应必须与契约一致；不手改生成代码。
6. 探针失败时继续寻找方案并标为技术阻塞，不取消 `Result` 或退回独立包装类。

**Q12 契约生成探针。** 新建 AFK task ticket [契约生成探针](47-contract-codegen-probe.md)，作为各模块契约草案的前置；用锁定版本的真实工具链验证 10 项（见该 ticket），不用 Fake Model，不凭文档宣称兼容。

**Q13 前端 HTTP 层。** `lib/http.ts`（Orval fetch mutator）统一处理请求、CSRF 请求头与 `Problem` 错误；成功响应保留契约声明的完整包装，业务代码经生成类型访问 `data`；保留状态码与响应类型的对应，mutator 不隐式解包；不引入 Axios。

**Q14 `ResultCode`。** 枚举 `SUCCESS`（操作成功）、`PENDING_CHANGE_CREATED`（已生成待确认变更）。Web 与 MCP 按 HTTP 状态码与类型化业务结果判断执行状态，错误按 `Problem.code` 处理；`message` 是中文展示文本，不参与逻辑。

**Q15 命名规范。** DTO 后缀 `DTO`、VO 后缀 `VO`、Entity 不加后缀、Controller/Service/ServiceImpl/Mapper/Converter 各用对应后缀（表见 [代码结构与复用规范](../../../docs/engineering/code-structure.md) 第 3 节）。生成模型：请求顶层与请求专属嵌套模型用 `DTO`，响应顶层与响应专属嵌套模型用 `VO`；请求与响应共用的值对象、枚举、`Problem` 及其细节模型、响应 schema 不强制后缀；后缀直接写在 schema 名中，不用全局 `modelNameSuffix`；不为命名形式重复定义同形模型。

**Q16 分包。** 继续按业务模块分包。生成的 DTO/VO 只在 `com.planloom.generated.model`（实际输出 `target/generated-sources/openapi/`）；模块下的 `model/dto/`、`model/vo/` 只放确有必要的非生成模型；`common/result/` 放 `Result.java` 与 `ResultCode.java`；不重复手写生成的 DTO/VO，不预建空目录、接口与抽象类。

**Q17 MCP 响应转换。** HTTP API 用 `Result` 包装；MCP 作为协议适配层可以转换，但不得丢失业务语义：读取工具直接返回业务 `data`；写入工具用结构化 `outcome` 区分 `APPLIED` 与 `PENDING_CHANGE`，待确认时返回对应数据并提示需在 Web 确认，不把 `202` 视为变更已生效；业务错误保留 `Problem` 的 `code` 与类型化细节，以 MCP `isError: true` 返回；不依靠自然语言消息判断成败；工具执行与验收只用真实 Codex。

**Q18 ADR。** 新建 [ADR 0012](../../../docs/adr/0012-result-wrapper-and-api-model-naming.md)，ADR 0006 增加引用。

**Unverified**（由 [契约生成探针](47-contract-codegen-probe.md) 实测）：`Result<T>` 的 Java 映射方式；`200`/`202` 双 schema 的生成结果；`problem+json` 与 `openapi-request-validator-mockmvc`；任意 JSON 值字段；Jackson 3 + `JsonNullable` 的 PATCH 三态；OAS 3.1 可空类型；Orval、TanStack Query、Zod 对包装类型的生成；mutator 返回类型与运行时一致；DTO/VO 命名落到生成结果；MCP 三类响应转换。

> 2026-11-18 更新：以上各项已由 [契约生成探针](47-contract-codegen-probe.md) 实测，除 `200`/`202` 不同 `data` 在 Java 须改用 `WriteOutcomeVO`（Q2 已批准的备选）外均 Verified，结果与必需配置见该 ticket 的 Answer；浏览器 CSRF 路径仍 Unverified。

### 第二轮（Q19–Q25，2026-11-18 用户确认）

全部选择方案 1，并附用户补充约束。

**Q19 页面聚合读取。** 每个页面一个任务导向的聚合读取，首屏与右栏详情所需数据直接返回，完整历史按需另读。

1. 一次聚合读取的查询在同一个读事务内完成，数据来自一致的数据库快照。
2. 同一次请求用统一的当前时刻判断业务日期、冻结状态与可用操作。
3. 批量查询与必要的 Mapper XML，避免逐个计划项查询的 N+1。
4. 不为聚合读取新增持久化表、CQRS 框架或复杂缓存。

> 2026-11-19 更新（[契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第一轮 Q1，用户确认）：设置页是本条的明确例外，按卡片拆成五个读取（`getBusinessDaySettings`、`getRuntimeStatus`、`getSnapshotStatus`、`getPlanningSpace`、`getIntegrationStatus`），因为运行配置与 AI 集成依赖 launchctl 与外部安装器，不能放进数据库读事务；数据库读取仍保证事务内一致。

**Q20 核心页面与顶栏的读取 operation。**

| operation | 路径 | 响应 | 顶层组成 |
|---|---|---|---|
| `getDayPlan` | `GET /api/days/{businessDate}` | `Result<DayPlanVO>` | 业务日（起止时刻、过去/今天/未来、是否冻结、`allowedActions`）、正式计划摘要（版本号、发布时间，没有时缺省）、草稿摘要、活动轨（有效作息时段与固定占用）、`items[]`（计划层、执行层、该项排程冲突、AI 安排理由、`allowedActions`）、计划外活动、执行状态计数、运行中计时（可能属于其他业务日） |
| `getDraft` | `GET /api/days/{businessDate}/draft` | `Result<DraftVO>` | 状态与草稿版本、最近 AI 修订类型（`GENERATED`/`UPDATED`）与时间、之后是否有 Web 修改、当前 `items[]` 与已删除项、按字段的差异条目、用户裁决标记、排程冲突（附计划项与时段）、AI 取舍理由（容量快照、未安排任务及原因、各项理由、来源修订时间与类型）、`allowedActions`；从未被 AI 更新时差异相关字段缺省 |
| `getGoalDetail` | `GET /api/goals/{goalId}` | `Result<GoalDetailVO>` | 页头与七项属性、本目标的待确认变更、阶段路线（退出条件与成果证明）、里程碑（条件、证明、预计时间）、进度（阶段/里程碑/任务分段计数，累计与本月投入，秒）、最近两条变更历史、`allowedActions` |
| `getAppShell` | `GET /api/app-shell` | `Result<AppShellVO>` | 是否已初始化、当前业务日期、目标与规则的待确认数量 |

1. 遵守 `Result<T>` 与 VO 命名。
2. 读取未来日期不产生写入副作用，不因查询固化未来业务日。
3. 正式计划层与执行层分别返回自己的版本号。
4. 日计划与复盘需要的计划外活动不得遗漏，字段归属由 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 核对。
5. 完整历史经 `audit` 模块按需读取。
6. 前端单独维护 AppShell 查询，相关操作成功后刷新徽标数量与业务日期。
7. 未初始化时 `getAppShell` 正常返回初始化状态，不依赖尚未建立的业务表。
8. 字段级 schema 必须覆盖已定稿的页面需求，不擅自增删功能。

**Q21 状态转换用独立动作 operation。** 如 `POST /api/goals/{goalId}/pause`、`/resume`、`/cancel`。`PATCH` 只改普通业务字段，DTO 中没有 `status`，不能借普通更新绕过状态转换约束或 Web 确认。每个动作明确业务效果、前置条件、允许渠道与是否生成待确认变更；Service 负责状态转换、业务条件与事务一致性；遵守 `baseVersion` 与 `Idempotency-Key`；不引入状态机框架。

**Q22 Web 专属影响预览。** 形如 `POST /api/goals/{goalId}/cancel/preview`，请求体与执行相同，返回 `Result<对应PreviewVO>`。

1. 预览不修改业务数据、不写修订记录、不需要 `Idempotency-Key`。
2. 执行接口携带必要的版本信息与预览依据，不能只校验主目标对象的 `baseVersion`；涉及多个关联对象的重大操作，执行时在同一写事务中重新检查相关对象版本、影响范围与业务条件，能发现预览之后新增或删除关联对象造成的范围变化。
3. 执行时的业务影响与已确认预览有实质差异时拒绝执行，要求重新预览。
4. 预览不是执行授权凭证，后端仍重新校验渠道权限与业务条件。
5. 永久删除预览继续包含自由文本残留提示与已确认的隐私边界。
6. 复用待确认变更的影响计算，不维护两套影响分析逻辑；不引入审批框架，不为预览新增表。
7. 预览依据的传递方式由模块契约 ticket 确定，以保证确认内容与实际业务效果一致为准。

**Q23 MCP 工具清单（名称与范围定稿，参数与 schema 由模块 ticket 落地）。**

读取工具（Web 与 MCP 共用）：

| 模块 | 工具 |
|---|---|
| settings | `get_health`、`get_business_day_settings`（含当前与下一业务日期） |
| dayplan | `get_day_plan`、`get_draft`、`list_draft_revisions` |
| dayreview | `get_day_review` |
| goal | `list_goals`、`get_goal_detail` |
| task | `list_tasks`（含「可排程」筛选）、`get_task_detail` |
| schedule | `get_effective_schedule`（按日期区间返回有效作息与可分配预算）、`list_activity_tags` |
| rule、decision | `list_rules`（按目标与日期匹配）、`list_decisions` |
| repetition | `list_due_repetitions` |
| pendingchange | `list_pending_changes`、`get_pending_change` |
| stats、audit | `get_stats`、`list_entity_history` |

写入工具（`202` 表示 MCP 调用时生成待确认变更）：

| 模块 | 工具 |
|---|---|
| dayplan | `replace_draft`（创建或整份替换） |
| execution | `update_plan_item_disposition`、`update_unplanned_activity_disposition` |
| goal | `create_goal`、`update_goal`、`update_stage`、`create_milestone`、`update_milestone`（提前为普通写入，延期 `202`）、`change_goal_route`（`202`）、`switch_stage`（`202`）、`pause_goal`、`resume_goal`、`cancel_goal`（`202`）、`pause_milestone`、`resume_milestone`、`cancel_milestone`（`202`） |
| task | `create_task`、`update_task`（属性、父子、依赖）、`update_task_attributions`、`pause_task`、`resume_task`、`cancel_task`、`restore_task`、`correct_task_attribution_history`（`202`） |
| decision | `create_decision`、`update_decision` |
| rule | `create_rule`、`update_rule_text`、`change_rule_scope`、`disable_rule`、`enable_rule`（均 `202`） |

> 2026-11-18 更新（[契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第一轮 Q1、Q2，用户确认）：`update_stage` 改名为 `update_phase`，`switch_stage` 改名为 `switch_phase`（阶段统一用 `phase`，不保留别名）；goal 模块新增 `create_phase`（新增未开始阶段且不改变既有阶段关系，普通写入）。各工具的 200/202 归属以 05 Q11 为准。

> 2026-11-18 更新（[契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md) 第二轮 Q8，用户确认）：`list_due_repetitions` 改名为 `list_due_review_rounds`（operation `listDueReviewRounds`），不保留别名；复习相关 operation 与 VO 用 `ReviewSequence`、`ReviewRound`、`ReviewPass`，模块与 tag 仍为 `repetition`。

没有 MCP 工具：发布与拒绝草稿、确认与拒绝待确认变更、复盘确认、完成与达成及其撤销、成果证明、复习达标、归档、永久删除、计时与执行时段、作息、设置、初始化、快照、AI 集成。不设 `get_planning_context`。

1. 工具与 operation 一一对应，名称与数量的调整须经用户确认；模块契约 ticket 逐项核对工具与既有功能、权限规则的覆盖关系，发现真实遗漏时提出确认，不擅自增加。
2. 写入工具按实际业务效果校验权限，不凭工具名放行；`update_task` 等多字段工具不得借字段组合或关联关系变更绕过重大操作确认。
3. `replace_draft` 只能创建或替换草稿，不能发布正式计划，也不能修改独立执行事实。
4. 读取工具返回后续写入所需的版本信息。
5. `get_health` 遵守健康检查的安全边界，不返回敏感配置；它无需令牌，契约中 `security` 为 `[{}, {mcpBearer: []}]`（令牌可有可无），与「有 `x-mcp-tool` 必含 `mcpBearer`」的规则一致。
6. MCP 写入结果明确区分 `APPLIED` 与 `PENDING_CHANGE`；Web 专属操作禁止 MCP 调用。
7. Skill 只经正式 MCP 工具访问 Planloom，不直接访问数据库、不绕过工具权限。
8. 工具调用、Skill 评估与最终验收只用 Codex。

**Q24 差异来源按字段计算。** 契约以 `sources: [AI, WEB]` 表示（细化 [day-draft 设计](27-day-draft-design.md) 的「类型 · 来源」）。

1. 以已确认的差异基准（最近一次 AI 整份替换之前的修订）为起点，计算当前值与基准值的实际差异。
2. 来源按差异字段计算，不按整个计划项统一标记；同一字段的多个来源去重，按首次发生顺序排列。
3. 新增项来源为创建者，删除项来源为删除者；移动类差异按实际变化的时间字段计算来源。
4. 字段改动后又恢复到基准值时，不再显示该字段的当前差异，完整修订历史仍保留。
5. 来源依据实际修订记录计算，不从文本内容猜测；措辞中性。

例：基准 09:00，AI 更新移到 10:00，之后 Web 移到 11:00，标记为「移动 · AI、Web」；若 Web 又移回 09:00，则不显示移动差异。

**Q25 可用操作由后端计算。** 读取模型按业务日、计划项、草稿及其他实际需要的对象分别返回 `allowedActions`。

1. 值为契约定义的枚举，不用任意字符串。
2. 结合当前调用渠道的权限，不把 Web 专属操作暴露为 MCP 可执行。
3. 前端只按它显示或禁用，不重复实现业务状态判断；需要向用户展示禁用原因时返回类型化原因。
4. 写入时仍重新校验权限、版本与业务条件，`allowedActions` 不是最终授权。
5. 跨业务日、计时状态变化、写入成功或版本冲突后，前端刷新相关读取模型。

**Unverified**（第二轮新增）：聚合读取在只读事务内经读池路由（ADR 0005 的自定义事务管理器）的一致性快照；可空对象字段在受限子集中的表达方式（由 [契约生成探针](47-contract-codegen-probe.md) 第 6 项一并实测）。

> 2026-11-18 更新：可空对象字段已由 [契约生成探针](47-contract-codegen-probe.md) 实测，用户决定必须出现且可为 null 的对象用 `anyOf: [{$ref}, {type: 'null'}]`（不带同级关键字），没有时缺省的对象用可选字段。这修订了 Q28「不用 `anyOf`」的范围（见 ADR 0006）。

### 第三轮（Q26–Q29，2026-11-18 用户确认）

全部选择方案 1，并附用户补充约束。

**Q26 MCP 幂等键由 MCP 进程生成。** 每次工具调用自动生成 `Idempotency-Key`，不作为参数暴露给 AI。

1. 只在连接中断、超时等无法确认结果时内部重试一次，使用同一幂等键与同一请求内容；明确的业务错误不自动重试。
2. 后端保证幂等记录与对应业务写入在同一事务中。
3. 仍无法确认时返回 `Problem`，`code: RESULT_UNVERIFIED`（由 MCP 进程生成），不宣称成功或失败。
4. Skill 收到 `RESULT_UNVERIFIED` 后先用读取工具核实实际业务状态；读取仍不足以确认时，不用新幂等键盲目重新提交，告知用户结果尚未确认。
5. 验收覆盖「请求已提交但响应丢失」、重复提交与重复创建防护。

**Q27 `202` 的数据。** `202` 返回 `Result<PendingChangeVO>`；若探针最终要求 `WriteOutcomeVO`，则由其对应字段承载 `PendingChangeVO`。`PendingChangeVO` 含 ID、类型与状态，主目标对象的类型、标识与名称，类型化影响预览，以及 Web 确认位置 `webPath`。`webPath` 必须是受控的站内相对路径（如 `/goals/123`），不允许任意外部 URL；MCP 按本机实际配置拼成完整地址告知用户。保留 `PENDING_CHANGE` 结构化结果，不把 `202` 描述为业务变更已生效。

**Q28 多形态数据。** 用「`kind` 枚举 + 各类型的可选类型化字段块」表达（待确认变更的载荷与预览、差异条目、排程冲突、变更历史条目等）。每种 `kind` 必须且只能包含对应的字段块，不得缺失、不得与 `kind` 不一致、不得同时出现多个互斥字段块；由后端业务校验与契约验收测试保证，不凭生成类型认定。不用 `oneOf`/`anyOf`/`not`、无约束 Map 或 `any`，不把结构化数据序列化成 JSON 字符串交前端解析。 （2026-11-18 修订：唯一例外是可空引用写法 `anyOf: [{$ref}, {type: 'null'}]`，见 [契约生成探针](47-contract-codegen-probe.md) 的用户决定。）

**Q29 不存在与空状态。** 按 ID 查询不存在的资源返回 `404` 与 `Problem`；按业务日期查询尚未创建的单例子资源（某日草稿、正式计划）返回 `200`，`Result.data` 为 `null`；空列表返回 `items: []`、`total: 0`。可空 `data` 的生成、序列化与前端空状态处理纳入 [契约生成探针](47-contract-codegen-probe.md)。 （2026-11-18：`data` 为 `null` 的写法与生成结果已由 [契约生成探针](47-contract-codegen-probe.md) 验证，`DraftVOResult.data` 用 `anyOf` 可空引用。）

**健康检查例外。** `get_health` 用允许匿名访问的 `security`（`[{}, {mcpBearer: []}]`），作为「`x-mcp-tool` 与 `mcpBearer` 对应」规则的明确例外，不扩大其他 operation 的匿名访问范围。

**新增强制要求：前端设计与 API 契约对账。** API 设计同时依据四类资料：定稿的功能说明书与业务规则；数据库设计与相关 ADR；定稿的页面需求与交互规范；实际 `planloom.fig` 的画板与 Components（经 OpenPencil CLI 读取，不凭页面名称或文档摘要推断）。逐页检查字段、列表、详情、统计指标，按钮、菜单、表单、筛选、排序与搜索，弹窗、抽屉、确认预览与历史记录，加载、空白、错误、只读、冻结与冲突状态，以及数据刷新、版本冲突与操作权限；建立覆盖对照表（页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态）。重点检查缺少的读取模型与写入接口、聚合模型的完整性、重复或不适合当前交互的接口，以及状态、`allowedActions`、错误细节与空状态能否由契约表达。不要求每个 UI 元素独立接口，优先复用已有 operation 与聚合读取。设计文件与已定稿业务规则冲突时，列出画板、组件与冲突内容交用户确认，不擅自修改业务规则或设计。本 ticket 关闭前完成全部页面的初步覆盖对账（见下节）；字段级与交互级对账是五个模块契约 ticket 的强制执行规则，完整覆盖验收在 [契约对账与冻结](20-contract-freeze.md)。

### 初步覆盖对账（2026-11-18）

用 OpenPencil CLI 提取 `planloom.fig` 中 14 个页面、247 张画板的全部可见文字与组件实例，逐页对照实际打开过的页面 ticket 段落（16、17、26、27 与 29 的相关段落、34–41 的「本页的数据需求」）与 ticket 15 Comments 中的业务规则，结果见 [初步覆盖对照](../assets/api-coverage/initial-coverage.md)。粒度为「UI 元素或交互 → operation」，字段级与交互级对账由五个模块契约 ticket 执行。

1. 缺失接口：未发现无法由已规划 operation 承担的页面数据或操作；MCP 工具清单无需增删。
2. 骨架中已补的缺失字段：`VersionConflict.changedAt`（冲突修改的时间）、`Problem.segmentConflicts` 与 `SegmentConflict`（Comments 中已定的执行时段冲突细节）、`Problem.draftChanged` 与 `DraftChanged`（发布时草稿已变化，形态由 ticket 48 确认）、`ProblemCode` 新增 `SEGMENT_OVERLAP`、`DRAFT_CHANGED`、`RESULT_UNVERIFIED`；「作息未配置」标记写入 `BusinessDayVO` 描述，字段由 ticket 48 落地。
3. 待定的接口形态（由对应模块 ticket 提出并经用户确认）：
   1. 「停止当前计时并开始新的计时」是一个原子动作，还是两次调用（ticket 48）。
   2. 「标为已完成并同时确认任务完成」是一个事务，还是两次调用（ticket 48、49）。
   3. 作息「示例周模板」由后端提供，还是前端常量（ticket 50）。
   4. 设置「查看日志」的实现方式（ticket 52）。
   5. AI 集成「处理冲突」只展示详情，还是另有动作（ticket 52）。

   > 2026-11-19 更新：第 4、5 项已由 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第一轮 Q10、Q11 确认：不新增日志读取接口，按钮复制日志目录；「处理冲突」只展示冲突详情与解决方法，不提供覆盖动作。
4. 设计与已定稿业务规则的冲突：初步对账未发现；字段级对账中发现时，列出画板、组件与冲突内容交用户确认。

### 第四轮（Q30 与暂定项，2026-11-18 用户确认）

**Q30 同一对象在两个渠道可写字段不同时，按渠道拆分 operation（方案 1）。** 独立 operation 与独立 DTO，共用 Service 层业务逻辑。

| 对象 | MCP operation（工具） | Web operation |
|---|---|---|
| 里程碑 | `updateMilestone`（`update_milestone`，含预计时间：提前直接生效，延期 `202`） | `updateMilestoneInfo`（只有名称与说明，05 Q12） |
| 任务 | `updateTask`（`update_task`，含父子关系与依赖） | `updateTaskDetails`（属性、完成标准与执行详情、「需要复习」；父子与依赖只读） |
| 执行层 | `updatePlanItemDisposition`（`update_plan_item_disposition`，只有处置意愿） | `updatePlanItemExecution`（整个执行层） |

1. 每个 DTO 只含对应渠道允许修改的业务字段，字段范围以已定稿业务规则为准。
2. 拆分后的 operation 用不同的 HTTP Method 或 Path，不能只靠 `operationId` 区分。
3. MCP 工具名称与数量不变。
4. MCP 专属 operation 只接受 MCP Bearer，Web 不能绕过渠道限制调用；Web 专属 operation 同样拒绝 MCP 令牌。
5. 不属于当前 DTO 的字段必须明确拒绝（`400 VALIDATION_FAILED`），不允许反序列化时静默忽略；契约中请求 DTO 写 `additionalProperties: false`。
6. 两个渠道共用 Service 层的业务校验、状态转换、字段级冲突检测、事务与审计逻辑，不重复实现。
7. 同一业务对象共享既有版本号，不为两个渠道分别维护版本。
8. Service 仍按实际业务效果决定直接生效或生成待确认变更，不因拆分放宽重大操作权限。
9. 不新增 `x-channel-fields` 或通用字段权限框架；两个渠道权限完全相同的 operation 继续共用，不机械拆分。

**暂定项。**

1. `SEGMENT_OVERLAP`：保留，用于执行时段重叠，细节在 `Problem.segmentConflicts`。
2. `DRAFT_CHANGED`：保留，用于发布或确认时用户此前审阅的草稿内容已经变化，需要重新读取、审阅与确认。与 `VERSION_CONFLICT` 的分工：`VERSION_CONFLICT` 只用于修改请求的同字段冲突（本次提交字段与 `baseVersion` 之后的修订字段有交集，可在字段旁二选一）；`DRAFT_CHANGED` 只用于以「所审阅的整份草稿版本」为前置条件的动作，不按字段比较、只能重新审阅。两者不重叠，不为同一语义重复定义错误码。
3. `VersionConflict.changedAt`：暂定可空（`type: [string, 'null']`，仍为必含字段）。由 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 核实修订记录（`operation_record.occurred_at`）能否覆盖全部冲突场景：能覆盖则改为非空，否则保持可空；不得用当前请求时间或其他无关时间填充。

**前端设计与 API 对账的验证边界。** 用户同意初步覆盖对账结果，并明确：

1. 初步扫描未发现缺失接口，不等于完成全部页面的覆盖验收。
2. 五项待定接口形态由对应模块契约 ticket 逐项讨论。
3. 每个模块 ticket 必须主动读取相关页面 ticket 的完整 Answer、实际 OpenPencil 画板、Components 与业务规则，不能只依据画板可见文字判断交互是否完整。
4. 契约冻结前完成全部页面的字段级、交互级、状态级与权限覆盖对账。

### 结案（2026-11-18 用户确认）

本 ticket 产出：全局约定（第一轮）、页面聚合读取、动作 operation、Web 专属预览、MCP 工具清单、差异来源与 `allowedActions`（第二轮）、MCP 幂等、`202` 数据、多形态表达、空状态与设计对账要求（第三轮）、按渠道拆分 operation（第四轮）、[ADR 0012](../../../docs/adr/0012-result-wrapper-and-api-model-naming.md)、[docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 骨架与 [初步覆盖对照](../assets/api-coverage/initial-coverage.md)。按第一轮 Q1，其余 operation 由 [契约生成探针](47-contract-codegen-probe.md) 之后的五个模块契约 ticket 写入。

**Unverified**（不因本 ticket 关闭而视为已验证）：全部生成器行为（由契约生成探针实测）；渠道权限与越权字段拒绝的实际效果；页面聚合读取的一致性快照；全部 Service 业务实现；字段级、交互级、状态级与权限覆盖。
