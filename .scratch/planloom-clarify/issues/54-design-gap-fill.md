# 54: 设计缺口补画

Type: task
Status: resolved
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

## Comments

- 画板定位（2026-11-19，按 `build.mjs --snapshot` 生成的 246 张画板 JSX 与文字核对，未启动 OpenPencil）。「改」为修改既有画板，「新」为需要新增的画板或状态，「核」为核对结论：
  - G1：改 day-plan「变体 / 标为已完成 任务完成确认」、day-review「变体 / 计划外活动详情 复习待确认」的确认弹窗；task-detail「变体 / 确认任务完成」走同一 `completeTask` 预览，补画时一并对齐。
  - G2–G6：day-plan 与 day-review 均没有执行时段、备注、快捷反馈的作废/恢复/删除入口，也没有计划外活动的计时与补录入口（现有相关画板：day-plan「补录时段 重叠被拒绝」「计划外活动详情 未关联任务」「快捷反馈互斥提示」，day-review「修正结束时刻」「计划外活动详情 复习待确认」）。入口位置是交互决策，须先由用户选定方案再搭建。
  - G7：新，day-plan 恢复执行确认弹窗（可参照「计时中改为已完成」的 Dialog/Confirm）。
  - G8：新，goal-detail 五种暂停/恢复/取消预览弹窗与「预览已过期」；现有「已暂停」「取消目标确认」只覆盖目标取消。
  - G9、G10：新，goal-detail 成果证明撤回、阶段与里程碑永久删除预览（参照「空目标 永久删除预览」「永久删除被拒绝」）。
  - G11：新，task-detail 待确认变更卡片、task-list 行内标记；`Shell/TopBar` 增加「任务」徽标变体。既有画板须保持像素不变：任务徽标仿照 ticket 19 的 `RulesCount=Hidden`，只在新画板上显示，既有变体名称与像素不变，并用 `compare-boards` 对 `git show HEAD` 基线证明。
  - G12：新，task-detail 执行历史「加载更多」及加载中、失败状态。
  - G13：核，goal-detail「局部状态」已有「待确认变更 · 已失效（02 Q12.3）」卡片状态（Danger Alert「待确认变更已失效……需要 AI 重新提议」），但没有表达「点击确认执行后返回 `INVALIDATED`」的画板，「确认执行成功」只有 Success Toast；task-detail 与 rules 没有任何确认结果画板。结论：goal-detail 补一张确认后失效的结果画板，task-detail 随 G11、rules 随 G14 一并补画。
  - G14、G20：新，rules 新规则提议审核区；改「变体 / 变更历史」。
  - G15：新，schedule 已停用标签的恢复启用（参照「停用活动标签」）。
  - G16：核，「schedule / 变体 / 保存失败」只有整页一条「保存失败：修改尚未生效」，没有按对象区分；「同字段冲突」只覆盖默认专注时长。结论：需补画部分成功画板，不能记录为已满足。
  - G17、G18、G19：改「stats / 变体 / 按活动类别」（删「未归类」）；「记录日均」出现在 stats 默认页与 8 张变体，「有记录 3 天」在「变体 / 日视图」，按 G18 口径逐张核对；G19 补说明。
  - G21：改 goal-detail「变体 / 变更历史浮层」、rules「变体 / 变更历史」；task-detail 变更历史在默认页右栏，另补永久删除条目示例。
  - G22：改 settings 全部 15 张画板中的 `~/Planloom/snapshot/planloom.html`（含「规划空间位于云同步目录」的长路径）。
  - G23：改「settings / 变体 / 快照残留警告」，现文案为「任务「算法练习」已永久删除……新快照已生成，但旧文件仍可能残留内容」。
  - G24、G31、G32：新，settings 待生效日界变更与历史、AI 集成 `UNKNOWN`/`UNCONFIRMED`、快照生成中与等待超时。
  - G25：改「settings / 变体 / 启动方式切换失败」。
  - G26：新，「尚未初始化」没有任何画板；「服务异常」「服务不可用」已在 day-plan、day-draft、day-review 等页有变体，settings 只有「服务不可用」。
  - G27：新，四页的「删除成功，快照清理结果尚未确认」；goal-detail、task-detail 已有「永久删除结果 快照残留」作参照，day-plan、day-review 依赖 G2–G5 的删除入口。
  - G28、G29、G33：新，setup 云同步提示、数据库版本四态、升级后备份未清理。
  - G30：核，settings「业务日界修改预览」与 setup 默认页只显示已选值（`04:00`、`02:00`），没有展开的日界下拉，也没有非整点示例。结论：需决定补一张展开下拉画板，或只在 Components `Field/Input`（含下拉选择）说明注明「日界只列整点」。
  - G34：新，day-plan 与 day-review 快捷反馈附加信息输入。
  - G35：新，goal-detail 已归档状态与取消归档（参照 task-detail「变体 / 已取消 已归档」）。
  - G36：改 Components `Shell/TopBar` 说明（components.mjs 第 559 行）。
- 推进方式（2026-11-19 用户决定）：54 保持 open，仿照 [设计审查优化](46-design-review-optimization.md) 在本 ticket 内分批串行完成，跨多个会话，全部批次经用户确认后才结案。各批的进度、检查结果与用户确认写在本节。批次：
  1. 设置与初始化：G22–G26、G28–G33（settings、setup，含全局「尚未初始化」）。
  2. 统计、作息与规则：G14–G20、G13 与 G21 的 rules 部分、G36（stats、schedule、rules、`Shell/TopBar` 说明）。
  3. 目标与任务：G8–G12、G13 与 G21 的其余部分、G27 的 goal-detail 与 task-detail 部分、G35（`Shell/TopBar` 任务徽标随 G11）。
  4. 执行层小项：G1、G6、G7、G34，并由用户选定 G2–G5 的入口方案。
  5. 执行记录的作废、恢复与删除：G2–G5、G27 的 day-plan 与 day-review 部分。
- 批次 1 交互决定（2026-11-19 用户决定）：
  1. G26：未初始化时全部业务路由（含 `/settings`）进入 `/setup`，与 [sitemap](../assets/sitemap.md) 一致。已打开的页面收到 409 `NOT_INITIALIZED` 时整页显示「规划空间尚未初始化」与「前往初始化」，顶栏连接状态不显示为异常。三态各一张画板：day-plan 新增「尚未初始化」，「服务异常」「服务不可用」沿用已有变体；settings 另补「服务异常」（`DEGRADED`），依赖数据库的卡片报错，运行配置与 AI 集成仍可用。
  2. G30：新增 settings「业务日界修改 日界下拉」画板，在预览弹窗中展开 `Menu/Option` 列表，显示整点选项并标出当前值；历史非整点配置在 G24 的配置历史中展示（如「03:30」）；setup 复用同一控件，不另画。
- 批次 1 迭代（2026-11-19，待用户确认）：改 `settings.mjs`、`setup.mjs`、`build.mjs`（day-plan 登记 `NOT_INITIALIZED_DAY_PLAN_BOARD`）。`jsx-diff` 对 `build.mjs --snapshot` 基线：变化 14 张（settings 既有画板，全部只因 G22 文件名，另含 G23「快照残留警告」、G25「启动方式切换失败」），新增 15 张；Components 与其他页面零变化。
  - settings 新增 7 张：「业务日界修改 日界下拉」（G30，下拉画在弹窗最上层，8 项可滚动，标「04:00（当前）」）、「业务日界已安排修改」（G24，「修改」禁用，Info 提示说明原因，配置历史含非整点「03:30」）、「服务异常」（G26，顶栏「服务异常」；业务日界与快照卡片只显示读取失败与重试，运行配置与 AI 集成照常可用；规划空间路径照常显示，见下方用户确认第 2 条）、「AI 集成状态无法确认」「AI 集成安装结果待核实」（G31）、「快照生成中」「快照手动生成等待超时」（G32，Info 提示，不宣称失败）。
  - setup 新增 7 张：「位置在云同步目录」（G28，Dropbox 示例，`SYNCED`；创建按钮可用）、「已有规划空间需要升级」「已有规划空间版本过新」「已有规划空间无法读取」（G29 四态中的三态，`CURRENT` 即已确认的「识别到已有规划空间」）、「数据库升级中」「数据库升级失败」（G29，升级五步按 `SetupStep`，失败显示恢复文件）、「升级成功 临时备份未清理」（G33，只有「重试」，不提供更换位置或跳过）。
  - day-plan 新增「尚未初始化」（G26）：与 setup 同为无主导航的居中单栏，「前往初始化」。
  - 检查（临时构建 `--pages settings setup day-plan`）：`check-text --changed` 29 张画板文字缺失 0；`check-overlaps` 与 `planloom.fig` 同页对比，新增类别只有三类：日界下拉浮层（`Popover/日界选项` 及其选项）与弹窗内容的覆盖（有意为之，与弹窗覆盖页面同性质）、新图标的内部路径（`icon/check`、`icon/info`、`icon/loader-circle`、`icon/cloud`、`icon/triangle-alert`，与既有图标路径同类）、Focus 态 Select 的外轮廓。setup 云同步路径原用 iCloud 长路径，溢出输入框（`parent-overflow critical`），已改用 Dropbox 路径并复查通过。
  - 评审图：[design-review-54/batch-1](../assets/design-review-54/batch-1/)（18 张：15 张新画板 + settings 默认页、「快照残留警告」、「启动方式切换失败」）。定稿前还需一次完整重建写入 `planloom.fig`，再全量回查并重新导出 `exports/settings-1440.png`、`settings-1366.png`。
  - 契约字段级对账（同日，用户确认前）：逐项核对新画板显示的数据来自哪个字段，按冻结契约删改 5 处。① 升级进度卡片删去「数据库版本 12 → 14」（`SetupStateVO` 无版本字段），改为用时（`startedAt`）或最近尝试（`lastAttemptAt`）；需要升级画板的版本来自 `ExistingPlanningSpaceVO`，保留。② 「快照生成中」删去开始时间（`generationInProgress` 只是布尔值）。③ 已安排修改删去过渡日起止与时长（`BusinessDayConfigVO` 只有日界、时区、生效日期），配置历史改为含待生效项、只标「当前」「待生效」（无来源字段）。④ 安装结果待核实不写具体原因（`UNCONFIRMED` 无 `detail`）；状态无法确认的「超时」对应 `checkFailure: TIMEOUT`。⑤ 删去契约未约定的承诺：「完成后状态会自动更新」「重试会从失败的步骤继续，不重复备份」；升级失败补「更换位置」（`SetupStatus` 允许 FAILED 后在其他位置开始），临时备份未清理仍只有「重试」（第三轮不提供跳过）。修改后重新临时构建 settings、setup：`check-text --changed` 28 张文字缺失 0，`check-overlaps` 无新类别，评审图已更新。
- 批次 1 定稿（2026-11-19 用户确认）：
  1. 用户确认 18 张评审图（[design-review-54/batch-1](../assets/design-review-54/batch-1/)），批次 1 定稿。G22–G26、G28–G33 完成；G30 的 setup 部分复用同一控件，不另画。
  2. settings「服务异常」的规划空间卡片照常显示路径（用户决定）。实现约束：`getPlanningSpace` 在 `DEGRADED` 时不依赖数据库，路径来自应用配置；契约不变。已同步到 [自主实现规则与交付切片](22-afk-rules-and-slices.md) 的 Comments。
  3. day-plan「尚未初始化」不显示顶栏，版面与 setup 相同（用户决定；不新增 `Shell/TopBar` 变体，Components 不变）。
  4. 定稿回查（一次完整重建写入 `planloom.fig`，用时 12 分 35 秒，本机负载较高）：`compare-boards` 对比 `git show HEAD` 基线，247 张中 234 张逐像素一致，13 张不同且全部是 settings 画板（文件名与 G23、G25 改动）；`settings / 1366×768` 的 JSX 有变化但像素一致，因为文件名在 768 首屏之外。新增 15 张画板。Components 与其余 13 页像素不变。全量 `check-text` 262/262 张画板文字缺失 0。`lint-diff` 错误 78 → 78，逐项相同；新增条目全部为 info，只出现在本批改动或新增的画板上。`exports/` 中 28 张默认导出图与新文件逐字节一致，只有 `settings-1440.png` 变化（重新导出）。导出方法已验证：`check-text` 导出与原 `exports/` 逐字节相同。
- 批次 2 迭代记录（2026-11-19，待用户确认）：改 `stats.mjs`、`stats-variants.mjs`、`schedule.mjs`、`schedule-variants.mjs`、`rules.mjs`、`rules-variants.mjs`、`components.mjs`（只改 `Shell/TopBar` 说明文字）。`jsx-diff` 对 `git show HEAD` 版本的这 7 个文件（其余文件为批次 1 定稿版）生成的基线快照：Components 只有 `Section/Shell/TopBar` 变化（G36）；变化 13 张（stats 10 张、`schedule / 局部状态`、`rules / 变体 / 变更历史`；`rules / 局部状态` 只是位置下移，JSX 不变），新增 9 张；其余页面零变化。
  - G17：「按活动类别」及周、日示例数据删去「未归类」，改由真实活动标签（新增「运动」）承接，合计与 KPI 一致；该维度说明改为按活动标签统计。
  - G18：日视图摘要改为「有记录 3 个时段」（`recordedBucketCount`），不画「记录日均」线、不显示「日均」图例；月、周视图的「记录日均」按有记录的业务日期计算，核对无误、不改。
  - G19：分类卡说明改为「环形图按各目标投入之和显示构成；占比是占总实际投入的比例，共享任务同时计入多个目标时合计可超过 100%」；占比由「最大余数凑 100%」改为按原始值四舍五入到 0.1%（stats 默认页与各变体的占比文字因此变化）；中心与计划内/计划外构成条使用去重后的总量。新增「stats / 变体 / 共享投入」（全高）：`overlapSeconds` 1 小时时显示 Info 提示与占比合计 104.7%。
  - G15：新增「schedule / 变体 / 恢复启用活动标签」「…同名冲突」（409 时说明不合并、不改名）；局部状态的已停用标签行增加「恢复启用」入口。
  - G16：新增「schedule / 变体 / 保存部分成功」：按对象列出周模板、专注与休息已保存，复习默认间隔失败；重试只提交失败对象；右栏对应字段标错。原「保存失败」画板不变。
  - G14：新增「rules / 变体 / 新规则提议」：规则列表上方「新规则提议」审核区，显示提议正文、适用范围、AI 说明，可重新校验、拒绝、确认执行；没有新建入口。
  - G13（rules）：新增「新规则提议 确认成功」（Toast，列表顶部出现新规则，徽标隐藏）与「新规则提议 确认后已失效」（`INVALIDATED`：已失效徽标与 Danger 说明「确认未执行……没有创建规则」，不提示成功）。
  - G20：改「rules / 变体 / 变更历史」：首条为已拒绝的 AI 提议（显示状态），「当前」标在第二条（`contentVersion`）；原「创建规则」渠道「AI 提议，Web 确认」与 ticket 50 Q9（临时规则由 MCP 直接创建）不符，改为「AI 经 MCP · Codex」。
  - G21（rules）：新增「rules / 变体 / 变更历史 目标已永久删除」：`DELETE_GOAL` 条目为当前版本、渠道为实际发起渠道，目标显示为「已删除的目标」；另含已执行的新建提议与其执行条目。
  - G36 与 G14 合画：「新规则提议 尚无规则」显示 0 条规则时顶栏「规则与决策」徽标仍为 1；Components `Shell/TopBar` 说明改为「待确认数量为 0 时隐藏，数量含尚未创建规则的新规则提议」。
  - 契约字段核对（同日）：删去新规则提议影响说明中无字段支撑的「已有正式计划、执行记录与决策不变」；提议条目的「在 Web 拒绝」改为「已拒绝」（`HistoryProposalVO` 只有 `resolvedAt`）；恢复启用说明删去「颜色保持不变」（ticket 50 Q7 只承诺 ID、名称、类别与内置属性）；DELETE_GOAL 条目状态只写「生效中 → 已停用」。
  - 检查（临时构建 `--pages schedule rules stats`，Components 变化故检查三页全部 57 张）：`check-text` 文字缺失 0；`check-overlaps` 与 `planloom.fig` 同页逐画板对比，无浮层的新画板与改动画板只有图标内部路径、Spacer 与导航类既有类别，`rules / 1440×900`、两张局部状态板报告不变；其余新增类别均为弹窗或浮层覆盖页面内容（与既有浮层同性质）及 stats 趋势折线拼接段。
  - 评审图：[design-review-54/batch-2](../assets/design-review-54/batch-2/)。
- 批次 2 定稿（2026-11-19 用户确认）：
  1. 用户确认 [design-review-54/batch-2](../assets/design-review-54/batch-2/) 的评审图，批次 2 定稿：G13 与 G21 的 rules 部分、G14–G20、G36 完成。三项决定都采用推荐方案：分类占比按原始值四舍五入到 0.1%，不为凑 100% 调整；「恢复启用」做成已停用标签行内的链接，点击后弹确认框；新规则提议放在规则列表上方单独分区，没有规则时也显示。实现约束已同步到 [自主实现规则与交付切片](22-afk-rules-and-slices.md) 的 Comments。
  2. 定稿前补跑 `check-overlaps`（最终临时构建，rules、schedule）：只有文字改动的 7 张画板报告有变化，变化全部是弹窗或浮层覆盖页面内容，与已有浮层同性质，没有新问题。
  3. 第一次完整重建后，`lint-diff` 发现新增 1 条 error：「保存部分成功」中失败结果文字为 `destructive`，在 `warning-soft` 底上对比度 4.43:1。改用 `destructive-hover`（5.78:1），图标同步改色后再次完整重建写入 `planloom.fig`（636 秒）。
  4. 定稿回查。基线是批次 1 定稿的 `planloom.fig`：批次 1 尚未提交，`git show HEAD` 的版本会把批次 1 的差异混进来。
     - `compare-boards`：262 张画板中 250 张逐像素一致，12 张不同：Components、`schedule / 局部状态`、`rules / 变体 / 变更历史` 与 9 张 stats 画板。Components 高度 +20，像素差异只在 `Shell/TopBar` 说明的文字带（基线第 4666–4699 行），其余内容整体下移 20 后逐像素一致。`stats / 1366×768` 生成的 JSX 有变化，但占比在首屏之外，所以像素一致；`rules / 局部状态` 只是位置下移，像素一致。另有 9 张新画板。
     - 全量 `check-text`：271/271 张画板文字缺失 0。
     - `lint-diff`：error 78 → 78，逐条相同；新增与消失的条目全部是 info，只出现在本批改动或新增的画板上。
     - `exports/` 只有 `stats-1440.png` 变化，已重新导出；28 张默认导出图与新文件逐字节一致。评审图「保存部分成功」已按最终文件更新。
- 批次 3 迭代记录（2026-11-19，待用户确认导出图）：交互取舍由 agent 按建议决定（用户授权「所有决策按建议，不要问」），页面导出图仍须用户确认后才定稿。改 `page.mjs`、`variants.mjs`、`task-detail.mjs`、`task-list.mjs`、`components.mjs`、`build.mjs`（导航宽度校验允许 `NAV_WIDTH + 24`）。基线：批次 1、2 尚未提交，`git show HEAD` 会混入两批差异，所以与批次 2 一样以批次 2 定稿的 `planloom.fig` 及其 `--snapshot` 为基线（G11 原定「对 `git show HEAD` 基线证明」按此改用）。`jsx-diff`：Components 只有 `Section/Nav/Item`、`Section/Shell/TopBar` 变化；既有画板变化 4 张（goal-detail「变更历史浮层」「阶段详情浮层」「局部状态」、task-detail「局部状态」），新增 18 张；其余页面零变化。
  - 按建议决定的交互：① G8 预览弹窗沿用「取消目标确认」的 Dialog/Confirm 结构，只画预览字段；`PREVIEW_OUTDATED`（执行 operation 返回 409）时弹窗不关闭，就地换成重新生成的预览并在顶部提示，用户须再次确认（与 day-draft 发布确认的「版本变化时在弹窗内重新审核」一致）。② G9 撤回入口放在已有证明的修改表单（条件行铅笔打开）左下角「撤回证明」，再弹确认框；撤回后条件回到缺少证明，已达成里程碑保留并提示「已达成状态不会自动撤销」。③ G10 阶段永久删除入口放在阶段详情浮层页脚，里程碑放在里程碑「⋯」菜单（三种状态都有）；删除成功只给 Toast，不出现快照字样。④ G13 确认后返回 `INVALIDATED` 时卡片就地显示「已失效」与原因，只提供「知道了」，不弹成功 Toast，导航徽标随之隐藏。⑤ G11 任务徽标只做 `Page=tasks, Connection=Connected, GoalCount=Shown, TaskCount=Shown` 一个新变体，既有 TopBar 变体的「任务」徽标为隐藏态，名称不变。⑥ G12 执行历史底部为「已显示 N 个日期，共 M 个」+「加载更多」，加载中按钮为 Loading，失败时行内 Danger 提示并「重试」，已显示记录保留。
  - goal-detail 新增 12 张：「暂停目标预览」「暂停目标 预览已过期」「恢复目标预览」「暂停里程碑预览」「恢复里程碑预览」「取消里程碑预览」（G8；只有取消列出将失效的待确认变更，`pendingChangesToInvalidate` 只在取消时非空）、「撤回成果证明」（G9）、「阶段永久删除被拒绝」「里程碑永久删除预览」（G10；可删除时列出删除范围与 `residue.matches` 文字残留，并说明按名称匹配可能遗漏）、「确认后已失效」（G13）、「永久删除结果 快照状态未确认」（G27，文案为 ticket 52 Q6 的「删除成功，快照清理结果尚未确认」）、「已取消 已归档」（G35，仿照 task-detail）。改「变更历史浮层」（G21：增加永久删除里程碑条目与引用它的旧条目，均显示「已删除的里程碑」，并加说明）、「阶段详情浮层」（G10 入口）；「局部状态」的里程碑菜单增加「永久删除」，另追加 3 格：成果证明修改与撤回入口、已达成后撤回证明的结果、里程碑永久删除 Toast。
  - task-detail 新增 5 张：「待确认变更 历史归属更正」（G11，顶栏「任务」徽标显示）、「待确认变更 确认后已失效」（G13）、「永久删除结果 快照状态未确认」（G27）、「执行历史 加载更多」「变更历史 子任务已永久删除」（G12、G21；内容在首屏之外，取全高，放在变体网格右侧单独一列）；「局部状态」追加 1 格：加载更多的加载中与失败。task-list 新增「有待确认变更」（G11，名称后 Warning Soft 标记，同 goal-list）。
  - G21 核对结论：`HistoryOperationType` 中目标与任务历史只有永久删除（`DELETE_GOAL`、`DELETE_MILESTONE`、`DELETE_TASK` 等），没有普通删除类操作，所以这两页只画永久删除条目；普通删除（`DELETE_SCHEDULE_EXCEPTION`）只出现在作息例外，不在本批范围。
  - 契约变更提议（待用户按 HITL 决定，本批未改冻结契约）：待确认的 `TASK_ATTRIBUTION_CORRECTION` 存储预览 `AttributionCorrectionPreviewVO` 只有 `segmentCount`、`dayCount`、`totalSeconds`、`deltas`、`globalTotalUnchanged`、`futureBackfillApplies`，没有日期区间与原目标、新目标（这些只在请求 `CorrectTaskAttributionDTO` 与确认后的 `AttributionCorrectionVO` 中）。用户审核时看不到要更正的日期范围；新目标为「不归属任何目标」时也无法从 `deltas` 判断。建议在 `AttributionCorrectionPreviewVO` 增加 `dateFrom`、`dateTo`、`fromGoal`、`toGoal`（可空）。当前卡片只画现有字段，原目标与新目标由 `deltas`（减少的目标、`alreadyCounted` 的目标）表达；提议获批后卡片补一行日期区间。
  - 检查（临时构建 `--pages goal-detail task-detail task-list`，Components 变化故检查三页全部 84 张）：`check-text` 文字缺失 0；`compare-boards` 对批次 2 定稿基线，三页既有 65 张中 61 张逐像素一致，4 张不同即上述有意改动；task-detail「局部状态」原有区域不变，新格在末尾。Components 高度 +92：`Nav/Item` 的「任务」项出现徽标后组件集内重新排列，`Shell/TopBar` 说明加长并多一个变体，下方分区整体下移。`lint-diff` 新增 error 17 条，全部是新画板面包屑分隔符「/」的对比度（2.57:1），与既有画板同类，没有新的错误类型。`check-overlaps` 与基线同页对比：没有浮层的新画板与改动画板没有新类别；有弹窗或浮层的画板新增类别都是弹窗覆盖页面内容，critical 只有既有的品牌标志路径。迭代中发现并修正两处：里程碑预览组标签过长导致数量换行（`parent-overflow critical · Count / Head`，改为「退出条件引用」等短标签）；task-detail 局部状态中分成两格的加载状态在换行布局里压到上一行弹窗（合为一格）。
  - 评审图：[design-review-54/batch-3](../assets/design-review-54/batch-3/)（23 张：18 张新画板、4 张改动画板、Components 中 `Nav/Item` 与 `Shell/TopBar` 说明的截图）。定稿前还需用户确认导出图与上述契约变更提议，再做一次完整重建写入 `planloom.fig` 并全量回查；本批不影响 `exports/` 中的默认导出图（goal-detail、task-detail、task-list 的默认画板像素不变，以完整重建后的回查为准）。
- 批次 3 定稿（2026-11-19 用户确认）：
  1. 用户确认 [design-review-54/batch-3](../assets/design-review-54/batch-3/) 的评审图，批次 3 定稿。完成 G8–G12、G35，以及 G13、G21、G27 的 goal-detail 与 task-detail 部分（G27 的 day-plan、day-review 部分在批次 5）。
  2. 用户批准 `AttributionCorrectionPreviewVO` 契约变更提议。本 ticket 不改冻结契约，提议已移交 [冻结契约变更：设计缺口补画提出的修订](55-contract-change-from-gap-fill.md)，由它在本 ticket 结束后按正式流程写入契约，再给卡片补上日期区间与原目标、新目标。ticket 22 增加对 ticket 55 的阻塞。
  3. 定稿回查。只做了一次完整重建写入 `planloom.fig`，用时 540 秒。基线是批次 2 定稿的 `planloom.fig`：重建前已用 `cmp` 确认二者相同。
     - `compare-boards`：271 张画板中 266 张逐像素一致，不同的 5 张是：Components（高度 +92）、goal-detail「变更历史浮层」「阶段详情浮层」「局部状态」，以及 task-detail「局部状态」，均与迭代检查一致。另有 18 张新画板。
     - 全量 `check-text`：289/289 张画板文字缺失 0。
     - `lint-diff`：error 从 78 增加到 95。新增 17 条全部是新画板面包屑「/」的对比度问题（2.57:1），与既有画板同类；原有 error 一条都没有消失或改变。
     - `exports/`：28 张默认导出图与新文件逐字节一致，不需要重新导出。
     - 22 张画板评审图与最终文件导出逐字节一致；另一张 Components 截图对应的变化已由 `compare-boards` 覆盖。
- 批次 4 迭代记录（2026-11-19，待用户确认导出图）：用户授权「所有决策按建议，不要问」，所以交互取舍与 G2–G5 入口方案都由 agent 决定。导出图仍须用户确认后才定稿。本批改了 `day-plan.mjs`、`day-plan-variants.mjs`、`day-review-variants.mjs`、`components.mjs`（只改 `Timer/Button`、`Chip/Toggle` 说明）、`build.mjs`（登记新画板）。新增状态全部由默认关闭的参数控制，既有画板不受影响。基线是批次 3 定稿的 `planloom.fig` 及其 `--snapshot`。`jsx-diff` 结果：Components 只有上述两个分区变化，既有画板变化 6 张，新增 9 张，其余页面零变化。
  - 契约字段核对（画之前）：
    - G1 取 `TaskCompletionPreviewVO` 的 `completionCriteria`、`incompleteDescendants`、`reviewSequenceWillStart`、`firstReviewDueDate`。
    - G7 取 `StartPlanItemTimerDTO.resumeExecution`。不传时返回 409 `EXECUTION_NOT_RESUMED`；与 `stopRunningSegmentId` 可在同一请求中。
    - G6 的 `startUnplannedActivityTimer` 不改变状态，过去业务日返回 `START_OUTSIDE_BUSINESS_DATE`；`createUnplannedActivityExecutionSegment` 只有 `timeRange`。
    - G34 取 `CreateQuickFeedbackDTO` 的 `reasonableMinutes`（只用于 `TIME_LONG`）、`reconsiderDate`（只用于 `NOT_NOW`）；`UpdateQuickFeedbackDTO` 传 `null` 即清除。
  - G1（改画）：
    - day-plan「标为已完成 任务完成确认」：默认仍选「只完成本次计划项」。下方新增「同时确认任务完成时」：列出 2 个待办子任务，并说明不级联；「确认后」写明锁定项，以及「将自动开启复习序列，第 1 轮于 11月17日 到期」。示例任务沿用 task-detail。
    - day-review 原来只有「确认任务完成」入口，没有弹窗。新增「确认任务完成 计划外活动」：活动「排查本地 MySQL 连接问题」关联待办任务「实现订单接口」，弹窗显示完成标准、1 个待办子任务「编写订单服务单元测试」，并说明「任务没有『需要复习』标记，不开启复习序列」。以上为示例数据。
    - 偏离缺口表：缺口表、ticket 20 与 ticket 48 都把 day-review 的弹窗位置写成「计划外活动详情 复习待确认」，本批改到其他活动。依据：复习序列只在任务完成确认后开启（06 Q8.2），撤销完成会作废序列（06 Q22）；所以关联进行中复习序列的活动，其原任务一定已完成，`completeTask` 会返回 `TASK_NOT_COMPLETABLE`，`UnplannedActivityVO.allowedActions` 也不应含 `COMPLETE_TASK`。复习活动因此不再显示「确认任务完成」。day-review「计划外活动详情 复习待确认」「计划外活动 复习已达标」与 3 张「复习补确认被拒绝」因此去掉这个链接，后 3 张高度 −2。
  - G7：
    - 入口：「未完成」从行内计时按钮进入；「已完成」不显示计时按钮，从详情「执行状态」旁的「恢复执行并计时」进入。
    - 两者先确认，弹窗说明执行状态改回「进行中」、已记录的执行事实不变。已有计时运行时，与「停止并开始」合并为一次确认，按钮为「停止并恢复执行」。
    - 新增画板：「恢复执行 未完成」「恢复执行 已完成」。
  - G6：
    - 计时按钮与计划项一样放在行操作列。详情的执行时段下另有「开始计时」或「停止计时」，与「补录时段」并列，满足验收条件「计划外活动详情可开始与停止计时」。两处都只在今天显示；复盘页与过去业务日只保留补录与停止。计时中的行显示「计时中 00:18:40」，详情的执行时段显示「14:25 起 · 计时中」。
    - 新增画板：「计划外活动 停止并开始」「计划外活动 计时中」「计划外活动 补录时段 重叠被拒绝」。最后一张按 [执行时段冲突反馈规范](../../../docs/design/frontend/execution-segment-conflict.md) 第 3 条处理。
    - 已确认的 day-plan 画板不补画计时按钮，实现按本规则，`Timer/Button` 说明已同步。
  - G34：
    - 选中「时间太长」「暂时不想做」后，标签下方出现「合理时长（选填）」（分钟）与「重新考虑日期（选填）」，可修改，清空即清除。
    - day-plan、day-review 各新增「快捷反馈 附加信息」。`Chip/Toggle` 说明已同步。
  - G2–G5 入口方案（agent 决定，批次 5 在此基础上补画确认与结果）：
    1. 已结束执行时段的「⋯」：修改时段、作废、永久删除。已作废时段标「已作废」，不计入实际耗时，「⋯」改为撤销作废、永久删除。
    2. 执行备注的「⋯」：作废、永久删除；已作废时为撤销作废、永久删除。计划项与计划外活动相同。
    3. 快捷反馈取消勾选即作废。已作废的反馈列在标签下方（「已作废：暂时不想做」），旁边是「撤销作废」「永久删除」。
    4. 计划外活动沿用详情底部的「作废计划外活动」。已作废的活动在同一位置显示「撤销作废」「永久删除」，永久删除先预览。
    - 新增画板「执行记录 作废与删除入口」展示 1–3。菜单向上展开：菜单画在行内，向下会被之后的行压住。
    - 契约字段核对：`ExecutionSegmentVO` 有 `voided` 与 `voidSource`（`ACTIVITY` 表示随计划外活动一起作废），`ExecutionNoteVO` 有 `text` 与 `voided`，`QuickFeedbackVO` 有 `voided`，`PlanItemExecutionVO.quickFeedback` 与 `segments` 是完整列表。已作废的记录照常返回，可以就地显示。`UnplannedActivityAction` 含 `VOID`、`RESTORE`、`DELETE`；执行时段、备注与快捷反馈没有逐条的 `allowedActions`，菜单项按 `voided` 决定，执行结果以服务端校验为准。
  - 检查（临时构建 `--pages day-plan day-review`）：
    - `check-text`：Components 变化，所以检查两页全部 68 张画板，文字缺失 0。
    - `compare-boards`：对批次 3 定稿，两页只有上述 6 张有意改动的画板不同，Components 高度 +60（两段说明加长）。
    - `lint-diff`：两页与 Components 没有新增 error。
    - `check-overlaps`：
      - 没有弹窗的新画板中，「计划外活动 计时中」「快捷反馈 附加信息」没有新类别。
      - 「执行记录 作废与删除入口」新增类别都是菜单覆盖执行概况，有意为之，与弹窗同性质。
      - 有弹窗的画板新增类别都是弹窗覆盖页面内容。
    - 迭代中修正了两处：菜单向下展开时被下一行与「执行反馈」压住，改为向上展开；附加信息的日期标签换行，缩短为「重新考虑日期（选填）」。
  - 评审图：[design-review-54/batch-4](../assets/design-review-54/batch-4/)，共 16 张：9 张新画板、6 张改动画板、1 张 Components 中 `Timer/Button` 与 `Chip/Toggle` 说明的截图。定稿前还需完整重建写入 `planloom.fig` 并全量回查；本批不影响 `exports/` 中的默认导出图。
- 批次 4 定稿（2026-11-19 用户确认）：
  1. 用户确认 [design-review-54/batch-4](../assets/design-review-54/batch-4/) 的评审图，批次 4 定稿。完成 G1、G6、G7、G34，并定下 G2–G5 的入口方案（见批次 4 迭代记录），批次 5 照此补画。
  2. 定稿回查。只做了一次完整重建写入 `planloom.fig`，用时 584 秒。基线是批次 3 定稿的 `planloom.fig`：重建前已用 `cmp` 确认二者相同。
     - `compare-boards`：289 张画板中 282 张逐像素一致，不同的 7 张是 Components（高度 +60）和迭代记录中的 6 张有意改动的画板，均与迭代检查一致。另有 9 张新画板。
     - 全量 `check-text`：298/298 张画板文字缺失 0。
     - `lint-diff`：error 保持 95 条，没有新增或消失；变化只有 info 级，全部在新画板与 6 张改动画板中。
     - `exports/`：day-plan、day-review 默认画板逐像素一致，默认导出图不需要重新导出。
     - 15 张画板评审图与最终文件导出逐字节一致；Components 截图对应的变化已由 `compare-boards` 覆盖。
- 批次 5 迭代记录（2026-11-19，待用户确认导出图）：G2–G5，以及 G27 的 day-plan 与 day-review 部分。交互取舍按用户授权由 agent 决定，入口沿用批次 4 方案。本批改了 `day-plan.mjs`、`day-plan-variants.mjs`、`day-review-variants.mjs`、`build.mjs`（登记新画板）。新增状态都由默认关闭的参数控制。基线是批次 4 定稿的 `planloom.fig` 及其 `--snapshot`。`jsx-diff`：新增 18 张画板，既有画板与 Components 零变化。
  - 契约字段核对（画之前）：
    - `updateExecutionSegment` 只改已结束的有效时段（`RECORD_VOIDED`、`SEGMENT_OVERLAP`、`TIMER_RUNNING`）；`restoreExecutionSegment` 重新检查重叠，活动已作废时不允许；`deleteExecutionSegment` 不要求先作废，运行中的时段返回 `TIMER_RUNNING`。冲突来自 `Problem.segmentConflicts`（`state`、`ownerType`、`ownerName`、`startedAt`、`endedAt`）。
    - `restoreUnplannedActivity` 只恢复 `voidSource = ACTIVITY` 的时段，逐段检查，任一冲突则整体失败并列出全部冲突。`deleteUnplannedActivity` 只允许已作废且没有有效复习达标的活动（`RECORD_NOT_VOIDED`、`ACTIVITY_HAS_REVIEW_PASS`、`PREVIEW_OUTDATED`）。
    - `UnplannedActivityDeletionPreviewVO`：`deletable`、`blockedReasons`、`segmentCount`、`dispositionCount`、`revokedReviewPassCount`、`residualTextMatches`。
    - `restoreQuickFeedback` 在同类或互斥类反馈有效时拒绝（`QUICK_FEEDBACK_EXISTS`、`QUICK_FEEDBACK_EXCLUSIVE`）。备注的删除是字段级删除。
    - 五类永久删除都返回 `VoidResult`，快照结果不改变 200，Web 之后读 `getSnapshotStatus`（ticket 52 Q6）。
  - 按建议决定的交互：
    1. 执行时段的作废与永久删除先确认（作废影响实际耗时与统计）。修改与撤销作废的冲突按 [执行时段冲突反馈规范](../../../docs/design/frontend/execution-segment-conflict.md)：修改在表单内报错；撤销作废在确认弹窗内报错，弹窗不关闭。撤销作废与运行中计时重叠实际不会出现（作废前的时段一定早于之后开始的计时），所以运行中计时的示例画在修改时段上。
    2. 备注与快捷反馈的作废、撤销作废即时生效，不确认（不影响统计）；永久删除先确认。已作废的备注在原位弱化显示并标「已作废」，「⋯」改为撤销作废、永久删除。
    3. 已作废的计划外活动：列表行名称弱化并标「已作废」，耗时注「不计入」；详情字段只读，不能计时与补录；时段分「随活动作废」与「已作废」两种标记，并说明恢复时只恢复前者；底部为「撤销作废」「永久删除」。
    4. 永久删除计划外活动先预览：可删除时列出删除范围与文字残留（数量为 0 的项不列）；有阻断项时只告知原因。入口只在已作废的活动上，所以阻断画的是 `NOT_VOIDED`（预览时已在其他窗口恢复）。`PREVIEW_OUTDATED` 沿用 goal-detail：弹窗内换成新预览再确认，未单独画板。
    5. G27：五类永久删除成功后都重新读取快照状态。已更新时只给 Toast；有残留或读取失败时弹窗，文案与 goal-detail、task-detail 一致；删除后留在原页面。
  - day-plan 新增 8 张：「修改执行时段 重叠被拒绝」「作废执行时段确认」「撤销作废时段 重叠被拒绝」「永久删除执行时段确认」「执行备注 已作废」「快捷反馈 撤销作废被拒绝」「永久删除结果 快照残留」（删除执行时段后）「永久删除结果 快照状态未确认」（删除备注后）。
  - day-review 新增 10 张：「修改执行时段 与运行中计时重叠」「计划外活动 已作废」「撤销作废计划外活动 重叠被拒绝」「永久删除计划外活动预览」「永久删除计划外活动 被拒绝」「计划外活动 备注作废与删除入口」「永久删除备注确认」「永久删除快捷反馈确认」「永久删除结果 快照残留」（删除计划外活动后）「永久删除结果 快照状态未确认」（删除快捷反馈后）。
  - 示例数据（不是需求事实）：已作废时段 11:58–12:06 与 12:35–12:45；计划外活动单独作废的时段 13:20–13:25；冲突时段「实现订单接口」12:30–12:45 与计划外活动「查看连接池监控」13:00–13:20；活动备注「连接池最大连接数改为 20 后恢复」；残留备注「……排查本地 MySQL 连接问题后再联调下单接口。」。
  - 检查（临时构建 `--pages day-plan day-review`）：
    - `check-text --changed`：18 张新画板文字缺失 0。
    - `compare-boards`：对批次 4 定稿，两页既有画板与 Components 全部逐像素一致。
    - `lint-diff`：两页与 Components 没有新增 error；info 变化只在 18 张新画板中。
    - `check-overlaps`：没有弹窗的「计划外活动 已作废」「快捷反馈 撤销作废被拒绝」没有新类别；两张备注菜单画板的新类别是菜单向上展开覆盖上方字段，与批次 4 的执行时段菜单同性质；其余新类别都是弹窗覆盖页面内容。
    - 迭代中修正了一处：删除预览中文字残留的分组标签过长、挤进内容列，改为「计划项 · 备注」。
  - 评审图：[design-review-54/batch-5](../assets/design-review-54/batch-5/)，共 18 张新画板。定稿前还需完整重建写入 `planloom.fig` 并全量回查；本批不影响 `exports/` 中的默认导出图。
- 批次 5 定稿（2026-11-19 用户确认）：
  1. 用户确认 [design-review-54/batch-5](../assets/design-review-54/batch-5/) 的评审图，批次 5 定稿。G2–G5 与 G27 的 day-plan、day-review 部分完成。
  2. 定稿回查。只做了一次完整重建写入 `planloom.fig`，用时 636 秒。基线是批次 4 定稿的 `planloom.fig`：重建前已用 `cmp` 确认二者相同。
     - `jsx-diff`：只有 18 张新画板。
     - `compare-boards`：298 张既有画板全部逐像素一致（含 Components），另有 18 张新画板。
     - 全量 `check-text`：316/316 张画板文字缺失 0。
     - `lint-diff`：error 保持 95 条；变化只有 info 级，全部在 18 张新画板中。
     - `exports/`：默认画板全部不变，不需要重新导出。
     - 18 张评审图与最终文件导出逐字节一致。

## Answer

> 部分已被取代（2026-11-21）：与 `/setup`、初始化、初始化接续、接入已有规划空间或 `NOT_INITIALIZED` 有关的结论已由 [ADR 0015](../../../docs/adr/0015-planning-space-auto-provisioning.md) 与 [加减法讨论](../../planloom-trim/issues/01-trim-grilling.md) 需求 1 取代。

2026-11-19 结案：36 项设计缺口分 5 批补画或改画，每批评审图都经用户确认，最终 `planloom.fig` 由脚本完整重建（316 张画板，文字缺失 0）。各批的决定、示例数据与回查数字见 Comments 中的「批次 N 定稿」。

1. 批次 1（G22–G26、G28–G33）：settings 与 setup。快照文件名统一为 `planloom-snapshot.html`；未初始化、服务异常、服务不可用三态区分；`exports/settings-1440.png` 已重新导出。
2. 批次 2（G13、G21 的 rules 部分，G14–G20、G36）：stats、schedule、rules 与 `Shell/TopBar` 说明；`exports/stats-1440.png` 已重新导出。实现约束同步到 [自主实现规则与交付切片](22-afk-rules-and-slices.md)。
3. 批次 3（G8–G12、G35，G13、G21、G27 的 goal-detail 与 task-detail 部分）：目标与任务。用户批准 `AttributionCorrectionPreviewVO` 的契约变更提议，交 [冻结契约变更：设计缺口补画提出的修订](55-contract-change-from-gap-fill.md)。
4. 批次 4（G1、G6、G7、G34）：执行层小项。G1 的 day-review 弹窗偏离缺口表，改画在关联待办任务的计划外活动上（复习活动的原任务一定已完成，06 Q8.2、Q22）。同时定下 G2–G5 的入口方案：执行时段与备注用「⋯」菜单，快捷反馈取消勾选即作废，计划外活动在详情底部。
5. 批次 5（G2–G5，G27 的 day-plan 与 day-review 部分）：执行记录的修改、作废、恢复与永久删除。执行时段的作废与永久删除先确认，备注与快捷反馈的作废即时生效；冲突按执行时段冲突反馈规范；永久删除计划外活动先预览；永久删除后读取快照状态，残留或读取失败时弹窗。

本 ticket 没有修改冻结契约。批次 3 起的交互取舍按用户授权「所有决策按建议，不要问」由 agent 决定，导出图仍逐批经用户确认。后续：[冻结契约变更：设计缺口补画提出的修订](55-contract-change-from-gap-fill.md) 已解除阻塞。
