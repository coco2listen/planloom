# 20: 契约对账与冻结

Type: grilling
Status: open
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
