# 20: 契约对账与冻结

Type: grilling
Status: resolved
Blocked by: 15, 19, 47, 48, 49, 50, 51, 52

## Question

逐页核对 API 是否覆盖页面所需的全部数据、状态与操作，解决前后端冲突，按 map Notes 中的冻结标准冻结 docs/contracts/openapi.yaml。

## Comments

- 来自 [task-list 设计](34-task-list-design.md)：任务列表的数据需求见其 Answer 第 11 条（筛选维度含派生的已开始与「不归属任何目标」、排序以任务 ID 稳定、`status` 缺省与 `all` 的区分、按当前业务日期的期限说明、每行的本身累计耗时与不可排程原因、去重总数、新建独立任务幂等）。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第三轮（2026-11-18 用户决定）：冻结前须通过完整前端设计覆盖验收——合并 [初步覆盖对照](../assets/api-coverage/initial-coverage.md) 与五个模块契约 ticket 的覆盖对照表，对 `planloom.fig` 全部已定稿页面与画板（含状态变体、弹窗、浮层与局部状态板）逐页确认字段、交互与状态都有对应 operation 与 DTO/VO，覆盖状态全部为「已覆盖」或「不需要接口」（附理由）；不存在重复接口或无需求的接口；设计与业务规则的冲突全部经用户确认。API 依据四类资料：定稿功能说明与业务规则、数据库设计与 ADR、定稿页面需求与交互规范、实际设计文件画板与 Components。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第四轮：完整覆盖验收包含权限覆盖——每个 operation 的渠道（`x-mcp-tool` 与 `security`）与已定稿权限一致，按渠道拆分的 operation 字段范围符合业务规则。
- 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 第一轮（2026-11-18 用户决定）：
  1. 前端设计缺口（Q8）：day-plan「变体 / 标为已完成 任务完成确认」与 day-review「变体 / 计划外活动详情 复习待确认」的「确认任务完成」只显示任务完成标准，缺少未完成子任务（05 Q15.7）与「将自动开启复习序列」（06 Q8），须补进现有确认弹窗。
  2. 前端设计缺口（Q18）：执行时段的修改、作废、恢复与永久删除；快捷反馈与执行备注的作废、恢复与永久删除；计划外活动的恢复与永久删除；计划外活动的开始与停止计时，四页画板均无入口。契约照业务规则提供（Web 专属），不据画板收窄；缺口逐项列在本模块覆盖对照表中，由本 ticket 统一核对。
  3. 安全验收（Q10）：每个 operation 声明 401 与 403（Redocly `planloom/security-responses`）；实现须验证无效 Bearer 返回 401 且带 `WWW-Authenticate`、不回退为 Web，Host、Origin、`Sec-Fetch-Site`、CSRF 拒绝返回 403 `REQUEST_REJECTED`，有效令牌调用 Web 专属 operation 返回 403 `CHANNEL_FORBIDDEN`。
- 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 结案（2026-11-18）：覆盖对照 [dayplan-execution-dayreview.md](../assets/api-coverage/dayplan-execution-dayreview.md)。须在本 ticket 核对：
  1. 7 项设计缺口：完成确认弹窗、执行时段的修改/作废/恢复/删除、备注的作废/恢复/删除、快捷反馈恢复与删除、计划外活动恢复与删除、计划外活动计时、恢复执行确认。
  2. 待对账事项：
     - 生活计划项名称的派生方式；若要固化名称，需要改快照表；
     - 永久删除的快照残留报告（与 ticket 52 一并决定）；
     - `listDraftRevisions` 的响应大小实测。
  3. 实现切片的必测用例，见 ticket 48 Answer「必测用例」，其中包括「拒绝草稿 A 后创建同版本的草稿 B，再提交针对 A 的请求」。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第一轮（2026-11-18 用户决定）：
  1. 设计缺口，契约照业务规则提供，不据画板收窄：
     - goal-detail：暂停目标、恢复目标，以及里程碑暂停、恢复、取消，缺少「预览 → 确认」弹窗（02 Q11）；
     - goal-detail：成果证明缺少撤回入口（Q13）；
     - task-detail：缺少以任务为主目标对象的待确认变更审核卡片（Q9）；
     - Shell/TopBar：缺少导航「任务」的待确认数量徽标（Q9）；
     - task-list：行内缺少「有待确认变更」标记（Q9）；
     - task-detail：执行历史缺少「加载更多」（Q14）。
  2. 权限核对：重大操作两个渠道共用 operation，`previewBasis` 只限 Web 且必填，`aiNote`、`supersedesPendingChangeId` 只限 MCP，由后端按渠道校验（Q4）；MCP 工具输入 schema 不暴露 `previewBasis`。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第二轮（2026-11-18 用户决定）：覆盖对照 [goal-task-pendingchange-decision.md](../assets/api-coverage/goal-task-pendingchange-decision.md)。须在本 ticket 核对：
  1. 设计缺口：在第一轮所列缺口之外，goal-detail 还缺阶段与里程碑的永久删除入口；前端须按 `PendingChangeVO.status` 显示确认结果（200 也可能是 `INVALIDATED`）。
  2. 已确认（2026-11-18，ticket 49 结案后修正）：预览依据只计入直接写入对象的 ID 与版本，以及受影响对象中与本次操作相关的业务事实（含内部事实），间接关联对象的无关修改不使预览失效；`bound_versions` 规则暂不变。冻结验收须含：列出对象的无关修改不触发 `PREVIEW_OUTDATED`，直接写入对象的版本变化触发。
- 来自 [契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md) 第一轮（2026-11-18 用户决定）：设计缺口：
  1. rules 页缺少「新规则提议」（`RULE_CREATE`）的审核区与确认交互；
  2. schedule 页缺少已停用活动标签的「恢复启用」入口（新增功能 `enableActivityTag`）。

  另须核对：作息页的保存拆成周模板、作息设置、复习默认间隔三个 operation，前端按对象分别记录结果并允许部分成功。
- 来自 [契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md) 第二轮（2026-11-18 用户决定）：覆盖对照 [schedule-rule-repetition.md](../assets/api-coverage/schedule-rule-repetition.md)。设计缺口沿用第一轮两项（新规则提议审核区、恢复启用活动标签入口）；Web 不新建规则，只审核 `RULE_CREATE` 提议。
- 来自 [契约草案：stats 与 audit](51-contract-stats-audit.md)（2026-11-19 结案）：覆盖对照 [stats-audit.md](../assets/api-coverage/stats-audit.md)。设计缺口：
  1. stats「按活动类别」画板中的「未归类」扇区不应存在（每条执行时段都有活动标签），「未归类」与目标维度的「未归属」不得混用；
  2. stats 日视图摘要「有记录 3 天」「记录日均」文案错误（记录日均始终按有记录的业务日期计算，分桶数另用 `recordedBucketCount`）；
  3. stats 分类投入缺少环形图构成口径说明（扇区按各项之和归一化，图例占比为真实投入占比、目标维度合计可超过 100%）与 `overlapSeconds > 0` 时的共享投入说明；
  4. rules 变更历史浮层未画提议条目（第一轮 Q12 要求显示，带当前状态），「当前」按 `HistoryEntryVO.contentVersion` 显示，不按排序位置；
  5. goal-detail、task-detail、rules 的变更历史未画「永久删除」条目（名称为占位）与作息例外普通删除的区别展示。
  冻结时另须核对：`HistoryOperationType` 按各模块写入 operation 对账（ticket 52 追加 setup、settings 类型）；`FieldValue` 的 `type` 与字段块一致性、`HistoryField` 与 `FieldValueType` 的对应表由契约验收测试保证。
- 来自 [契约草案：stats 与 audit](51-contract-stats-audit.md) 第三轮（2026-11-19 用户决定）：真实数据量下的统计查询、变更历史分页、索引使用与查询性能纳入实现阶段验收（交 `/to-spec`）；`pending_change.resolved_operation_id` 是否加索引按实测决定。
- 来自 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第一轮（2026-11-19 用户确认）设计缺口：
  1. 快照文件名统一为 `planloom-snapshot.html`；settings 画板（默认页与全部变体）写的是 `planloom.html`。
  2. 「settings / 变体 / 快照残留警告」显示已永久删除对象的名称（「任务「算法练习」已永久删除」），违反永久删除的隐私规则，改为不含名称的说明；同一画板「新快照已生成，但旧文件仍可能残留」与单文件原子替换矛盾，残留只在「新快照生成失败、旧快照也无法移除」时出现（07 Q3.6，与 goal-detail、task-detail 的残留弹窗一致）。
  3. 没有画板显示「已安排、尚未生效」的日界或时区变更、配置历史，以及已有待生效变更时「修改」的禁用提示（Q8：同一时间最多一项待生效变更）。
  4. 「启动方式切换失败」的「查看日志」按钮改为与实际行为一致的名称（如「复制日志目录」），不新增日志读取接口（Q10）。
  5. 「服务异常」「服务不可用」「尚未初始化」须区分展示（Q2）；settings 只画了「服务不可用」。
  6. 永久删除成功后读取快照状态失败时，提示「删除成功，快照清理结果尚未确认」（Q6），没有对应画板。
- 来自 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第二轮（2026-11-19 用户确认）设计缺口与核对项：
  1. setup 没有云同步风险提示（13 Q4 要求；契约 `SetupLocationCheckVO.cloudSync` 已提供）。
  2. setup 没有已有规划空间数据库版本的四种状态：需要升级（确认内容含位置、当前与目标版本、风险）、升级进行中与失败（含恢复文件位置、备份移除失败）、版本过新、无法读取。
  3. 设置弹窗与 setup 的日界 Select 只列整点 `00:00`–`23:00`；历史非整点配置照常显示。
  4. AI 集成的 `UNKNOWN`（检查失败）与 `UNCONFIRMED`（安装结果无法确认）状态没有画板，不得显示为未安装或失败。
  5. 快照「手动生成」等待超时（409 `SNAPSHOT_GENERATION_IN_PROGRESS`）与 `generationInProgress` 没有画板。
  6. 冻结时核对：本模块 19 个 operation 的覆盖见 [setup-settings-snapshot-integration.md](../assets/api-coverage/setup-settings-snapshot-integration.md)；幂等键例外清单只含 ticket 52 Q4 的 7 个 operation。
- 来自 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第三轮（2026-11-19 用户确认）设计缺口：setup 没有「数据库已升级成功，临时备份尚未清理」状态（显示备份路径、清理失败原因、手动处理方法与「重试」，不提供跳过入口）。冻结时核对：快照刷新触发清单以 `schema.md` `snapshot_state` 的对照表为唯一来源，新增永久删除 operation 须同步该表。

## Answer

### 第一轮（Q1–Q5，2026-11-19 用户确认）

前置事实（Verified）：Redocly 2.78.0 lint 0 个 error，只有 1 个 `info-license` 警告；51 个 `x-mcp-tool` 与 [API 草案与 MCP 工具映射](15-api-draft.md) Q23 清单（含 ticket 49、50 的改名与新增）逐项一致；五张模块覆盖对照表的条目都是「已覆盖」（其中部分标注「设计缺入口」）；`contract-checks.py` 通过（167 个 operation、551 个 schema、51 个 MCP 工具）。

**Q1 设计缺口：先冻结契约，另开 ticket 补画。** 新建 [设计缺口补画](54-design-gap-fill.md)（HITL task，按页面设计串行流程修正画板、补画缺失界面，经用户确认后重新导出 PNG），并加入 [自主实现规则与交付切片](22-afk-rules-and-slices.md) 的 `Blocked by`（原有依赖保留）。每项缺口都追溯原 ticket、业务规则、契约 operation 与相关画板，并写明验收条件。补画中发现真实的契约缺陷时，走正式契约变更流程，不得擅自修改冻结契约。

**Q2 生活计划项名称：固化。**
1. `draft_revision_item`、`plan_version_item` 新增 `life_title`。`LIFE` 必须有非空、非空白的值，其他类型必须为 NULL（表级 CHECK）。
2. 生成时优先复制包含该项的有效作息时段的 `activity_name`，没有时复制活动标签名称。
3. 草稿修订与正式计划版本复制时原样继承；只调整时间不重新确定名称；只有更换活动来源（活动标签）或重新生成计划项时才重新确定。
4. 读取 `LIFE` 的 `title` 只读固化名称，不依赖当前作息配置。
5. 已同步：`openapi.yaml`（`DayPlanItemVO.title` 描述；`DraftItemVO`、`PlanVersionItemVO` 的 `title` 补充说明，结构不变）、`schema.md`（4.4 节、两张表、第 7 节需求覆盖对照表）、`schema-draft.sql`、`constraints.sh`（新增 4 个场景），以及 [覆盖对照](../assets/api-coverage/dayplan-execution-dayreview.md)「待对账事项」1 与 [数据库设计](14-database-design.md) 补记。历史名称一致性的 Service 验收列入实现阶段验收清单。

**Q3 实现阶段验收清单：汇总。** 建立实现阶段验收清单，记录来源 ticket、验收场景、前置条件、预期结果、所属实现切片（由 `/to-spec` 分配）与验证状态。预览依据的描述以本条为准：直接写入对象计入身份与版本；间接关联对象只计入与当前操作相关的业务事实，不计入整个对象的版本；无关事实变化不导致 `PREVIEW_OUTDATED`，相关事实或影响范围变化必须导致 `PREVIEW_OUTDATED`，两类情况都纳入验收测试。冻结时不要求尚未实现的业务能力通过运行时验收，但当前可执行的契约、DDL、生成器与静态校验必须通过。

**Q4 Redocly 配置迁入正式契约目录。** `docs/contracts/redocly.yaml` 与 `redocly-plugin.mjs`（四条自定义规则均为 error）；关闭 `info-license`；`docs/contracts/package.json` 与 `package-lock.json` 锁定 `@redocly/cli` 2.78.0（官方 registry）；反向夹具 `redocly-bad-fixture.yaml`，其输出快照为 `redocly-bad-fixture.expected.txt`。标准命令（在 `docs/contracts/` 下执行）：`npm ci --registry https://registry.npmjs.org`、`npm run lint`、`npm run lint:fixture`（与快照逐字比对，去掉耗时）。`docs/contracts/node_modules/` 加入 `.gitignore`。

**Q5 冻结 tag。** 在当前分支的契约冻结提交上打本地 annotated tag `contract-v1.0.0`。本轮不提交、不打 tag；第二轮全部解决、冻结前检查完成、用户最终确认后再执行。届时检查 ticket 51、52 的遗留修改与工作区，保证冻结基线完整，不误提交无关修改。不合并 `main`，不推送分支或 tag。

另：永久删除后的快照残留沿用 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 的决定（返回 `Result<Void>`，之后读取快照状态），不再讨论。

**第一轮同步的补充（2026-11-19 用户要求）。**
1. `life_title` 的 CHECK 原用 `trim(life_title)`，而 SQLite 的 `trim` 默认只去除空格，仅含制表符或换行的值会通过（实测 `trim(char(9)) <> ''` 为真）。现改为 `trim(life_title, char(32, 9, 10, 11, 12, 13, 160, 12288)) <> ''`，覆盖空格、制表符、换行、回车、垂直制表、换页、不换行空格与全角空格。`constraints.sh` 共新增 7 个场景（合法名称被接受；缺失、空格、制表符与换行、全角空格与不换行空格、非 `LIFE` 带名称、计划版本缺失名称被拒）。
2. `contract-checks.py` 迁入正式目录，见第二轮 Q12。
3. 结案前逐项核对 [设计缺口补画](54-design-gap-fill.md) 全部缺口的业务依据，引用原始定稿条款。

### 第二轮（Q6–Q12，2026-11-19 用户确认）

前置事实（Verified，机械核对）：契约共 167 个 operation（`grep -c operationId:` 得 168，多出的一处是 `HistoryEntryVO` 的属性名），246 张页面画板外加 Components，各页张数与模块表标题一致；`x-mcp-tool` 与 `mcpBearer` 一一对应；167 个 operation 都声明 401/403，`x-problem-codes` 的键与错误响应一一对应；不带幂等键的写入与封闭清单一致；7 个永久删除都在 `snapshot_state` 对照表中；没有重复接口。

**Q6 `updateQuickFeedback` 保留。** 业务依据为 `ideas.md` 第 1301 行（「暂时不想做」可填写可选的重新考虑日期）与 `schema.md` `quick_feedback`。覆盖表补一行；补画入口为 [设计缺口补画](54-design-gap-fill.md) G34。

**Q7 `unarchiveGoal` 保留。** 依据 05 Q3.5（可取消归档）。覆盖表补入；goal-detail 的已归档状态与「取消归档」为 G35。

**Q8 规则徽标计数包含新规则提议。** `AppShellVO.pendingRuleChangeCount` 统计 `target_type = RULE` 的全部 `PENDING` 提议，包括 `target_id` 仍为 NULL 的 `RULE_CREATE`；徽标只在计数为 0 时隐藏。已同步契约描述与 [契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md) 的结案后修正；Components 说明的修改为 G36。

**Q9 共用 operation 不声明 `CHANNEL_FORBIDDEN`。** 从 34 个 Web 与 MCP 共用的 operation 中删除该码（`getHealth` 原本就没有）。逐个核对后，这 34 个 operation 的 403 都仍有可达的 `REQUEST_REJECTED`（Host、Origin、`Sec-Fetch-Site`、CSRF），因此保留 403 response，不出现空映射。`components/responses/Forbidden` 的描述同步修改。`contract-checks.py` 新增规则：共用 operation 不得声明 `CHANNEL_FORBIDDEN`，单渠道 operation 的 403 必须声明。

**Q10 不写变更历史的写入（封闭清单）。** `saveWeekTemplate`、`updateBusinessDaySettings`、`updateSnapshotSettings`、`useExistingPlanningSpace` 不产生变更历史条目。`saveWeekTemplate` 的排除是本轮确认的业务决定，界定变更历史的范围，不是从周模板版本链推导出来的，也不表示版本链具备等价的历史追溯能力。已写入 `HistoryOperationType` 的描述。

**Q11 覆盖对照收口。** 覆盖状态只表示 **API 契约覆盖**。「已覆盖；设计缺口 Gn」表示契约已提供，画板的修正、补画与用户验收由 [设计缺口补画](54-design-gap-fill.md) 跟踪，不表示画板已验收。具体修改：
1. 五张模块表的非终态行全部改为「已覆盖」「已覆盖；设计缺口 Gn」「已覆盖，见 <表>」或「不需要接口」。stats「未归类」扇区改为「不需要接口（设计错误，G17 删除）」。
2. 原先以「等」字带过的 operation 逐个列名。
3. 补 rules「变体 / 无待确认提议」一行。
4. `listDraftRevisions` 标为 Web 与 MCP 共用，Web 没有画板入口。
5. [初步覆盖对照](../assets/api-coverage/initial-coverage.md) 标为已被取代。
6. 新建冻结总表 [freeze-acceptance.md](../assets/api-coverage/freeze-acceptance.md)。

幂等例外的表述统一为「6 个非数据库写入，加上无副作用查询 `checkSetupLocation`」，与 `contract-checks.py` 的 7 项封闭清单一致。

**Q12 契约检查脚本迁入正式目录。** 文件为 `docs/contracts/contract-checks.py`；PyYAML 锁定在 `docs/contracts/requirements.txt`（`PyYAML==6.0.3`，Python 3.12.13 实测，PyPI 可安装），安装命令 `python3 -m pip install -r requirements.txt`。反向测试 `contract-checks-mutations.py` 向契约副本逐一注入 8 类缺陷：请求体不是 DTO、写入缺幂等键、错误码与状态码不符、无类型 schema、无属性对象、共用 operation 声明 `CHANNEL_FORBIDDEN`、单渠道 operation 缺 `CHANNEL_FORBIDDEN`、MCP 专属但没有工具名。每类各检出 1 个 ERROR，输出快照为 `contract-checks-mutations.expected.txt`。`npm run verify` 依次运行 lint、反向夹具、契约检查与注入测试。

**实现阶段验收清单**（第一轮 Q3）：[implementation-acceptance.md](../assets/implementation-acceptance.md)。按渠道、幂等与草稿、计时、预览依据与待确认变更、目标与任务、作息规则复习、统计与历史、初始化与快照、数据库与运行时分组。预览依据的正反两类用例为 D1–D4，`life_title` 的历史一致性为 B4。ticket 51 补充四提到的「第二轮清单 I」在 ticket 51 中没有原文，列为 **Unconfirmed**（G3）。

**第二轮验证。**
- **Verified**：在 `docs/contracts/` 下运行 `npm run verify`，退出码 0。Redocly 2.78.0 为 0 error、0 warning；反向夹具输出与快照一致（13 个 error，按规则计数与探针日志一致）；`contract-checks.py` 通过（167 个 operation、551 个 schema、51 个 MCP 工具）；注入测试输出与快照一致。
- **Verified**：`constraints.sh` 126 个场景，原 119 个场景的输出与改动前逐字一致。Flyway 12.4.0 + sqlite-jdbc 3.53.4.0（Java 25）加载最终 DDL：49 张表、78 个业务索引（另有 Flyway 历史表 1 个）、33 个触发器，`PRAGMA foreign_key_check` 为空。
- **Verified**：openapi-generator 7.27.0（探针 `server/` 副本，删去探针手写的 controller 与异常处理，离线运行）由最终契约生成并编译通过。`schemaMappings` 由 `result-mappings.py` 推导，共 78 条，`--check` 一致；167 个 endpoint 全部返回 `com.planloom.common.result.Result<…>`，其中 10 个为 `Result<java.lang.Void>`；没有生成 `*Result.java`，模型中没有 `Object` 字段或 `Map`。
- **Verified**：Orval 8.48.0 生成 Web、MCP fetch 与 zod，`tsc` 通过（删去按探针样例契约写的 3 个手写文件）；生成代码中没有 `any`、`unknown`，也没有 `z.any`、`z.unknown`。
- **Unverified**：全部运行时行为，见实现阶段验收清单。

**ticket 54 业务依据核对（第一轮同步补充要求 2，Verified）。** 逐项打开原文核对了 G1–G36 的依据。结果：22 项成立，2 项部分成立（G7、G20），2 项引用错误（G14、G15），10 项只写了 ticket 号或描述，已补上原始条款。已在 [设计缺口补画](54-design-gap-fill.md) 中修正：
1. G7 只有「已完成」有原文（04 Q21.5），「未完成」标为契约层扩展。
2. G14 改引 02 Q2.3、02 Q7、05 Q11 与 ticket 50 Q5、Q9。
3. G15 改引 ticket 50 第一轮 Q7（新增功能）。
4. G9 的「撤回」在 01–07 中没有原文，改引 05 Q5.1、Q13.1 与数据库设计。
5. G11 的「任务」徽标标为 ticket 49 Q9 的契约层扩展。
6. G8 的来源改为 ticket 49 第一轮设计缺口清单；G18–G21 的来源补上轮次与问题编号。
7. G10 的验收条件与 ticket 52 冲突（阶段与里程碑不在快照中、不触发刷新），改为「删除成功后不显示快照残留」。
8. G2 补上「撤销作废」的冲突反馈。
9. G27 的页面范围扩大到 day-plan、day-review，对应 7 个触发快照刷新的永久删除。
10. G16 的第三个写入更正为 `updateRepetitionSettings`。

未核对画板实际内容，这一项属于 ticket 54 的工作。

### 第三轮（Q13–Q14，2026-11-19 用户确认）

**Q13 「第二轮清单 I」停止使用。** ticket 51 补充四提到的这份清单在 ticket 51 及其 git 历史中都没有原文，无法追溯，记为停止使用的旧引用。统计与变更历史的验收基线为可定位的 ticket 51 第二轮 Q15–Q23、补充一至补充四与第三轮，不表示未知清单已被逐项核对覆盖。验收清单删除 G3 占位行，补充四等已有的具体要求保留；ticket 51 已补引用更正。

**Q14 附条件确认冻结，两项核对完成后直接提交并打本地 tag。**
1. 字段级渠道违规的错误映射有原文依据：ticket 49 第一轮 Q4（Web 必须提供 `previewBasis`，MCP 不得提交；Web 不得提交 `aiNote`、`supersedesPendingChangeId`；显式 `null`、未知字段与静默忽略都不能绕过校验，返回 400 `VALIDATION_FAILED`），以及 ticket 15 第四轮第 5 条（不属于当前 DTO 的字段明确拒绝，400 `VALIDATION_FAILED`）；契约 `MajorActionDTO` 的描述与之一致。ticket 49 Comments 中「403（`CHANNEL_FORBIDDEN` 或 `REQUEST_REJECTED`）」是对 ticket 48 Q10 的摘要，只要求每个 operation 声明 403；第二轮 Q9 细化的是 403 下的错误码，两者没有冲突。
2. 用冻结终稿（`info.version: 1.0.0`，与 `docs/contracts/openapi.yaml` 逐字节相同）重跑生成器。
   - openapi-generator 7.27.0 生成的 500 个 Java 文件全部编译为 class，167 个 endpoint 都返回 `com.planloom.common.result.Result<…>`，`schemaMappings` 的 `--check` 一致。
   - Orval 8.48.0 生成的 1235 个 TS 文件全部在 `tsc` 的编译范围内，`tsc` 通过；zod 中没有 `z.any`、`z.unknown`。
   - 探针副本中按探针样例契约写的手写 controller、异常处理与 3 个 TS 文件已删除，所以这次运行不能在仓库内直接复现；正式工程由实现切片搭建。

### 结案（2026-11-19）

`docs/contracts/openapi.yaml` 1.0.0 已冻结，提交后打本地 annotated tag `contract-v1.0.0`，不合并 `main`、不推送。冻结标准（ADR 0006）全部满足：
- `info.version: 1.0.0`；
- `npm run verify` 通过：lint 0 error、0 warning，反向夹具、契约检查与注入测试都与快照一致；
- 51 个 MCP 工具与 operation 一一映射；
- tag 已打。

覆盖验收总表见 [freeze-acceptance.md](../assets/api-coverage/freeze-acceptance.md)。36 项设计缺口交 [设计缺口补画](54-design-gap-fill.md)，它阻塞 [自主实现规则与交付切片](22-afk-rules-and-slices.md)。实现阶段验收见 [implementation-acceptance.md](../assets/implementation-acceptance.md)。冻结后任何契约变更都须经 HITL 确认。

- **Verified**：契约静态门禁、DDL（`constraints.sh` 126 个场景、Flyway 12.4.0 加载）、生成器与 `tsc`，见各轮验证记录。
- **Unverified**：全部 Service、Mapper、事务与运行时行为，MCP 适配与 Codex 实际调用。
