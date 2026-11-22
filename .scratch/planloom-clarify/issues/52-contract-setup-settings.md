# 52: 契约草案：setup、settings、snapshot 与 integration

Type: grilling
Status: resolved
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
- 来自 [契约草案：stats 与 audit](51-contract-stats-audit.md)（2026-11-19 结案）：本 ticket 新增的写入若会写变更历史数据源（如初始化写入默认活动标签、业务日界与时区变更重新解析作息例外），须把对应类型追加到 `HistoryOperationType`（取 operationId 的 UPPER_SNAKE），必要时追加 `HistoryEntityType` 与 `RefTargetType`；`PreviewRefVO.type` 已改用 `RefTargetType`，`FieldValue.reference` 已改用 `PreviewRefVO`，`EntityRef` 已删除。

## Answer

### 第一轮（Q1–Q12，2026-11-19 用户确认）

Q8 选方案 2，Q5–Q7 采用补充约束后的方案 1，其余选方案 1；以用户文本为准。依据：ticket 07、13、15、39–41、47–51 的 Answer，`schema.md` 的 setup、settings、snapshot 表与 §4.1、§4.2、§4.8，OpenPencil CLI 读取的 settings 15 张、setup 9 张、snapshot 4 张画板，以及 goal-detail、task-detail 的「永久删除结果 快照残留」画板。提问前核实：现有 107 个非预览写入全部带 `Idempotency-Key`；DDL 没有种子数据，默认十类活动标签与设置单行由初始化写入并写创建修订，因此 `HistoryOperationType` 须追加初始化类型（按 ticket 51 约定直接执行）；日界与时区变更只在读取时重新解析作息例外，不写修订，不追加历史类型。

**Q1 设置页按卡片拆成五个读取**：`getBusinessDaySettings`（Web 与 MCP 共用）、`getRuntimeStatus`、`getSnapshotStatus`、`getPlanningSpace`、`getIntegrationStatus`，各卡片独立加载、刷新与错误处理。记为 ticket 15 Q19「每页一个聚合读取」的明确例外。

1. 数据库聚合读取仍在读事务内保证快照一致。
2. 不在数据库读事务中等待 launchctl 或外部安装器。
3. 外部进程设合理超时。
4. 刷新失败可保留上次成功读取的数据，但须明确标为旧数据。
5. MCP 不得读取 Web 专属的本地路径与运行配置。

**Q2 健康检查**：`HealthVO` 为 `service`、`pid`、`status`（`UP` | `DEGRADED`）、`initialized`。

1. 尚未初始化不是服务异常。
2. 已初始化但数据库不可用时为 `DEGRADED`，用轻量、有超时的数据库可用性检查判定。
3. 健康检查不触发初始化、迁移、快照生成或其他写入。
4. 前端区分「服务异常」「服务不可用」与「尚未初始化」。
5. 无效 MCP 令牌仍返回 401，不回退为匿名访问；保留本机访问与 Host 校验，不做 Origin、`Sec-Fetch-Site` 校验（CLI 不带这些头，CORS 不开放）。错误声明：401 `MCP_TOKEN_INVALID`、403 `REQUEST_REJECTED`（不会出现 `CHANNEL_FORBIDDEN`）、500；不声明 409 `NOT_INITIALIZED`。
6. 不返回数据库路径、规划空间路径、令牌、异常堆栈或其他内部配置。
7. CLI 的快照信息读取本地文件，健康检查不扩充快照字段；CLI 不能仅凭快照文件存在就认定内容有效或没有残留风险。

**Q3 后台初始化**：`startSetup`、`getSetupState`、`resumeSetup`、`useExistingPlanningSpace`、`checkSetupLocation`；`startSetup` 返回 `200 Result<SetupStateVO>`（`IN_PROGRESS`），不用 `202`；页面轮询 `getSetupState`；`resumeSetup` 同时用于「继续初始化」与「重试」，沿用首次提交并持久化的名称、时区与日界。

1. 返回 `IN_PROGRESS` 前已可靠建立初始化任务与恢复所需的状态。
2. 初始化独立于 HTTP 请求与浏览器页面的生命周期。
3. 同一时间只允许一个初始化任务。
4. 初始化参数与已完成步骤在服务异常退出后可恢复。
5. 恢复时重新核实已完成的步骤，不只依赖进度标记。
6. 已完成的步骤不重复创建记录、覆盖文件或写入种子数据。
7. 全部完成前不把规划空间标记为可正常使用。
8. 失败后保留合法的恢复依据，返回结构化失败原因。
9. `checkSetupLocation` 不创建目录、数据库或配置文件。
10. 初始化完成后不提供更换规划空间的接口。

已有规划空间的数据库版本检查与兼容策略在第二轮确认，不擅自执行不可逆迁移。

**Q4 幂等键例外（封闭清单）**：初始化、启动方式切换、AI 集成安装、手动生成快照不强制带 `Idempotency-Key`，以自然幂等、实际状态校验与必要的并发控制保证安全。

1. 并发初始化请求不启动多个任务。
2. 重复安装不重复注册、不覆盖已有配置、不创建重复链接。
3. 启动方式切换校验 `expectedMode`。
4. 快照生成统一进入同一个生成流程。
5. 外部操作失败或结果无法确认时重新检查真实状态，不宣称成功。
6. 不新增通用的文件或内存幂等记录框架。
7. `updateBusinessDaySettings`、`updateSnapshotSettings` 等数据库写入继续带幂等键。
8. 无副作用的 POST 查询（如 `checkSetupLocation`）不带幂等键。

例外写入契约头部与 `contract-checks.py`（`NON_DB_WRITE_NO_IDEMPOTENCY`），不得扩大到其他写入。

**Q5 快照失效与残留状态（修正后的方案 1）**：`snapshot_state` 持久化 `stale_since_at`、失效原因（`stale_by_deletion`、`stale_by_notes_excluded`，可同时存在，后来的原因不覆盖先前的原因）、`invalidation_seq`、`old_file_removed_at`、`residue_at`、`last_failure_code`、`last_failure_detail`（替代 `last_failure_reason`）。

1. 不保存已永久删除对象的名称与业务内容。
2. failure detail 只含经过安全处理的系统错误信息。
3. 区分待刷新、生成失败、旧文件已移除与旧文件无法移除。
4. 新快照成功替换后清除对应的失效与残留状态。
5. 生成失败但旧文件已移除时，不再报告残留。
6. 生成与移除都失败时保留残留状态。
7. 进程意外退出、无法确认文件状态时保留失效状态，不宣称内容安全。
8. 状态清除只依据真实的文件操作结果。

快照文件名统一为 `planloom-snapshot.html`（用户决定；此前 settings 画板的 `planloom.html` 与 task-detail 画板的 `planloom-snapshot.html` 都标为示例数据）。画板中文件名不一致、残留提示显示已删除对象名称、「新快照已生成但旧文件仍可能残留」的错误文案记为设计缺口。

**Q6 永久删除后的快照刷新（修正后的方案 1）**：永久删除仍返回 `Result<Void>`。流程：

1. 在写事务内完成永久删除并标记快照失效。
2. 提交业务事务。
3. 在事务外尝试重新生成快照。
4. 生成失败时按既定规则尝试移除旧文件。
5. 持久化最终快照状态。
6. 返回永久删除成功响应。
7. 前端重新读取 `getSnapshotStatus`，展示实际残留情况。

补充约束：

- 快照失败不回滚已提交的永久删除；不在 SQLite 写事务中等待 HTML 生成或文件操作。
- 自动与手动生成入口共用同一个串行化流程，防止并发生成互相覆盖。
- 读取旧数据的生成任务不得在永久删除之后重新写出已删除内容；只有生成结果覆盖了最新的失效状态（`invalidation_seq` 未变）才清除失效标记。
- 服务启动时检查尚未处理的失效状态并按规则恢复处理。
- 幂等重放不重复执行业务删除。
- 删除成功后 `getSnapshotStatus` 读取失败时，前端提示「删除成功，快照清理结果尚未确认」，不提示不存在残留。
- 并发生成、事务提交后异常退出、文件替换失败与移除失败纳入实现验收。

**Q7 手动生成与重试清理**：`generateSnapshot` 同时用于「手动生成」与「重试清理」，不新增 `retrySnapshotCleanup`。成功返回 `200 Result<SnapshotStatusVO>`；失败返回 500 `SNAPSHOT_GENERATION_FAILED`，`Problem.snapshotFailure` 准确表达失败后的实际文件状态与残留情况。关闭「包含备注与反馈」时：

1. 在设置写事务内保存新配置并标记失效。
2. 提交后执行刷新与必要的旧文件清理。
3. 刷新失败不回滚已保存的设置。
4. 前端重新读取快照状态。

重新打开不立即触发生成，遵守既定触发清单。

**Q8（方案 2）同一时间最多一项尚未生效的日界或时区变更。**

1. 已有待生效配置时拒绝再次安排，返回明确的 409 业务错误。
2. 当前变更生效后才允许安排下一次。
3. 不提供撤销、删除或覆盖待生效配置的能力。
4. 在实际写事务中重新检查是否存在待生效变更。
5. 生效日期仍按 ADR 0001 与已确认的业务规则计算。
6. `getBusinessDaySettings` 返回 `current`、`scheduled`、`history`；`scheduled` 为单个可空对象。

待生效配置、配置历史与对应的禁用提示记为设计缺口。

**Q9 时区与日界候选值**：新增 `listTimeZones`，由后端基于 Java `ZoneId` 提供真实可用的 `zoneId`、当前 `offsetMinutes` 与中文显示名称。

1. 偏移只是当前时刻的展示信息，不代表全年固定偏移。
2. 后端始终用真实 `ZoneId` 计算历史与未来的业务日期。
3. 时区列表在初始化前也可读取。
4. 不用显示名称或 UTC 偏移替代 `ZoneId`。

新增输入约束：日界只允许整点 `00:00`–`23:00`，前后端同时校验。已有合法历史配置不因此被舍入或重写，兼容处理在第二轮讨论。

**Q10 查看日志**：不新增日志读取、下载或由服务端打开访达的 operation。经既有读取接口获取真实日志目录，前端提供复制路径与本地打开说明；按钮名称与实际行为一致，例如「复制日志目录」。

**Q11 AI 集成**：「处理冲突」只展示真实冲突详情与解决方法，不提供覆盖动作；`getIntegrationStatus` 实时检查，不新增缓存。

1. 安装器与状态检查设合理超时。
2. 客户端、安装项与操作类型用明确枚举。
3. 不接受任意 Shell 命令或未经约束的执行参数。
4. 并发安装不互相覆盖配置。
5. 写入前重新检查现有配置，不覆盖用户已有的冲突注册。
6. 多项安装分别报告成功、失败与实际状态。
7. 检查失败时明确表示状态无法确认，不推断为未安装。
8. 刷新后的状态以真实配置检查结果为准。
9. 不暴露凭据、令牌或完整的客户端配置。

Claude Code 仍是支持安装的客户端；Skill 与 MCP 的实际评估与最终验收只用 Codex。

**Q12 启动方式切换**：`updateLaunchMode` 以 `mode` 与 `expectedMode` 校验前置条件。

1. 成功后重新读取实际系统状态，返回 `RuntimeStatusVO`。
2. 切换失败返回 500 `LAUNCH_MODE_UPDATE_FAILED`。
3. 当前状态与预期不符返回 409 `LAUNCH_MODE_CHANGED`。
4. 不因 plist 写入成功就宣称切换成功。
5. 无法重新确认实际状态时明确返回未知状态。
6. `UNRECOGNIZED` 不等于授权覆盖任何未知配置。
7. 只操作 Planloom 自身管理的 LaunchAgent。
8. 不把未经安全处理的原始异常输出作为用户错误信息。

**全局强制要求（用户指定）**：成功响应一律 `Result<T>`；DTO、VO、Entity 命名与分包不变；OpenAPI 为唯一契约来源；优先复用 Spring、JDK 与既有技术栈；不新增任务调度、工作流框架或不必要的基础设施；保持跨模块事务一致与 Bean 依赖无环；完成业务规则、实际画板、数据库设计与交互需求的对账；未实际执行的行为标为 Unverified；暂不 commit。

**第一轮同步。**

1. 契约：`HealthVO` 增加 `status`（新枚举 `HealthStatus`）与 `initialized`，`getHealth` 补 `x-problem-codes` 与描述；契约头部写入幂等键例外清单。其余 operation 在第二轮确认后写入。
2. 检查脚本：`contract-checks.py` 新增封闭例外集合 `NON_DB_WRITE_NO_IDEMPOTENCY`。
3. 数据库：[schema.md](../../../docs/design/database/schema.md) `snapshot_state` 表与状态规则、§4.8 快照处理；`schema-draft.sql`；`schema-checks/constraints.sh` 新增 7 个场景（`last_failure_code` 的取值待第二轮确认）。
4. 术语：`GLOSSARY.md` 新增「快照失效」「快照残留」，「连接状态」补「服务异常」的含义。
5. 下游 Comment：[API 草案与 MCP 工具映射](15-api-draft.md)（Q19 例外）、[契约对账与冻结](20-contract-freeze.md)（设计缺口）、[Skill 草稿与评估用例](21-skill-drafts.md)（健康检查字段）。

**第一轮验证。**

- **Verified**：`constraints.sh` 共 119 个场景，原 112 个场景的输出与改动前逐字一致，新增 7 个场景（两项失效原因并存、残留与已移除互斥、失败原因成对与枚举、残留须有失效原因）结果符合预期。
- **Verified**：`contract-checks.py` 通过（150 个 operation、460 个 schema、50 个 MCP 工具）。
- **Unverified**：Redocly、openapi-generator、Orval 在第二轮写完全部 operation 后一并运行；全部 Service、文件操作、launchctl 与安装器行为。

### 第二轮（Q13–Q20，2026-11-19 用户确认）

Q13–Q20 全部采用推荐方案，并附补充约束；Q16 的备份限定为临时迁移保护，Q20 第 8 项按用户文本修正。以用户文本为准。

**Q13 operation 清单**：19 个（新增 17 个），见 [setup-settings-snapshot-integration.md](../assets/api-coverage/setup-settings-snapshot-integration.md)。MCP 只有 `get_health`、`get_business_day_settings`，其余均为 Web 专属。未初始化时只开放 `getHealth`、`getAppShell`、`listTimeZones`、`getRuntimeStatus`、`updateLaunchMode`、setup 的五个 operation 与 integration 的两个 operation；其余声明 409 `NOT_INITIALIZED`。

1. 成功响应一律 `Result<T>`；设置页各卡片独立读取、刷新与处理错误。
2. 安装部分失败时整体返回 200，前端按逐项 `outcome` 展示真实结果；安装器整体无法执行或没有任何有效结果时返回 500 `INTEGRATION_INSTALLER_UNAVAILABLE`。
3. `UNKNOWN` 与 `UNCONFIRMED` 不得解释为未安装或操作失败。
4. 快照 `fileState` 与 `generationInProgress` 分别表达。

**Q14 错误码**：新增 13 个，`ProblemCode.x-status` 唯一对应状态码。

| 错误码 | 状态 | 细节 |
|---|---|---|
| `ALREADY_INITIALIZED` | 409 | — |
| `SETUP_IN_PROGRESS` | 409 | — |
| `SETUP_LOCATION_CHANGED` | 409 | `locationCheck` |
| `SETUP_NOT_RESUMABLE` | 409 | — |
| `PLANNING_SPACE_INCOMPATIBLE` | 409 | `locationCheck` |
| `BUSINESS_DAY_CHANGE_SCHEDULED` | 409 | `scheduledBusinessDayConfig` |
| `BUSINESS_DAY_CHANGE_INVALID` | 422 | `businessDayChangeBlockingReasons` |
| `LAUNCH_MODE_CHANGED` | 409 | `actualLaunchMode` |
| `LAUNCH_MODE_UPDATE_FAILED` | 500 | `launchModeFailure` |
| `SNAPSHOT_GENERATION_FAILED` | 500 | `snapshotFailure` |
| `SNAPSHOT_GENERATION_IN_PROGRESS` | 409 | — |
| `INTEGRATION_INSTALL_IN_PROGRESS` | 409 | — |
| `INTEGRATION_INSTALLER_UNAVAILABLE` | 500 | — |

`SNAPSHOT_GENERATION_IN_PROGRESS` 是落实用户补充约束 1、2 新增的：手动生成等待其他生成有上限，超时返回它，不宣称正在运行的生成已经停止。原始异常信息经过安全处理，不暴露凭据、业务内容或堆栈；实际可能返回的状态码都在 operation 中声明。

> 已被取代（2026-11-21）：Q15、Q16 以及第三轮第 5 条中的临时备份移除失败恢复规则，已由 [ADR 0015](../../../docs/adr/0015-planning-space-auto-provisioning.md) 与 [加减法讨论](../../planloom-trim/issues/01-trim-grilling.md) 需求 1 取代（启动时自动建库、自动升级、失败降级，删除 `/setup*`、`useExistingPlanningSpace` 与 `planloom-setup.json`）。

**Q15 初始化状态与持久化（方案 1）**：状态 `NOT_STARTED`、`IN_PROGRESS`、`FAILED`、`INTERRUPTED`、`COMPLETED`，转换写在 `SetupStatus` 描述中；新建的步骤为 `CHECK_LOCATION`、`CREATE_SPACE`、`MIGRATE_SCHEMA`、`WRITE_INITIAL_CONFIG`。应用目录的本地配置与规划空间内的 `planloom-setup.json` 共同保存恢复依据。

1. 进度标记可靠写入；恢复时核实真实目录、数据库、Flyway 迁移历史与初始化数据。
2. 第 4 步的种子数据、初始化记录与 `setup_completed_at` 在同一个写事务中提交，有重复执行保护；事务已提交而本地配置未更新或数据源未切换时进程退出，重启后识别为已完成。
3. 只有初始化成功、数据源切换且数据库可用后才开放业务 API。
4. 已有初始化任务运行时，不能在其他位置开始初始化；更换位置不删除旧位置的文件。
5. 标记文件不保存令牌或其他秘密。
6. `checkSetupLocation` 不创建任何文件；对已有 SQLite 数据库，所采用的只读方式须实测不产生 WAL、SHM 文件，且不因忽略 WAL 读到错误状态。
7. `START_SETUP`、`RESUME_SETUP` 记录实际渠道与来源（已追加到 `HistoryOperationType`）。
8. 初始化不生成 HTML 快照。

**Q16 已有规划空间的数据库版本兼容（方案 1，备份只作临时迁移保护）**：`CURRENT` 校验后直接接入，返回 `COMPLETED`；`UPGRADE_REQUIRED` 须由用户明确确认，确认内容包含位置、当前版本、目标版本与升级风险，请求带 `confirmedUpgrade{fromSchemaVersion, toSchemaVersion}`，复用后台初始化的状态与进度（`UPGRADE_EXISTING`，可返回 `IN_PROGRESS`）；`NEWER_THAN_APP` 拒绝并提示升级 Planloom；`UNREADABLE` 拒绝，不自动修复。

1. 实际升级前重新检查；位置或版本已变化时要求重新确认。
2. 升级期间禁止其他业务写入。
3. 用 `VACUUM INTO` 生成一致的临时备份，不复制正在使用的主文件；文件名受控且唯一，不覆盖已有文件。
4. 备份生成并通过完整性检查后才执行迁移。
5. Flyway 检查迁移历史、校验和与待执行迁移；禁止自动 `clean`、`repair` 或改写迁移历史。
6. 迁移后执行完整性、外键与必要的结构检查。
7. 成功后移除本次临时备份；移除失败时明确提示，不把规划空间标记为可用（`BACKUP_REMOVAL_FAILED`）。
8. 升级失败时保留恢复文件，报告位置与真实状态，不覆盖原数据库。
9. 不新增备份管理页面、常规备份或恢复入口，不恢复已删除的 F82。
10. 迁移中断后的恢复绑定原规划空间与已确认的升级依据，旧确认不能用于其他数据库或更高的目标版本。

服务正常启动时的升级、异常恢复与临时文件清理已同步给 [自主实现规则与交付切片](22-afk-rules-and-slices.md)。

**Q17 非整点日界（方案 1）**：整点只作为新写入的 API 输入约束（写入 DTO `^([01][0-9]|2[0-3]):00$`）；数据库仍允许合法的 `HH:mm`；读取模型 `BusinessDayConfigVO.boundaryTime` 支持历史非整点配置；不舍入、不重写已有配置；业务日计算仍依据实际生效的历史配置。

**Q18 路径（方案 1）**：统一用 `LocalPath{path, displayPath}`。后端完成规范化，正确处理空格、中文、Unicode、符号链接与不存在的末级目录；不经 Shell 展开，只支持 `~/` 主目录简写，不执行环境变量或命令替换；规范化路径不等于获得文件权限；路径只经 Web 专属接口与 `launchModeFailure`、`snapshotFailure` 等错误细节返回，健康检查与 MCP 工具不泄露本地路径。

**Q19 云同步检测（方案 1）**：按规范化路径与符号链接解析后的实际路径层级判断，不用普通字符串前缀；尚未创建的目录按最近存在的父目录判断；`~/Library/Mobile Documents` 与 `~/Library/CloudStorage/<服务商>-…` 为 `SYNCED`，`~/Desktop`、`~/Documents` 为 `POSSIBLY_SYNCED`；`NONE` 只表示未检测到已知同步目录；无法识别服务商时用 `OTHER`；检测只作风险提示，不阻止合法目录，不读取网盘凭据或扫描无关文件。setup 缺少云同步风险提示，记为设计缺口。

**Q20 必测场景（第 8 项修正）**：快照生成一律按以下规则执行，已写入 `schema.md` `snapshot_state` 的状态规则：

1. 在一致的数据库读快照中取得内容与失效依据。
2. 生成 HTML 临时文件。
3. 原子替换前重新检查失效依据。
4. 期间发生永久删除、关闭备注等隐私相关变化时丢弃临时文件，不发布。
5. 重新读取最新数据并生成。
6. 只有覆盖了最新失效状态的结果才清除失效标记。

最终检查、正式文件替换与标记失效的业务事务之间须有可靠的互斥，检查通过后、替换前不能再提交永久删除；不在 SQLite 写事务中等待 HTML 生成。落实方式见下方「写入时的细化」第 6 项。

必测场景（交实现切片；第一轮 Q6 的验收项同样适用）：

1. 两个并发 `startSetup` 只启动一个任务；参数相同返回同一状态，参数不同返回 409。
2. 第 3 步执行中杀掉进程，重启后为 `INTERRUPTED`，`resumeSetup` 不重复迁移、不重复写种子数据。
3. 对已有文件的目录调用 `checkSetupLocation`，前后目录内容逐字节一致。
4. 初始化完成后 setup 写入返回 409 `ALREADY_INITIALIZED`。
5. 已有待生效变更时预览为 `applicable: false`（`SCHEDULED_CHANGE_EXISTS`），提交返回 409 `BUSINESS_DAY_CHANGE_SCHEDULED`。
6. 预览之后新固化了业务日，提交返回 409 `PREVIEW_OUTDATED`。
7. 永久删除与关闭备注先后发生，两项失效原因同时保留。
8. 快照生成过程中发生永久删除，旧生成任务不得发布被删除的内容；重新生成后才清除失效。
9. 生成失败但移除成功为 `REMOVED`、不报告残留；两者都失败为 `RESIDUE`。
10. 删除成功后快照状态读取失败，前端显示「删除成功，快照清理结果尚未确认」。
11. `expectedMode` 不符返回 409；plist 写入失败返回 500 并附重新读到的真实状态。
12. Codex MCP 冲突时 Skill 照常安装、MCP 报 `CONFLICT`、已有配置逐字节不变；并发安装的第二个请求返回 409。
13. 健康检查：无效令牌 401，`Host` 错误 403，未初始化为 `UP` 且 `initialized: false`，数据库不可用为 `DEGRADED`，不返回路径。
14. 初始化第 4 步已提交、切换数据源前进程退出，恢复时不重复初始化。
15. 确认升级后数据库版本发生变化，拒绝直接迁移。
16. 临时备份创建失败，不执行升级。
17. 升级失败不开放业务 API。
18. 升级成功后清理临时备份，不长期保留可读取的旧业务数据。
19. 迁移中服务异常退出，重启后准确识别实际状态。
20. 替换前再次关闭备注导出，生成依据失效，禁止发布旧文件。
21. 服务重启后检查遗留的快照失效状态与未清理的受控临时文件。
22. 经符号链接选择云同步目录，能识别实际位置。
23. 未知或无法确认的运行状态不展示为操作成功。
24. 历史非整点日界正常参与业务日期计算。
25. 永久删除恰好在快照发布前后提交时，结束后快照仍为失效状态或已反映删除，不出现「失效标记被清除而文件未反映删除」。

**写入时的细化（依据已确认原则，交用户复核）。**

1. `SetupLocationResult` 改名为 `SetupLocationStatus`，字段 `result` 改为 `status`：契约约定 `*Result` 只用于 `Result<T>` 的响应 schema，`result-mappings.py` 会把它误判为包装类。
2. 升级接入的步骤为 `CHECK_LOCATION`、`BACKUP_DATABASE`、`MIGRATE_SCHEMA`、`VERIFY_DATABASE`、`REMOVE_BACKUP`（`SetupKind.UPGRADE_EXISTING`）；失败原因枚举 `SetupFailureCode` 含 `BACKUP_FAILED`、`BACKUP_REMOVAL_FAILED`、`INTEGRITY_CHECK_FAILED`；`SetupFailureVO.recoveryFile` 报告恢复文件。
3. 永久删除中，只有可能出现在快照中的 7 个 operation（`deleteExecutionSegment`、`deleteUnplannedActivity`、`deleteQuickFeedback`、`deletePlanItemNote`、`deleteUnplannedActivityNote`、`deleteGoal`、`deleteTask`）标记快照失效并在返回前刷新；阶段、里程碑不出现在快照中（07 Q2），不触发。第一轮推荐中「13 个」的说法有误，以此为准。
4. 预览中的延后原因用 `BusinessDayChangeDelayVO{reason, lastFixedDate, fixedBy[]}`，`fixedBy` 区分草稿、正式计划、执行时段、计划外活动与复习达标，以支持「11月17日已有正式计划」的文案。
5. 快照 Bean 拆分（`code-structure.md` 第 13 条第 7 项）：标记失效的 Bean 不依赖业务模块，由删除等写入在同一事务中调用；提交后的刷新由 Controller 在 Service 返回后调用生成入口，保持 Bean 依赖图无环，不用事件。
6. 快照发布的互斥（落实 Q20 的并发控制）：生成内容与临时文件在写事务之外完成；发布在一个短的 `IMMEDIATE` 写事务中进行，以 SQLite 写锁与标记失效的业务事务互斥：事务内复核 `invalidation_seq`，未变化才重命名替换正式文件，并以 `WHERE invalidation_seq = :seq` 条件清除失效后提交。不另设与业务事务交叉持有的锁（否则删除事务持有写锁等 JVM 锁、发布持有 JVM 锁等写锁会互相等待）；串行化生成的 JVM 锁只在进入写事务之前获取。替换后、提交前进程退出时失效保留，启动时重新处理。

**同步。**

1. 契约：17 个 operation 与相关 schema（`LocalPath`、`CloudSyncVO`、`TimeZone*`、`BusinessDay*`、`Runtime*`/`LaunchMode*`、`Setup*`、`PlanningSpaceVO`、`Snapshot*`、`Integration*`）、10 个 `*VOResult`、13 个错误码、`Problem` 的 6 个细节字段、`getAppShell` 的 `x-problem-codes`、`HistoryOperationType` 的 `START_SETUP` 与 `RESUME_SETUP`，以及 7 个永久删除 operation 的快照说明。
2. 覆盖对照：[setup-settings-snapshot-integration.md](../assets/api-coverage/setup-settings-snapshot-integration.md)。
3. 数据库：[schema.md](../../../docs/design/database/schema.md) `planning_space` 的初始化与接入说明、`snapshot_state` 状态规则（Q20 的生成规则）、第 8 节验证状态；DDL 与 `constraints.sh` 在第一轮已改。
4. 术语：`GLOSSARY.md` 新增「数据结构升级」。
5. 工程规范：[code-structure.md](../../../docs/engineering/code-structure.md) 第 13 条第 7、8 项。
6. 下游：[契约对账与冻结](20-contract-freeze.md)（设计缺口与冻结核对项）、[Skill 草稿与评估用例](21-skill-drafts.md)（`get_business_day_settings` 字段）、[自主实现规则与交付切片](22-afk-rules-and-slices.md)（启动升级、恢复、临时文件清理与验收项；`Blocked by` 增加 53）；map 的「Not yet specified」毕业为 [MCP 与 Skill 评估种子数据](53-mcp-eval-seed-data.md)。
7. ADR：[ADR 0005](../../../docs/adr/0005-backend-runtime-and-persistence.md) Consequences 补数据结构升级的安全边界（Unverified），[ADR 0008](../../../docs/adr/0008-local-service-launchd-and-request-protection.md) 快照写入补失效、残留与发布事务；[初步覆盖对照](../assets/api-coverage/initial-coverage.md) 与 ticket 15 第三轮待定项 4、5 标为已落实。

**第二轮验证。**

- **Verified**：Flyway 12.4.0 + sqlite-jdbc 3.53.4.0（Java 25，离线）加载最终 DDL：49 张表、78 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空，`PRAGMA foreign_keys` 为 1；`snapshot_state` 的失效原因与时刻不成对、残留与已移除同时出现被 CHECK 拒绝，两项失效原因并存被接受。
- **Verified**：`constraints.sh` 119 个场景（第一轮已运行，第二轮未改 DDL）。
- **Verified**：Redocly 2.78.0 lint 0 个 error（1 个原有的 `info-license` 警告；细化第 6 项改写 `generateSnapshot` 描述后重跑结果相同）；首次运行发现 4 处 `anyOf` 可空引用带同级 `description`，违反自定义规则 `nullable-ref-idiom`，已把说明移到父 schema。反向夹具输出与 `redocly-bad-fixture.log` 一致。
- **Verified**：`contract-checks.py` 通过（167 个 operation、551 个 schema、51 个 MCP 工具，PENDING 为 0）；在契约副本中删去 `updateBusinessDaySettings` 的幂等键并改错一个错误码的状态，两处都被检出，说明例外清单没有放过清单外的写入。
- **Verified**：openapi-generator 7.27.0（探针配置副本，Java 25，离线）生成并编译通过；`result-mappings.py` 推导 78 条 `schemaMappings`，`--check` 一致；167 个 endpoint 全部返回 `com.planloom.common.result.Result<…>`（10 个为 `Result<java.lang.Void>`），新增 `SetupApi`、`SnapshotApi`、`IntegrationApi`；模型中没有 `Object` 字段或 `Map`。
- **Verified**：Orval 8.48.0 生成 Web、MCP fetch 与 zod，`tsc` 通过；zod 中没有 `z.any` 或 `z.unknown`；MCP 端包含 `get_business_day_settings`。
- **Unverified**：全部 Service 与运行时行为，包括后台初始化与恢复、只读打开不产生 WAL/SHM、`VACUUM INTO` 与 Flyway 升级流程、launchctl 读取与切换、安装器子进程与超时、云同步检测、快照生成的互斥与替换前复核、启动时恢复；Spring Security 对健康检查的实际响应（探针 `ChannelFilter` 对无效令牌仍返回 403，须改为 401）；MCP 适配与 Codex 实际调用。

### 结案（2026-11-19）

本 ticket 产出 setup、settings、snapshot、integration 四个模块的 19 个 operation（新增 17 个）、schema、错误码与 `x-mcp-tool` 映射，`HealthVO` 定稿，以及快照失效与残留的数据库设计；ticket 15 的待定项 4（查看日志）、5（处理冲突）已定；永久删除的快照残留告知方式已定（删除仍返回 `Result<Void>`，之后读取快照状态）。设计缺口交 [契约对账与冻结](20-contract-freeze.md)。

### 第三轮（结案后复核，2026-11-19 用户确认）

用户同意写入时的细化 1–6，保留 [MCP 与 Skill 评估种子数据](53-mcp-eval-seed-data.md) 及其对 ticket 22 的阻塞，并补充以下约束；以用户文本为准。ticket 保持 resolved。

1. **`SNAPSHOT_GENERATION_IN_PROGRESS`（409）**：手动生成等待超时且其他生成仍在执行时返回；不取消其他生成，不宣称生成失败，不把等待超时记为生成失败（不写 `last_failure_*`）。
2. **快照发布并发控制**：一致读事务内取数据与失效序号 → 写事务外生成临时 HTML → 短写事务内复核失效序号、有效时原子替换、按条件清除失效并更新状态 → 提交。序号不一致时禁止发布旧文件；不得无条件清除失效标记；写事务内只做必要的校验、替换与状态更新；不引入与 SQLite 写锁有锁顺序冲突的机制；替换成功而提交失败时保守保留失效状态；临时文件纳入异常退出后的清理。数据库事务与文件操作不具备跨资源原子性，各中断位置的恢复行为须实测。短写事务内的原子文件替换记为「外部操作不在数据库事务中执行」的唯一明确例外（`code-structure.md` 第 13 条第 8 项）。
3. **命名**：同意 `SetupLocationStatus`；`Result<T>` 规范不变。
4. **永久删除触发**：按快照内容与派生数据核对全部 9 个永久删除 operation：7 个影响快照（执行时段影响累计实际耗时，目标影响计划项的所属目标）；`deletePhase`、`deleteMilestone` 不出现在快照中，有任务归属时删除被阻断，不改变派生内容，不触发。完整触发清单统一维护在 `schema.md` `snapshot_state` 的对照表（07 Q11 → operation），各模块不重复定义判断规则。
5. **数据库升级与日界变更**：同意四步升级与类型化失败原因、预览展示延后的实际原因。临时备份移除失败的恢复规则：持久化已完成的升级步骤；不开放业务 API，健康检查、初始化状态读取与 `resumeSetup` 可用；页面提示「数据库已升级成功，临时备份尚未清理」，显示备份路径、失败原因与手动处理方法；复用 `resumeSetup` 与现有重试入口，不新增清理接口；重试时核实数据库版本、完整性与备份状态，只继续未完成的清理；用户已手动移除时核实后完成；异常退出后可恢复，不重复备份或迁移；不提供忽略残留强制进入的入口；只清理本次升级生成且可可靠识别的受控备份，不删除用户自建的备份。不恢复 F82，不增加备份管理或常规备份功能。
6. **失效标记与刷新解耦**：失效标记由独立的 Service 能力负责，不依赖其他业务模块；永久删除事务内只调用失效标记；Controller 在业务事务提交后调用统一刷新入口，不实现快照业务逻辑；自动、手动与启动恢复共用同一生成流程与并发控制，不得绕过；刷新失败不改变已提交的删除结果；不引入事件总线或循环依赖。
7. **ticket 53**：阻塞 ticket 22 的是评估方案设计完成（种子数据结构与场景、MCP 工具覆盖、Skill 工作流场景、预期结果与数据库状态、异常场景、隔离与重置），不要求业务代码实现前完成真实评估；53 不反向依赖 22；评估与验收只用 Codex。
8. 无效 MCP 令牌在探针中返回 403 的已知问题已登记到 ticket 22 的实现切片验收条件。契约校验、生成器编译与 DDL 验证不等于业务实现验证，运行时行为继续为 Unverified。

**第三轮同步。** [schema.md](../../../docs/design/database/schema.md) `snapshot_state` 状态规则第 5、6 条与快照刷新触发清单、`planning_space` 的备份移除失败恢复规则；契约 `useExistingPlanningSpace`、`resumeSetup` 描述与 `SetupFailureCode` 说明；[code-structure.md](../../../docs/engineering/code-structure.md) 第 13 条第 7、8 项；ticket 20、22、53 的 Comment。

**第三轮验证。**

- **Verified**：Redocly 0 个 error（1 个原有警告）；`contract-checks.py` 通过（167 个 operation、551 个 schema、51 个 MCP 工具）。本轮只改描述文字，未改 DDL 与 schema 结构，未重跑 Flyway、生成器与 `constraints.sh`。
- **Unverified**：同第二轮，另加发布事务内文件替换的各中断位置恢复、临时 HTML 与临时备份的启动清理、备份移除失败后的 `resumeSetup` 恢复。
