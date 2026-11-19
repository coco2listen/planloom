# 54: 设计缺口补画

Type: task
Status: open
Blocked by: 20

## Question

HITL：修正与补画契约对账发现的设计缺口，使 `planloom.fig` 与已冻结契约及已定业务规则一致。按 map Notes「页面设计 ticket」串行执行：先扩展 `build.mjs`，迭代时只构建受影响的页面，定稿前做一次完整重建并全量回查；导出图经用户确认后，重新导出 `exports/` 中受影响的 PNG。

来源：[契约对账与冻结](20-contract-freeze.md) 第一轮 Q1（2026-11-19 用户决定）。约束如下：

1. 契约已于 ticket 20 冻结，本 ticket 不修改 `openapi.yaml`。补画中发现真实的契约缺陷时，按正式契约变更流程（HITL）提出，不得擅自修改冻结契约。
2. 每项缺口都追溯到原 ticket、业务规则、契约 operation 与相关画板，并按下表的验收条件验收。「改画」指修正已确认画板中的错误；「补画」指新增入口、状态或画板。缺少的组件先补进 Components 页。
3. 已确认且不在本表中的画板保持不变，回查方法同 [跨页一致性收口](19-full-replica.md)。

## 缺口清单

依据列引用原始定稿条款：需求原文 `docs/ideas/ideas.md`，业务规则 ticket 01–07 的 Answer（如「04 Q7」即 ticket 04 第 7 问），ADR、`schema.md` 与跨页规范；直接源于契约或工程约定的缺口引用对应 ticket 的轮次与问题编号，并注明「契约层扩展」。依据已于 2026-11-19 逐项打开原文核对（ticket 20 第二轮补充要求）。画板名按覆盖对照表引用，具体画板由本 ticket 开始时用 OpenPencil CLI 定位。

| 编号 | 页面 | 缺口 | 类型 | 契约 operation / 字段 | 业务依据（原始条款） | 来源 | 验收条件 |
|---|---|---|---|---|---|---|---|
| G1 | day-plan、day-review | 「变体 / 标为已完成 任务完成确认」与「变体 / 计划外活动详情 复习待确认」的确认任务完成弹窗只显示完成标准 | 改画 | `previewTaskCompletion`、`completePlanItemWithTask`、`completeTask` | 05 Q15.7「确认时明确展示未完成的子任务」；06 Q8.2「带标记的任务经用户在 Web 做任务完成确认后，后端自动开启复习序列」；计划外活动入口 04 Q17.5 | ticket 48 第一轮 Q8 | 弹窗列出未完成子任务，并在任务带「需要复习」标记时显示「将自动开启复习序列」 |
| G2 | day-plan、day-review | 已结束执行时段的修改、作废、撤销作废、永久删除没有入口 | 补画 | `updateExecutionSegment`、`voidExecutionSegment`、`restoreExecutionSegment`、`deleteExecutionSegment` | 04 Q6「执行事实的补录与修正不设时间窗口」；04 Q7「执行记录优先作废，经明确确认后可永久删除……可撤销作废」；冲突返回 04 Q16.3；[执行时段冲突反馈规范](../../../docs/design/frontend/execution-segment-conflict.md) 适用入口 | ticket 48 第一轮 Q18 | 四项操作都有入口与确认；修改与撤销作废时的冲突反馈都符合规范；已作废时段可识别；永久删除后的快照状态展示同 G27 |
| G3 | day-plan、day-review | 执行备注（计划项与计划外活动）的作废、撤销作废、永久删除没有入口 | 补画 | `voidPlanItemNote`、`restorePlanItemNote`、`deletePlanItemNote`、`voidUnplannedActivityNote`、`restoreUnplannedActivityNote`、`deleteUnplannedActivityNote` | 04 Q7（适用对象含备注）；计划外活动备注 04 Q9.1；`schema.md` 4.8 字段级删除 | ticket 48 第一轮 Q18 | 两类载体的三项操作都有入口；作废状态可识别；永久删除后的快照状态展示同 G27 |
| G4 | day-plan、day-review | 快捷反馈取消勾选即作废，但没有撤销作废与永久删除的入口 | 补画 | `restoreQuickFeedback`、`deleteQuickFeedback` | 04 Q7（适用对象含快捷反馈，可撤销作废） | ticket 48 第一轮 Q18、第二轮 Q26 | 已作废快捷反馈可恢复、可永久删除；永久删除后的快照状态展示同 G27 |
| G5 | day-plan、day-review | 已作废计划外活动的恢复，以及预览后永久删除 | 补画 | `restoreUnplannedActivity`、`previewUnplannedActivityDeletion`、`deleteUnplannedActivity` | 04 Q7；06 Q27.1–27.2；`schema.md` 4.5（恢复逐段重校验）、4.8（阻断：未作废、承载有效复习达标）与自由文本残留提示 | ticket 48 第一轮 Q18 | 恢复后与已有时段冲突时逐条显示；删除预览显示阻断项与自由文本残留说明；永久删除后的快照状态展示同 G27 |
| G6 | day-plan、day-review | 计划外活动的开始与停止计时，以及为已有计划外活动补录时段 | 补画 | `startUnplannedActivityTimer`、`stopTimer`、`createUnplannedActivityExecutionSegment` | 04 Q9.1「字段：名称、活动标签、执行时段（规则同 Q5）」；04 Q5.2「支持开始、停止计时与人工补录完整时段」 | ticket 48 第一轮 Q18 | 计划外活动详情可开始与停止计时、可补录；补录冲突符合执行时段冲突反馈规范 |
| G7 | day-plan | 「已完成」「未完成」的计划项再次计时前缺少「恢复执行」确认 | 补画 | `startPlanItemTimer`（`resumeExecution: true`） | 04 Q21.5「已完成的计划项需要再次计时时，须由用户明确恢复执行，不静默改变完成状态」；「未完成」为契约层扩展（ticket 48 第二轮 Q23、`schema.md` 4.5） | ticket 48 第二轮 Q23 | 两种状态再次计时前都弹确认，说明执行状态将改回进行中 |
| G8 | goal-detail | 暂停与恢复目标，暂停、恢复与取消里程碑，缺少「预览 → 确认」弹窗 | 补画 | `previewGoalPause`、`pauseGoal`、`previewGoalResume`、`resumeGoal`、`previewMilestonePause`、`pauseMilestone`、`previewMilestoneResume`、`resumeMilestone`、`previewMilestoneCancel`、`cancelMilestone` | 02 Q11「Web 可以直接暂停、恢复、取消目标和里程碑……走『预览影响 → 确认 → 执行』」；05 Q12 里程碑行；`PREVIEW_OUTDATED` 见 ticket 49 第一轮 Q3 与 ticket 20 第一轮 Q3 | ticket 49 第一轮（设计缺口清单，见 ticket 20 Comments） | 五种操作都有预览内容与确认；预览过期时有提示 |
| G9 | goal-detail | 成果证明没有撤回入口 | 补画 | `withdrawOutcomeEvidence` | 05 Q5.1（用户逐条记录证明）、05 Q13.1（可补充、修正，全部留痕）；撤回语义见 [数据库设计](14-database-design.md) Answer 第 18 条与 `schema.md` `outcome_evidence.withdrawn_at`（「撤回证明不自动撤销里程碑或阶段的完成状态」）；01–07 没有「撤回」原文 | ticket 49 第一轮 Q13 | 已记录的证明可撤回；撤回后条件证明状态更新，已达成状态不自动撤销（05 Q13.4） |
| G10 | goal-detail | 阶段与里程碑没有永久删除入口 | 补画 | `previewPhaseDeletion`、`deletePhase`、`previewMilestoneDeletion`、`deleteMilestone` | 05 Q14.3「阶段与里程碑：存在成果证明、任务归属、退出条件引用、待确认变更或需要保留的验收历史时，拒绝永久删除」；`schema.md` 4.8 | ticket 49 第二轮 | 预览显示阻断项；删除成功后不显示快照残留（阶段与里程碑不在快照中，不触发快照刷新，见 ticket 52 写入时细化第 3 条、第三轮第 4 条） |
| G11 | task-detail、task-list、全局 | 缺少以任务为主目标对象的待确认变更审核卡片、TopBar「任务」待确认数量徽标、task-list 行内「有待确认变更」标记 | 补画 | `getTaskDetail.pendingChanges`、`confirmPendingChange`、`rejectPendingChange`、`revalidatePendingChange`、`getAppShell`、`TaskListItemVO.hasPendingChange` | 05 Q16「MCP 创建待确认变更，主目标对象为该任务……用户在 Web 审核」；02 Q9；02 Q14（就地显示与导航数量，原清单只有「目标」「规则与决策」）；「任务」徽标与行内标记为契约层扩展（ticket 49 第一轮 Q9） | ticket 49 第一轮 Q9 | 卡片沿用 goal-detail 的待确认变更卡片；徽标沿用目标徽标规则；行内标记沿用 goal-list |
| G12 | task-detail | 执行历史缺少「加载更多」 | 补画 | `listTaskExecutionHistory`（按业务日期游标分页） | `ideas.md` F78「在现有任务详情中按照原任务标识查询不同日期的执行、耗时、进度估计和备注」；05 Q9.3「`task-detail` 始终展示任务全部执行历史」；游标分页 ticket 15 Q8 | ticket 49 第一轮 Q14、第二轮 Q20 | 有更多记录时显示「加载更多」及加载中、失败状态 |
| G13 | goal-detail、task-detail、rules | 确认待确认变更后，按 `PendingChangeVO.status` 显示结果；200 也可能是 `INVALIDATED` | 核对或补画 | `confirmPendingChange` | 02 Q12.3「校验不通过时，持久化 `invalidated` 及明确原因」；02 Q15.6「只有 `applied` 才表示已执行成功」；契约 ticket 49 第二轮 Q16.1、Q16.4 | ticket 49 第二轮 Q16 | `INVALIDATED` 结果有专门展示，不提示「确认成功」 |
| G14 | rules | 缺少新规则提议（`RULE_CREATE`）的审核区与确认交互 | 补画 | `listRules`、`listPendingChanges`、`confirmPendingChange`、`rejectPendingChange`、`revalidatePendingChange` | 02 Q2.3「新建规则时，如果会直接建立需要重大确认的适用范围，必须满足同样的确认要求」；02 Q7「不新建、不永久删除」；05 Q11 规则行；ticket 50 第一轮 Q5、第二轮 Q9（Web 只审核新规则提议） | ticket 50 第一轮 Q5、第二轮 Q9 | 审核区显示提议内容与适用范围，可确认、拒绝、重新校验；页面没有新建规则入口 |
| G15 | schedule | 已停用活动标签没有「恢复启用」入口 | 补画 | `enableActivityTag` | ticket 50 第一轮 Q7（新增 Web 专属的 `enableActivityTag`，用户明确批准的新增功能）；06 Q26 只规定已使用的自定义标签只能停用 | ticket 50 第一轮 Q7 | 已停用标签可恢复启用 |
| G16 | schedule | 作息页保存拆为周模板、作息设置、复习默认间隔三个写入，需按对象记录结果并允许部分成功 | 核对或补画 | `saveWeekTemplate`、`updateScheduleSettings`、`updateRepetitionSettings` | ticket 50 第一轮 Q1「作息页的保存拆成三个独立 operation……前端分别记录各项结果，允许部分成功」；06 Q4.1；同字段冲突 02 Q3 | ticket 50 第一轮 Q1 | 部分成功时分别显示已保存与失败的对象；已有同字段冲突画板如已满足，记录理由 |
| G17 | stats | 「按活动类别」画板出现「未归类」扇区 | 改画 | `getStats`（`dimension`） | `schema.md` 中 `draft_revision_item`、`plan_version_item`、`unplanned_activity` 的 `activity_tag_id` 均为必填，执行时段只属于计划项或计划外活动（4.5）；04 Q9.1；契约 ticket 51 第一轮 Q4（不返回「未归类」） | ticket 51 第一轮 Q4 | 删除「未归类」；「未归属」只出现在目标维度 |
| G18 | stats | 日视图摘要「有记录 3 天」「记录日均」文案错误 | 改画 | `StatsMeasuresVO.recordedDateCount`、`recordedDailyAverageSeconds`、`recordedBucketCount` | ticket 51 第二轮补充一「主图增加 `recordedBucketCount`……`recordedDailyAverageSeconds` 始终按有记录的业务日期计算」（契约口径，01–07 无对应原文） | ticket 51 第二轮补充一 | 记录日均按有记录的业务日期计算，分桶数另行表达 |
| G19 | stats | 分类投入缺少环形图构成口径说明，以及 `overlapSeconds > 0` 时的共享投入说明 | 补画 | `StatsBreakdownVO` | 05 Q2.6「目标间不去重、全局总量去重」；`ideas.md` F79；契约 ticket 51 第一轮 Q3 | ticket 51 第一轮 Q3 | 说明扇区按各项之和归一化、图例占比为真实投入占比（目标维度合计可超过 100%）；共享投入时显示说明 |
| G20 | rules | 变更历史浮层没有提议条目；「当前」按排序位置标记 | 改画 | `listEntityHistory`（`RULE`）、`HistoryEntryVO.contentVersion` | 02 Q7.2（保留版本历史）；ticket 51 第一轮 Q12.4「提议条目显示当前状态」；「当前」按 `contentVersion` 见 ticket 51 第一轮 Q14、第二轮 Q18 | ticket 51 第一轮 Q12、第二轮 Q18 | 显示提议条目及其当前状态；「当前」按 `contentVersion` 标记 |
| G21 | goal-detail、task-detail、rules | 变更历史没有永久删除条目（名称为占位），也没有区分作息例外的普通删除 | 补画 | `HistoryEntryVO.deletion`、`PreviewRefVO.deleted` | 04 Q7.3–7.4「删除事件只保留不含被删内容的必要元数据」「不能通过历史查询恢复」；05 Q14.9；契约 ticket 49 第二轮 Q25；ticket 51 第一轮 Q13、第二轮 Q20、Q21（作息例外删除是普通配置删除） | ticket 51 第一轮 Q13、第二轮 Q20、Q21 | 永久删除条目不显示原名称；普通删除与永久删除可区分 |
| G22 | settings | 默认页与全部变体的快照文件名写成 `planloom.html` | 改画 | `SnapshotStatusVO.file` | ticket 52 第一轮 Q5「快照文件名统一为 `planloom-snapshot.html`（用户决定）」 | ticket 52 第一轮 Q5 | 全部画板改为 `planloom-snapshot.html` |
| G23 | settings | 「变体 / 快照残留警告」显示已删除对象的名称；「新快照已生成，但旧文件仍可能残留」与单文件原子替换矛盾 | 改画 | `getSnapshotStatus`（`fileState: RESIDUE`、`residue`） | 07 Q3.6「旧快照无法清理、新快照也无法生成时……须明确警告旧文件可能残留内容」；04 Q7.3（删除事件不含被删内容） | ticket 52 第一轮 | 说明不含名称；残留只在新快照生成失败、旧快照也无法移除时出现，与 goal-detail、task-detail 的残留弹窗一致 |
| G24 | settings | 没有画板显示已安排、尚未生效的日界或时区变更与配置历史，也没有已有待生效变更时「修改」的禁用提示 | 补画 | `getBusinessDaySettings`；`blockedActions`（`SCHEDULED_CHANGE_EXISTS`） | ADR 0001（受影响时延后生效、保留配置生效历史）；ticket 52 第一轮 Q8（同一时间最多一项待生效变更） | ticket 52 第一轮 Q8 | 待生效变更与历史可见；「修改」禁用并说明原因 |
| G25 | settings | 「启动方式切换失败」的「查看日志」与实际行为不符 | 改画 | `PlanningSpaceVO.logDirectory` | 07 Q6.2（显示日志位置）；ticket 52 第一轮 Q10「不新增日志读取、下载……按钮名称与实际行为一致」 | ticket 52 第一轮 Q10 | 按钮改为「复制日志目录」或同义名称 |
| G26 | 全局、settings | 「服务异常」「服务不可用」「尚未初始化」没有区分展示 | 补画 | `getHealth`（`status`、`initialized`） | 07 Q8（三态）；02 Q8.5（`NOT_INITIALIZED`）；ticket 52 第一轮 Q2.1、Q2.4「尚未初始化不是服务异常」「前端区分」 | ticket 52 第一轮 Q2 | 三种状态各有画板，措辞区分 |
| G27 | goal-detail、task-detail、day-plan、day-review | 永久删除成功后读取快照状态失败，缺少「删除成功，快照清理结果尚未确认」提示 | 补画 | 7 个触发快照刷新的永久删除（`deleteGoal`、`deleteTask`、`deleteExecutionSegment`、`deleteUnplannedActivity`、`deleteQuickFeedback`、`deletePlanItemNote`、`deleteUnplannedActivityNote`）之后的 `getSnapshotStatus` | ticket 52 第一轮 Q6（第 7 步与读取失败提示）、写入时细化第 3 条 | ticket 52 第一轮 Q6 | 四页的永久删除结果都有对应提示；有残留时的展示与 goal-detail「永久删除结果 快照残留」一致 |
| G28 | setup | 没有云同步风险提示 | 补画 | `SetupLocationCheckVO.cloudSync` | ticket 13 第一轮第 4 条「选择云同步目录时提示数据库文件可能因同步损坏」；07 Q4.3；ticket 52 第二轮 Q19 | ticket 52 第二轮 Q19 | 检测到云同步路径时显示风险提示，不阻止合法目录 |
| G29 | setup | 已有规划空间缺少数据库版本的四种状态：需要升级（位置、当前与目标版本、风险）、升级进行中与失败（恢复文件位置、备份移除失败）、版本过新、无法读取 | 补画 | `checkSetupLocation`、`useExistingPlanningSpace`、`getSetupState` | 02 Q8；ticket 52 第二轮 Q16（`UPGRADE_REQUIRED` 须确认，`NEWER_THAN_APP`、`UNREADABLE` 拒绝）、写入时细化第 2 条 | ticket 52 第二轮 Q16 | 四种状态各有画板；升级需确认 |
| G30 | settings、setup | 日界 Select 须只列整点 `00:00`–`23:00` | 核对或改画 | `updateBusinessDaySettings`、`startSetup` | 契约层输入约束：ticket 52 第一轮 Q9「日界只允许整点」、第二轮 Q17（历史非整点配置照常读取）；01–07、ADR 0001 无整点规则 | ticket 52 第二轮 Q17 | 下拉只有整点；历史非整点配置照常显示 |
| G31 | settings | AI 集成的 `UNKNOWN`（检查失败）与 `UNCONFIRMED`（安装结果无法确认）没有画板 | 补画 | `getIntegrationStatus`、`installIntegrations` | ticket 52 第一轮 Q11.7「检查失败时明确表示状态无法确认，不推断为未安装」；第二轮 Q13.3 | ticket 52 第二轮 Q13 | 两种状态有画板，不显示为未安装或失败 |
| G32 | settings | 快照「手动生成」等待超时（409 `SNAPSHOT_GENERATION_IN_PROGRESS`）与 `generationInProgress` 没有画板 | 补画 | `generateSnapshot`、`getSnapshotStatus` | ticket 52 第二轮 Q13.4、Q14；第三轮第 1 条（不宣称生成失败） | ticket 52 第二轮 Q13、Q14，第三轮 | 生成中与等待超时有画板，不宣称生成失败 |
| G33 | setup | 没有「数据库已升级成功，临时备份尚未清理」状态 | 补画 | `getSetupState`、`resumeSetup` | ticket 52 第三轮第 5 条 | ticket 52 第三轮 | 显示备份路径、清理失败原因、手动处理方法与「重试」，不提供跳过入口 |
| G34 | day-plan、day-review | 快捷反馈的附加信息没有输入：「时间太长」的合理分钟数、「暂时不想做」的可选重新考虑日期（创建与修改） | 补画 | `createQuickFeedback`、`updateQuickFeedback`（`reasonableMinutes`、`reconsiderDate`） | `ideas.md` F36「如选择时间太长，可填写自认为合理的分钟数」「如选择暂时不想做，可填写可选重新考虑日期」；04 Q3.3、Q23.5；`schema.md` `quick_feedback` | ticket 20 第二轮 Q6 | 两类反馈可填写、修改与清除附加信息，均为可选 |
| G35 | goal-detail | 已归档目标没有「已归档」状态与「取消归档」入口（页头 ⋯ 菜单只有「归档、永久删除」） | 补画 | `unarchiveGoal` | 05 Q3.5「归档是独立标记……可取消归档」；05 Q4「目标：……另有归档标记（规则同 Q3.5）」；`ideas.md` F10 | ticket 20 第二轮 Q7 | 仿照 task-detail「变体 / 已取消 已归档」补画已归档状态与取消归档 |
| G36 | 全局（Components `Shell/TopBar`） | 说明写「规则为 0 条或没有待确认提议时隐藏」，与契约计数口径不一致 | 改画（说明文字） | `AppShellVO.pendingRuleChangeCount`（含未确认的 `RULE_CREATE`） | 02 Q14「主导航『目标』『规则与决策』：显示各自的待确认数量」「数量按实际 `pending` 统计」；ticket 50 第一轮 Q5.8（新规则提议计入导航徽标）与结案后修正 | ticket 20 第二轮 Q8 | 说明改为「计数为 0 时隐藏」；还没有任何规则但有新规则提议时，徽标显示 |
