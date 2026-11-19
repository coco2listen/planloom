# 49: 契约草案：goal、task、pendingchange 与 decision

Type: grilling
Status: resolved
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

## Answer

### 第一轮（Q1–Q15，2026-11-18 用户确认）

Q14 选方案 2，Q13 采用修正后的方案 1，其余选方案 1，并附补充约束；以用户文本为准。以下事项本轮未提问，直接沿用已定规则：重大操作两个渠道共用 operation（ticket 15 Q2、Q30.8–9，探针 `pauseGoal`）；Web 直接发起的重大操作一律「预览 → 确认 → 执行」（02 Q11），暂停与恢复目标、里程碑暂停/恢复/取消没有确认画板，记为设计缺口；MCP 的 200/202 归属以 05 Q11 为准；永久删除成功响应为 `Result<Void>`，HTML 快照残留的告知方式由 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 决定。

**Q1 阶段的英文名统一为 `phase`。** 契约与生成模型用 `Phase`、`PhaseDTO`、`PhaseVO`、`GoalDetailVO.phases`，operationId 用 `updatePhase`、`switchPhase` 等，MCP 工具改名为 `update_phase`、`switch_phase`；契约、Skill、评估用例、术语表与文档引用同步，不保留 Stage 命名或工具别名。

**Q2 新增 `create_phase` 工具与对应 operation。** 新增未开始阶段且不改变既有阶段关系是普通操作；插入既有阶段之间、修改已有阶段关系或其他重大路线变更仍走 `change_goal_route`。新增时校验目标归属、前置阶段、目标状态与图结构合法性；不因新增 operation 扩大 Web 的业务权限。

**Q3 通用预览依据：不透明的 `previewBasis`。** 规范化序列化后取 SHA-256。

1. 绑定操作类型、主目标对象、实际提交的业务参数、对象版本、影响范围、阻断项与重要派生结果。
2. 无序集合稳定排序；有业务意义的编辑顺序保留。
3. 不含请求时刻等无关易变数据；业务日期、到期日等影响确认结果的派生值必须计入。
4. 永久删除时自由文本残留匹配结果计入，防止预览后新增残留文字而未告知用户；只在计算时处理相应内容与记录标识，不持久化原文。
5. 执行时在同一写事务内用同一套影响计算重新得出并比较；有实质差异返回 409 `PREVIEW_OUTDATED`，要求重新预览。
6. 不是授权凭证，不替代版本、渠道与业务状态校验；不新增预览表、过期机制或通用审批框架；预览与执行复用同一套影响计算。
7. 作为后续模块的统一预览机制；回填 ticket 48 的组合完成与计划外活动永久删除。

**Q4 重大操作共用 operation 与 DTO，按渠道校验专属字段。** Web 必须提供有效的 `previewBasis`；MCP 不得提交 `previewBasis`；Web 不得提交 `aiNote`、`supersedesPendingChangeId`；显式 `null`、未知字段与静默忽略都不能绕过校验（400 `VALIDATION_FAILED`）。MCP 工具输入 schema 不暴露 `previewBasis`，后端仍独立执行渠道校验；`aiNote` 等字段的必填性遵守已确认的提议规则。不新增重复的重大操作 operation。

**Q5 按对象定义类型化 `*WriteOutcomeVO`。** `GoalWriteOutcomeVO`、`MilestoneWriteOutcomeVO`、`TaskAttributionWriteOutcomeVO`，以及 ticket 50 的 `RuleWriteOutcomeVO`。`APPLIED` 只含对应业务结果，`PENDING_CHANGE` 只含 `PendingChangeVO`；后端严格校验 `outcome` 与字段块一致；保留真实 200 与 202。不用累积可选字段的通用 `WriteOutcomeVO`，不用 `Object`、`Map` 或 `any`。

**Q6 普通修改触及重大路线变更时整体拒绝。** 返回 422 `ROUTE_CHANGE_REQUIRED` 并列出越界字段（`Problem.routeChangeFields`），由 AI 改用 `change_goal_route` 提议。普通与重大修改混合时整体拒绝，不部分生效；不静默生成用户未明确提交的提议；`update_milestone` 的延期继续返回 202；延期与其他字段混合提交时须明确整个请求的处理结果，不允许普通部分直接生效、延期部分等待确认（具体规则见第二轮）。

**Q7 统一的 `PendingChangeVO`。** 公共字段加 `changeType` 对应的类型化字段块；确认、拒绝、重新校验、列表与详情对所有合法 `targetType` 通用。

1. `possiblyStale` 只是读取时的提示，不代替确认时的完整校验。
2. 确认时重新检查 `bound_versions`、影响范围、派生结果与全部业务约束。
3. 原始提议内容、用户确认依据与最终执行结果可追溯；历史预览不被当前重新计算的结果静默覆盖。
4. 与 Web 预览共用影响计算与类型化模型，但 `previewBasis` 不能作为 MCP 提议的确认授权。
5. 严格遵守既定的取代、失效、拒绝与终态规则。

**Q8 `change_goal_route` 采用类型化编辑列表。** 用户确认后在同一事务内作为一个完整变更执行。

1. 每个 `kind` 只含对应字段块。
2. 新增阶段用请求级 `clientRef`，同一批编辑中后续关系可引用它。
3. 校验重复编辑、冲突编辑、非法引用与跨目标引用。
4. 批量关系编辑用递归 CTE 对变更后的最终图做无环校验，不对修改前的图逐条检查。
5. 预览展示每项修改及其对最终路线的实际影响。
6. 保留历史阶段、里程碑、成果条件与验收依据，不直接覆盖。
7. 任一编辑失败整体回滚；沿用 SQLite `IMMEDIATE` 写事务。

**Q9 以任务为主目标对象的待确认变更在 task-detail 就地审核。** `webPath` 为 `/tasks/{id}`；`AppShellVO` 增加 `pendingTaskChangeCount`；任务列表显示存在待确认变更的标记；任务详情复用既有审核组件。导航徽标只统计对应主目标类型的提议，同一提议不在不同模块重复计数。三处画板缺口交 [契约对账与冻结](20-contract-freeze.md)；保留历史归属更正的 MCP 入口。

**Q10 `task_dependency` 增加 `unmet_reason` 与 `unmet_reason_at`。** 两者同为空或同不为空；由 MCP 在对应依赖上明确记录，时刻由服务端生成，不接受 AI 自报；依赖条目的修改计入任务版本与 `dependencies` 字段修订；已记录原因与实时依赖判定分开表达，依赖已满足时不作为当前未满足原因展示；不用决策记录代替。

**Q11 进度统计口径。** 任务：当前有效归属该目标的根任务及继承归属的全部子任务，按任务 ID 去重，不含已取消，已归档的已完成任务照常计入。阶段与里程碑分别返回各状态计数；里程碑比例的分母不含已取消。分母为零时明确表示没有统计对象，不解释为已全部完成。共享任务分别计入相关目标，跨目标总量继续去重。

**Q12 撤销完成回到固定状态。** 目标回到进行中，里程碑回到未达成，任务回到待办；不新增完成前状态字段；撤销不破坏历史完成确认记录，不绕过状态转换、关联事实与 Web 确认约束。

**Q13（修正后的方案 1）每条成果条件最多一条未撤回的成果证明。** 业务动作为记录、重新记录、撤回：记录与重新记录共用 `recordOutcomeEvidence`，重新记录在同一事务内撤回旧证明、创建新证明并写修订；撤回为独立 operation，使用 `withdrawn_at`，不物理删除（数据库设计已确认用户可以撤回）。

1. 部分唯一索引保证每条条件最多一条未撤回证明。
2. 区分「是否已撤回」与「当前是否有效」；引用任务的证明按任务当前状态派生有效性。
3. 保留全部历史证明及其验收关联；证明变化不自动撤销已完成阶段或已达成里程碑。
4. 写入与撤回为 Web 专属，不新增 MCP 工具。
5. 缺少撤回入口记为设计缺口，交 ticket 20。

**Q14（方案 2）任务执行历史采用游标分页。** ticket 15 Q8 已规定历史记录游标分页，不因画板缺少「加载更多」推翻。

1. `getTaskDetail` 返回任务详情、完整累计统计与近期执行历史。
2. 新增 Web 专属的 `listTaskExecutionHistory`，稳定排序、不透明游标，按业务日期倒序。
3. 统计摘要基于全部有效事实，不受分页影响。
4. 首屏数量与分页粒度在第二轮结合画板确定。
5. MCP `get_task_detail` 返回近期历史与完整统计摘要，本轮不新增历史读取工具。
6. 「加载更多」入口记为设计缺口；实现切片实测长期任务的响应大小、查询性能与 MCP 上下文消耗。

**Q15 `create_goal` 在一个事务中创建目标、阶段、里程碑与任务。** 新对象用请求级 `clientRef` 引用，已有合法对象用真实 ID 引用。

1. `clientRef` 在单次请求中唯一，并校验被引用对象的类型。
2. 校验全部引用、父子关系、阶段关系、任务依赖与目标归属；支持合法的前向引用，不依赖 JSON 中的排列顺序。
3. 在写事务中用递归 CTE 校验最终图结构。
4. 不能借嵌套创建绕过已有对象的修改权限与重大变更规则。
5. 任一对象创建失败整体回滚。
6. 响应 `Result<GoalCreatedVO>`，含目标详情与类型化的 `clientRef` → 真实 ID 映射列表；幂等重放不重复创建、不重新分配已确认的 ID 映射。

**全局强制要求（用户重申）。** `Result<T>` 不降级；`DTO`/`VO` 后缀，实体用业务名；生成模型与手写模型不重复定义；遵守分包架构；优先复用 Spring、MyBatis-Plus、JDK、Hutool；跨模块 Service 协作保持事务一致、不重复实现；图结构校验用 SQLite 递归 CTE；不因画板缺少入口取消已确认功能；契约与业务规则、数据库设计、实际画板与交互需求对账；Skill 与 MCP 的评估与验收只用 Codex。

**第一轮同步（2026-11-18）。**

1. 契约公共部分（[docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml)，记为公共 schema 改动）：
   - `info.description` 增补预览依据、重大操作的渠道专属字段与 `*WriteOutcomeVO`、`ROUTE_CHANGE_REQUIRED` 三条全局约定。
   - 新增 schema `PreviewBasis`（`^pv1:[0-9a-f]{64}$`）与查询参数 `PreviewBasisQuery`；`ProblemCode` 新增 409 `PREVIEW_OUTDATED`、422 `ROUTE_CHANGE_REQUIRED`；`Problem` 新增细节块 `routeChangeFields`（`FieldError` 数组）。
   - `StageVO` 改名 `PhaseVO`，`GoalDetailVO.stages` 改为 `phases`；`AppShellVO` 新增必填 `pendingTaskChangeCount`，`pendingGoalChangeCount` 的说明改为按主目标类型 GOAL、MILESTONE 计数。
   - 回填 ticket 48：`deleteUnplannedActivity` 增加 `previewBasis` 查询参数与 409 `PREVIEW_OUTDATED`；`UnplannedActivityDeletionPreviewVO` 增加必填 `previewBasis`；`CompletePlanItemWithTaskDTO` 增加必填 `taskPreviewBasis`，`completePlanItemWithTask` 的 409 增加 `PREVIEW_OUTDATED`。
2. 数据库设计：见 [数据库设计](14-database-design.md) 2026-11-18 补记（Q10、Q12、Q13）。
3. 术语表、Skill 与评估用例：`GLOSSARY.md` 只收中文术语，没有 Stage，无需修改；Skill 草稿与 `evals/evals.json` 尚未创建，工具改名与新错误码记入 [Skill 草稿与评估用例](21-skill-drafts.md) Comments；探针目录 `contract-probe/` 是历史证据，其中的 `StageVO` 不改。
4. MCP 工具清单：`update_stage` → `update_phase`，`switch_stage` → `switch_phase`，新增 `create_phase`；[API 草案与 MCP 工具映射](15-api-draft.md) Q23 加更新注记。
5. 下游 Comment：[契约对账与冻结](20-contract-freeze.md)（设计缺口）、[Skill 草稿与评估用例](21-skill-drafts.md)（工具名与错误码）、[契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md)（预览依据、规则类提议与 `RuleWriteOutcomeVO`）、[契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md)（预览依据、目标与任务删除的快照残留）。

**第一轮验证。**

- **Verified**：Redocly 2.78.0 用四条自定义规则 lint 契约，0 个 error，1 个 warning（既有的 `info-license`）。
- **Verified**：`contract-checks.py` 通过，49 个 operation、160 个 schema；PENDING 只剩本 ticket 的 5 个占位 VO（`GoalHeaderVO`、`PendingChangeVO`、`PhaseVO`、`MilestoneVO`、`GoalProgressVO`）与 ticket 51 的 `HistoryEntryVO`，第二轮补全前者。
- **Verified**：`sqlite3` CLI 运行 `constraints.sh` 共 97 个场景：新增 7 个场景（依赖未满足原因两列同空或同不空、每条条件最多一条未撤回证明、撤回后可重新记录）符合预期，原 90 个场景输出与改动前逐字一致；DDL 为 49 张表、74 个索引、33 个触发器。
- **Unverified**：新 DDL 尚未重新经 Flyway 加载（第二轮执行）；生成器对新 schema 的输出；全部 Service、Mapper 与事务行为。

### 第二轮（Q16–Q26，2026-11-18 用户确认）

Q21 采用修正后的方案 2，Q24 采用修正后的方案 1，其余选方案 1，并附补充约束；以用户文本为准。用户同意按第二轮完整 operation 清单执行：本模块新增 68 个 operation（另有已有的 `getGoalDetail`），已写入 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml)；覆盖对照见 [goal-task-pendingchange-decision.md](../assets/api-coverage/goal-task-pendingchange-decision.md)。

**Q16 确认时校验失败的语义。**

1. 预览依据失效：持久化 `INVALIDATED`，返回 200。失效状态、失效原因、审计与幂等记录在同一事务中提交，不用 `REQUIRES_NEW`。
2. 暂时不满足执行条件（目标非进行中、证明缺失）：返回 409（`GOAL_STATUS_CONFLICT`、`EVIDENCE_INCOMPLETE`），提议保持 `PENDING`，不残留部分业务写入。
3. 已是终态：返回 409 `PENDING_CHANGE_RESOLVED`。
4. 200 只表示本次确认请求已处理，不代表业务变更已生效；前端按 `PendingChangeVO.status` 显示实际结果，不统一提示「确认成功」。
5. 合法的幂等重放不重新执行确认，也不产生重复副作用。

**Q17 延期不与其他字段混合。** 推后或清空预计时间时不得同时提交其他业务字段，否则返回 422 `POSTPONE_NOT_COMBINABLE`；提前或首次设置预计时间仍是普通写入。不允许部分字段直接生效、部分字段等待确认；不扩大 Web 的预计时间修改权限。

**Q18 版本域。**

1. 阶段结构变化计入目标的逻辑字段 `route` 与 `goal.version`。
2. 新建里程碑不增加目标版本，但重大操作的预览依据必须能检测到新增里程碑引起的影响范围变化。
3. 成果证明的记录、重新记录与撤回计入所属成果条件的版本。
4. 同一事务中的版本更新、字段修订与业务写入保持一致；不因结构变更阻止没有字段冲突的普通属性修改。

**Q19 `status` 为枚举数组。** 目标缺省为进行中、已暂停，任务缺省为待办、已暂停；`ALL` 必须单独出现；非法枚举、显式空值与矛盾组合返回校验错误。归档按既定规则由 `includeArchived` 控制，`ALL` 不包含已归档对象。

**Q20 执行历史分页。** `getTaskDetail`（MCP 的 `get_task_detail` 相同）返回最近 7 个有执行记录的业务日期；`listTaskExecutionHistory` 默认每页 14 个业务日期，最多 30 个。

1. 分页单位是业务日期，同一天的记录不拆到两页。
2. 稳定排序加不透明游标；首屏与后续分页不重复、不遗漏日期。
3. `executionDayCount` 与累计统计基于全部记录，不受分页影响。
4. 「加载更多」入口记为设计缺口；实现阶段实测响应大小与查询性能。

**Q21（修正后的方案 2）带归属的根任务改为子任务。** 在明确提交 `clearOwnAttributions: true` 的前提下，由 `updateTask` 一次原子完成。

1. 没有明确提交清空意图时，拒绝改变带自身归属的根任务的父子关系（422 `ATTRIBUTION_INVALID`）。
2. 同一写事务内关闭原有归属、修改父子关系、更新子树的归属继承，用同一个生效时刻关闭旧区间、建立必要的新区间。
3. 不修改此前已记录的历史执行归属。
4. 校验任务版本、父子关系、依赖、图结构与归属约束；分别记录归属与父子关系的字段修订；任一步失败整体回滚。
5. 保留 `update_task_attributions`；不新增 MCP 工具；不改变历史归属更正规则。

**Q22 `TASK_NOT_COMPLETABLE` 改为 409。** 表示任务当前状态不满足完成条件，公共错误码映射与 `completePlanItemWithTask`、`completeTask` 同步；请求内容本身不合法仍用相应的校验错误。ticket 48 第二轮「写入时细化」第 3 条中的「422 `TASK_NOT_COMPLETABLE`」由本条取代。

**Q23 已取消对象的编辑权限。** 已取消任务的完成标准与执行详情锁定，其余明确允许修改的属性仍可修改；已取消目标可改属性，下级阶段、里程碑与成果证明只读。本轮未列出的结构关系、归属与记录删除仍按原权限规则，不据此推导额外权限；`allowedActions`、`blockedActions`、写入校验与前端禁用状态保持一致。

**Q24（修正后的方案 1）跨模块 Service 协作。** 保留 `PendingChangeExecutor`、`GoalDeletionParticipant`、`TaskCompletionParticipant`；依赖倒置本身不能证明 Bean 无环，必要时把 Service 拆成职责明确的编排 Bean 与核心业务 Bean（类名只是示例）。

1. 实际 Spring Bean 依赖图必须无环；禁止用 `@Lazy`、`allow-circular-references`、动态获取 Bean 掩盖循环依赖。
2. 不新增编排模块、工作流框架或事件总线。
3. 跨模块写入只经对应模块的 Service，不直接访问其他模块的 Mapper。
4. 共用 SQLite `IMMEDIATE` 写事务、同一事务管理器与事务上下文，默认 `REQUIRED` 传播；不用内部 HTTP 或异步事件实现强一致协作。
5. 不机械增加接口层、执行器或编排层。
6. 实现阶段用真实 Spring 容器启动测试与跨模块事务回滚测试验证：目标删除、待确认变更确认、任务完成开启复习序列、撤销任务完成、execution 的组合完成。

已同步 [代码结构与复用规范](../../../docs/engineering/code-structure.md) 第 3 节第 13 条。

**Q25 历史预览中的引用用 `PreviewRefVO`。** 字段为 `type`、`id`、`name: string|null`、`deleted: boolean`。永久删除的对象不返回原名称，前端显示已删除对象的占位文字。

1. 不保存名称快照；名称读取时解析，不保证是提议时的名称。
2. 对象不存在与已确认永久删除按真实记录（`deletion_record`）区分，不把数据异常伪装成已删除。
3. 历史预览保留原有影响事实，不被重新计算覆盖；不扩大永久删除的阻断范围；遵守结构化数据清除与自由文本残留规则。

**Q26 `ReviewSequenceVO` 由本 ticket 定义只读部分。** 未确定的到期日期返回 `null`；没有有效达标记录时不返回达标时间；轮次、间隔、到期日与达标状态遵守 06 的既定规则；不提前新增复习业务规则；ticket 50 复用并补全复习操作所需内容。

**写入时相对第二轮清单的细化（依据已定规则，未改变已确认的决定）。**

1. 枚举 `SchedulabilityResult` 改名为 `SchedulabilityStatus`：以 `Result` 结尾会被 `result-mappings.py` 当作响应包装推导映射。
2. `confirmPendingChange`、`revalidatePendingChange` 不带请求体（与 ticket 48 的删除预览相同），不建无字段的 DTO，因为空对象 schema 会生成 `Object`。
3. `TaskCompletionResultVO` 增加必填的 `task: TaskVO`，`completeTask` 与 `completePlanItemWithTask` 共用。
4. `contract-checks.py` 把全部 `preview*` operation 视为无副作用的预览（不要求 `Idempotency-Key`）；`getGoalDetail` 补上 `x-problem-codes`。
5. 新增 `Problem` 细节块：`currentStatus`、`lockedFields`、`goalStatus`、`missingConditions`、`deletionBlockers`、`existingPendingChangeId`、`graphViolation`。
6. 新增错误码：409 `INVALID_STATUS_TRANSITION`、`FIELD_LOCKED`、`GOAL_STATUS_CONFLICT`、`EVIDENCE_INCOMPLETE`、`DELETION_BLOCKED`、`PENDING_CHANGE_RESOLVED`；422 `GRAPH_INVALID`、`ATTRIBUTION_INVALID`、`EVIDENCE_TASK_NOT_COMPLETED`、`POSTPONE_NOT_COMBINABLE`。
7. 阶段与里程碑的永久删除（预览与执行）、撤回成果证明按 05 Q14.3、`schema.md` 4.8 与第一轮 Q13 提供为 Web 专属 operation，入口缺失记为设计缺口。
8. 按 Q30 拆出的 Web operation：`updatePhaseInfo`、`updateMilestoneInfo`、`updateTaskDetails`、`createIndependentTask`，均无 MCP 工具；`create_phase`、`create_goal`、`create_task`、`update_task`、`update_task_attributions`、`create_milestone`、`update_milestone`、`update_phase`、`switch_phase`、`change_goal_route`、`create_decision`、`update_decision` 只限 MCP（`[{mcpBearer: []}]`）。

**第二轮同步。**

1. 契约：68 个新 operation、本模块全部 schema；`ProblemCode`、`Problem` 与 `TaskCompletionResultVO` 的公共改动见上节。
2. 数据库设计：[schema.md](../../../docs/design/database/schema.md) 第 4.6 节增加逻辑字段（`route`、`attributions`、`dependencies`、`parent`、`evidence`、`links`、`dependsOn`），第 4.7 节增加确认结果语义与已删除引用规则；不改表结构。
3. 工程规范：`code-structure.md` 第 3 节第 13 条。
4. 覆盖对照：[goal-task-pendingchange-decision.md](../assets/api-coverage/goal-task-pendingchange-decision.md)；[初步覆盖对照](../assets/api-coverage/initial-coverage.md) 的相关各节加了落实注记。
5. 下游 Comment：ticket 20、21、48、50、51。

**必测用例（实现切片）。**

1. 确认时预览依据不一致：同一事务提交 `INVALIDATED`、原因、审计与幂等记录，返回 200；同键重放返回同一结果，不再执行任何写入。
2. 目标已暂停时确认阶段切换：返回 409 `GOAL_STATUS_CONFLICT`，提议仍为 `PENDING`，没有部分写入；目标恢复后可以确认。
3. 延期与改名同时提交：返回 422 `POSTPONE_NOT_COMBINABLE`，名称不变、不生成提议。
4. 带归属的根任务设置父任务：没有 `clearOwnAttributions` 时返回 422；带上时原子完成，历史执行归属不变；中途失败整体回滚。
5. 目标永久删除：任务保留并解除归属，失去全部目标的规则自动停用，任一步失败整体回滚。
6. 撤销任务完成：复习序列作废，引用该任务的成果证明变为无效，目标里程碑状态不变。
7. 真实 Spring 容器启动时 Bean 依赖图无环。

**第二轮验证。**

- **Verified**：Redocly 2.78.0 用四条自定义规则 lint 契约，0 个 error，1 个 warning（既有的 `info-license`）；反向夹具的错误数与 `redocly-bad-fixture.log` 相同。
- **Verified**：`contract-checks.py` 通过：117 个 operation、336 个 schema、39 个 MCP 工具（本模块 31 个，与 ticket 15 Q23 加第一轮 Q1、Q2 的调整一致），PENDING 只剩 ticket 51 的 `HistoryEntryVO`。向契约副本注入 3 处错误（写入缺幂等键、错误码状态不一致、空对象），全部检出。
- **Verified**：openapi-generator 7.27.0（探针配置副本，Java 25，离线）生成并编译通过；`schemaMappings` 由 `result-mappings.py` 推导，共 47 条 `*Result` 映射加 `ResultCode`，`--check` 一致。117 个 endpoint 全部返回 `com.planloom.common.result.Result<…>`，其中 9 个为 `Result<java.lang.Void>`；生成模型中没有 `Object` 字段或 `Map`。
- **Verified**：Orval 8.48.0 生成 Web（react-query）、MCP fetch 与 zod，`tsc` 通过；zod 中没有 `z.any` 或 `z.unknown`，`unknown` 只出现在 ticket 51 的占位 `HistoryEntryVO`。
- **Verified**：最终 `schema-draft.sql` 用锁定版本重新经 Flyway 加载（Flyway 12.4.0 + sqlite-jdbc 3.53.4.0，mp-probe 副本，离线）：49 张表、74 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空；依赖未满足原因的 CHECK、每条条件最多一条未撤回证明、撤回后重新记录均符合预期；`constraints.sh` 97 个场景通过。
- **Unverified**：
  - 实际 Spring Bean 依赖图是否无环，以及全部 Service、Mapper 与跨模块事务行为（确认、删除、完成、组合完成的回滚）；
  - 预览依据的规范化序列化与比较；
  - 生成代码在运行时的序列化与校验；
  - MCP 适配（含工具输入 schema 去掉 `previewBasis`）与 Codex 实际调用。

### 结案后修正：预览依据的计算规则（2026-11-18 用户确认，ticket 保持 resolved）

修正第一轮 Q3 第 1 条，解决「计入对象版本」与「只在实质差异时拒绝」之间的冲突：无关修改不应使预览失效。例如「确认目标完成」弹窗列出 7 个待办任务，确认前其中一个任务改了预计耗时，确认仍应成功。

1. `previewBasis` 包含：
   - 操作类型与实际业务请求参数；
   - 本次操作直接写入对象的 ID 与版本；
   - 受影响对象中与本次操作相关的业务事实；
   - 影响范围、阻断条件与重要派生结果；
   - 永久删除涉及的自由文本残留匹配结果。
2. 间接关联对象不计入版本号，只计入相关业务事实。这些事实不限于界面展示的内容，也包括影响执行合法性与业务结果的内部事实（如状态、归属路径、成果证明有效性）。
3. 直接写入对象的版本变化仍视为预览失效，这是有意保留的并发保护。
4. 执行时仍在同一写事务内重新计算预览依据，并校验版本、权限与业务条件。
5. 不改变现有字段、SHA-256 机制与数据库结构；待确认变更原有的 `bound_versions` 校验规则暂不变更。

已同步契约 `info.description` 与 `PreviewBasis` 描述、[契约对账与冻结](20-contract-freeze.md) 的待确认事项。新增必测用例：

1. 确认目标完成前，列出的某个待办任务改了预计耗时，确认成功；同一任务被完成或取消时，返回 409 `PREVIEW_OUTDATED`。
2. 预览之后目标本身被修改（版本变化），执行返回 409 `PREVIEW_OUTDATED`。

### 结案后修正：取消时让名下待确认变更失效（2026-11-18 用户确认，ticket 保持 resolved）

goal-detail「变体 / 取消目标确认」画板写明「里程碑「完成订单服务」预计时间：确认取消时将校验并转为已失效」，第二轮写入的 `cancelGoal` 却把这些变更保持为 `PENDING`，等确认时才失效。05 Q19.5 的「在确认时」两种读法都成立，写入时没有提出就选了后一种。现按画板执行：

1. 取消目标的同一写事务内，以该目标及其里程碑为主目标对象的 `PENDING` 变更逐条校验，转为 `INVALIDATED`，失效原因为「目标已取消」。Web 直接取消与确认 `GOAL_CANCEL` 变更都走这一路径。
2. 取消里程碑时，以该里程碑为主目标对象的 `PENDING` 变更同样处理，失效原因为「里程碑已取消」。
3. 导航徽标立即减少；失效后的变更不再阻挡目标的永久删除。

已同步：契约 `cancelGoal`、`cancelMilestone` 的描述，`GoalStatusImpactVO.pendingChangesToInvalidate` 的说明；`MilestoneStatusImpactVO` 新增必填的 `pendingChangesToInvalidate`；[schema.md](../../../docs/design/database/schema.md) 4.7。新增必测用例：取消有待确认延期变更的目标后，该变更为 `INVALIDATED` 且有失效原因，`pendingGoalChangeCount` 减少，之后可以预览永久删除目标而不被这条变更阻断；取消任一步失败时，变更状态一并回滚。

### 结案（2026-11-18）

本 ticket 产出：goal、task、pendingchange、decision 四个模块的全部 operation、schema、错误码与 `x-mcp-tool` 映射；通用预览依据 `previewBasis` 及对 ticket 48 的回填；按对象定义的 `*WriteOutcomeVO`；统一的 `PendingChangeVO` 框架（规则类由 ticket 50 追加）；`task_dependency` 未满足原因与成果证明唯一索引；跨模块协作规范。设计缺口与待对账事项见覆盖对照，交 [契约对账与冻结](20-contract-freeze.md)。
