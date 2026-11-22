# 50: 契约草案：schedule、rule 与 repetition

Type: grilling
Status: resolved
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

## Answer

> 部分已被取代（2026-11-21）：按星期分别配置的周模板、生效日期与待生效版本、保存生效预览、复制到其他星期、作息完整覆盖（不留缺口）与示例预填，已由 [ADR 0016](../../../docs/adr/0016-schedule-base-template.md) 与 [加减法讨论](../../planloom-trim/issues/01-trim-grilling.md) 需求 3+4 取代。

### 第一轮（Q1–Q7，2026-11-18 用户确认）

Q1–Q5 选方案 1，Q6 采用修正后的方案 1，Q7 选方案 2，并附补充约束；以用户文本为准。本轮未提问、直接沿用已定规则的事项：

- 规则正文修改由两个渠道共用一个 operation，属于普通写入；
- 调整适用范围、停用与恢复是重大操作，两个渠道共用 operation，Web 先预览再执行，MCP 返回 202，`data` 用 `RuleWriteOutcomeVO`；
- 恢复「目标范围已清空」的规则须带至少一个目标（06 Q26.4）；
- 作息例外保存后立即生效，不设单独的预览；
- 作息、活动标签与复习的写入只限 Web；
- 规则变更历史由 ticket 51 提供。

**Q1 作息页的保存拆成三个独立 operation。** `saveWeekTemplate`、`updateScheduleSettings`、`updateRepetitionSettings` 各自使用独立的版本域、事务与幂等键。

1. 只提交实际修改过的对象。
2. 前端分别记录各项结果，允许部分成功；已成功的内容不重复提交，失败的内容保留为未保存，解决冲突后重试。
3. 设置的变化会影响周模板预览结果时，须基于新的有效设置重新预览。
4. 不新增跨模块的统一保存接口。

**Q2 同一时间最多一份尚未生效的周模板版本。** 已有待生效版本时修改它并保留修订历史，没有时新建。

1. 生效状态由后端按当前业务日期判断；生效日期不得早于下一个业务日期。
2. 已生效版本不可修改；同一写事务内检查待生效版本的数量与实际生效状态，不因跨过日界而误改已生效的版本。
3. 不删除、不覆盖历史配置版本。

**Q3 周模板按整份快照检测冲突。** 不做时段级自动合并。

1. 请求准确绑定编辑所依据的模板身份、版本，以及当时是否存在待生效版本。
2. 能检出四种情况：其他标签页修改了待生效模板；原本没有待生效模板，但其他标签页已经创建；原模板已经生效；编辑基准已变化。
3. 冲突返回 `WEEK_TEMPLATE_CHANGED`。
4. 周模板与作息例外共用覆盖校验，不完整时返回 `SCHEDULE_COVERAGE_INVALID`，附类型化的缺口与重叠区间。
5. 遵守 ADR 0001 的业务日边界、时区与 DST 规则。

**Q4 示例周模板由后端生成。**

1. 按当前有效日界与作息规则生成，使用真实可用的活动标签 ID，与正式周模板共用覆盖校验。
2. 只用于预填编辑器；读取不写数据库、不固化未来业务日；用户主动保存后才建立周模板。
3. 不静默引用已停用标签，不自动恢复标签；缺少生成合法示例所需的标签时明确提示用户调整标签配置。
4. 前端不维护另一套示例生成规则。

**Q5 新建长期规则属于重大操作，带明确日期区间的临时规则属于普通操作。**

1. Web 发起的重大新建遵守「预览 → 确认 → 执行」；MCP 发起时生成 `RULE_CREATE` 待确认变更，确认前不得创建实际生效的规则。
2. `RULE_CREATE` 在规则尚未创建时允许 `target_id` 为 NULL，其他类型仍要求有效目标 ID。
3. 创建提议含完整、类型化的规则正文与适用范围；确认时同一事务内重新校验内容、范围与目标有效性并创建规则，建立提议与新规则 ID 的关联；拒绝、失效或被取代的提议不留下规则。
4. 「同一目标最多一条待确认变更」不把所有没有 `target_id` 的新规则提议视为同一目标。
5. 幂等重放不重复创建规则或提议。
6. `PendingChangeVO` 能表达目标对象尚未创建，不生成虚假 ID。
7. 实际创建返回 201，生成待确认变更返回 202，统一为 `Result<RuleWriteOutcomeVO>`。
8. 新规则提议在 rules 页审核，计入对应导航徽标；审核区与缺失的确认交互记为设计缺口，交 ticket 20。

**Q6（修正后的方案 1）确认与撤销达标的序列状态要求不同。**

- 确认达标：只有进行中的序列允许；已暂停、已结束、已作废的序列禁止。
- 撤销达标：进行中、已暂停、已结束的序列允许撤销最近一次有效达标；已作废的序列禁止；后续轮次已达标时不允许撤销更早的轮次。

1. 进行中的序列撤销后仍为进行中；已暂停的仍为已暂停，不自动恢复排程；已结束的序列撤销最后一轮后恢复为进行中。
2. 撤销达标、轮次回退、后续到期日重算、版本更新与审计在同一事务中完成；不改已冻结的正式计划，不删除历史达标记录；不能借撤销达标恢复已作废的序列。
3. 目标暂停造成的暂不可排程，仍与序列自身的暂停状态区分。

**Q7（方案 2）新增 Web 专属的 `enableActivityTag`。** 本轮明确批准的新增功能。

1. 恢复原标签的 ID、名称、分类与内置属性，重新参与可用标签选择。
2. 校验名称唯一性等既有约束；存在同名的启用标签时返回冲突，不自动合并、改名或停用其他标签。
3. 不修改历史计划、执行记录与统计归属。
4. 内置标签仍禁止改名与永久删除；停用前仍检查当前有效周模板与未来作息例外的引用。
5. 不新增 MCP 写入权限；恢复入口记为设计缺口，交 ticket 20。

**第一轮同步（2026-11-18）。**

1. 数据库：`pending_change.target_id` 改为可空，加表级 CHECK（只有未执行的 `RULE_CREATE` 可为 NULL）；[schema.md](../../../docs/design/database/schema.md) 第 4.7、6、8 节、DDL 与 `constraints.sh` 已同步，见 [数据库设计](14-database-design.md) 补记。
2. 公共 schema（记为公共 schema 改动）：`PendingChangeTargetVO.id` 改为必有可空，只在未执行的 `RULE_CREATE` 时为 null；规则类 `changeType` 与字段块在第二轮写入。
3. 下游 Comment：ticket 20（设计缺口）、ticket 21（规则新建与复习达标的语义）。

**第一轮验证。**

- **Verified**：`sqlite3` CLI 运行 `constraints.sh` 共 101 个场景：新增 4 个场景，覆盖无目标的 `RULE_CREATE` 与多条并存、其他类型无目标被拒、已执行却无目标被拒、写入新规则 ID 后执行；原 97 个场景的输出与改动前逐字一致。
- **Verified**：Redocly lint 0 个 error；`contract-checks.py` 通过。
- **Unverified**：新 DDL 未重新经 Flyway 加载（第二轮执行）；全部 Service 行为。

### 第二轮（Q8–Q12，2026-11-18 用户确认）

全部选方案 1，并附补充约束；以用户文本为准。用户同意按第二轮完整清单执行：本模块 31 个 operation 已写入 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml)，覆盖对照见 [schedule-rule-repetition.md](../assets/api-coverage/schedule-rule-repetition.md)。

**Q8 复习相关的英文命名。** 模块名、tag 与设置路径继续用 `repetition`；业务对象、operation 与 VO 用 `ReviewSequence`、`ReviewRound`、`ReviewPass`。工具 `list_due_repetitions` 改名为 `list_due_review_rounds`，不保留别名；契约、工具清单与文档引用同步，Skill 与评估用例尚未创建，记入 ticket 21。

**Q9 `createRule` 只限 MCP。** 新建临时规则直接生效（201）；新建长期规则生成 `RULE_CREATE` 待确认变更（202）；Web 只审核新规则提议。不新增 Web 新建规则接口、新建预览接口与页面入口。第一轮 Q5 中「Web 发起重大新建」一句由本条修正。

**Q10 共用 `listRules`。**

1. 日期按业务日期匹配，区间包含起止日期。
2. 全局规则与「目标范围已清空」的规则要区分，不能只凭目标集合为空就当作全局规则（`RuleScopeKind.GOAL_SCOPE_EMPTIED`）；后者不参与规划匹配，恢复时必须至少关联一个目标。
3. 多目标匹配按集合交集，同一规则只返回一次。
4. 页面用法的 `statusCounts` 不受 `includeDisabled` 影响；规划用法（带 `date`）只返回该日期实际生效的规则。
5. 参数组合：只带 `goalIds` 不带 `date`，或带 `date` 时又带 `includeDisabled`，返回 400。
6. 后端不推断优先级，不做语义冲突分析，不自动裁决。

**Q11 停用活动标签。** 直接调用 `disableActivityTag`，同一写事务内完成引用检查与停用；有阻断引用时返回 409 `ACTIVITY_TAG_IN_USE`，附类型化引用清单（当前周模板时段、待生效模板时段、今天及未来的作息例外日期）。历史计划、历史执行记录与已失效的作息配置不阻断停用。恢复启用沿用第一轮 Q7。

**Q12 `getEffectiveSchedule` 区间。** 最多 31 个业务日期，包含 `from` 与 `to`（例如 11-01 至 12-01）。缺少起止、格式非法、`from` 晚于 `to`、超过 31 天都返回 400。未固化的业务日期按配置历史计算，不写数据库；遵守 ADR 0001，不按固定 24 小时推算。

**写入时相对第二轮清单的细化（依据已定规则，未改变已确认的决定）。**

1. `createRule` 的 409 改为 `PENDING_CHANGE_RESOLVED`（要取代的提议已是终态）；要取代的不是 `RULE_CREATE` 时返回 422 `REFERENCE_INVALID`。
2. `ACTIVITY_TAG_IN_USE` 的引用清单增加 `pendingTemplateSlotCount`，覆盖待生效模板（Q11）。
3. `saveWeekTemplate` 修改待生效版本返回 200、新建返回 201，`data` 都是 `WeekTemplateVersionVO`。
4. 新增枚举 `ColorKey`（十种 `color/label-*` 令牌键），`ActivityTagVO.colorKey` 与请求共用它。

**第二轮同步。**

1. 契约：31 个 operation；规则类 `changeType`（`RULE_CREATE`、`RULE_SCOPE_CHANGE`、`RULE_DISABLE`、`RULE_ENABLE`）及其在 `PendingChangeVO` 上的字段块；13 个错误码；`Problem` 新增 `weekTemplateChanged`、`coverageIssues`、`existingScheduleExceptionId`、`activityTagReferences`、`reviewPassConfirmedAt`。
2. 覆盖对照文档里的旧 operation 名已改名；[API 草案与 MCP 工具映射](15-api-draft.md) Q23 加了改名注记。
3. 下游 Comment：ticket 20、21、51。

**必测用例（实现切片）。**

1. 待生效版本存在时另一标签页再保存，返回 409 `WEEK_TEMPLATE_CHANGED`；跨过日界、待生效版本已经生效后再保存，同样被拒绝，已生效版本不变。
2. 覆盖校验在日界 02:00、06:00 与 DST 切换日的结果（ADR 0001）。
3. 第 3 轮的承载记录早于到期日或早于第 2 轮完成日期时被拒；同键重放返回原 201，不重复推进。
4. 已结束的序列撤销第 5 轮后为进行中；已暂停的序列撤销后仍为已暂停；已作废的序列撤销被拒。
5. 新建长期规则只生成提议，确认前 `listRules?date=` 不返回它；确认后才创建规则并写入提议的 `target_id`。
6. 停用标签：只被历史计划引用时可以停用；被待生效模板引用时返回 409。

**第二轮验证。**

- **Verified**：Redocly 2.78.0 lint 0 个 error，1 个原有的 `info-license` 警告；反向夹具的错误数与 `redocly-bad-fixture.log` 相同（14 处）。
- **Verified**：`contract-checks.py` 通过：148 个 operation、425 个 schema、48 个 MCP 工具，PENDING 只剩 ticket 51 的 `HistoryEntryVO`。
- **Verified**：openapi-generator 7.27.0（离线）生成并编译通过；`schemaMappings` 共 65 条 `*Result` 映射加 `ResultCode`，`--check` 一致。148 个 endpoint 全部返回 `com.planloom.common.result.Result<…>`，其中 10 个为 `Result<java.lang.Void>`；模型中没有 `Object` 字段或 `Map`。
- **Verified**：Orval 8.48.0 生成 Web、MCP fetch 与 zod，`tsc` 通过；zod 中没有 `z.any` 或 `z.unknown`。
- **Verified**：最终 `schema-draft.sql`（含第一轮的 `pending_change.target_id`）用锁定版本重新经 Flyway 加载：49 张表、74 个索引、33 个触发器，`PRAGMA foreign_key_check` 为空；`constraints.sh` 101 个场景通过。
- **Unverified**：全部 Service、Mapper 与事务行为（覆盖校验、待生效版本判定、达标推导与撤销、规则匹配、`RULE_CREATE` 确认）；生成代码运行时的序列化；MCP 适配与 Codex 实际调用。

### 结案（2026-11-18）

本 ticket 产出 schedule、rule、repetition 三个模块的全部 operation、schema、错误码与 `x-mcp-tool` 映射，规则类待确认变更（含无目标的 `RULE_CREATE`），以及恢复启用活动标签这一新增功能。设计缺口与待对账事项见覆盖对照，交 [契约对账与冻结](20-contract-freeze.md)。

### 结案后修正：规则徽标计数（2026-11-19，[契约对账与冻结](20-contract-freeze.md) 第二轮 Q8 用户决定，ticket 保持 resolved）

`AppShellVO.pendingRuleChangeCount` 改为统计 `target_type = RULE` 的全部 `PENDING` 提议，包括 `target_id` 仍为 NULL 的 `RULE_CREATE`；导航「规则与决策」徽标只在计数为 0 时隐藏。修正第一轮 Q3 第 3 条「只统计主目标类型为 RULE 的提议」的字面读法：还没有任何规则时，新规则提议也须在导航中可见。Components 说明的修改见 [设计缺口补画](54-design-gap-fill.md) G36。
