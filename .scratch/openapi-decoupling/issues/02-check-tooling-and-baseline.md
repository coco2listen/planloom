# 02: 检查工具接入（只报告）、Spring Boot 4.1.3 与 ECJ 基线

**What to build:** 后端开发者运行 `mvn verify` 时能看到 Spotless（阿里巴巴官方 Eclipse 格式化配置，120 列、4 空格）、p3c-pmd 与 `javac -Xlint:all` 的报告，但此阶段不阻断构建。p3c 规则集排除“接口方法不加修饰符”这一条，以保留 Service 接口方法的 `public`。VS Code 用户拉取仓库后得到共享的 `.vscode/settings.json`：格式化配置路径、JDT 检查设置（方法引用产生的 “Null type safety” 误报调低级别，空值分析模式保持 `automatic`）与 import 排除规则，个人偏好不入库。用同版本 ECJ 加 Maven 依赖路径、按 VS Code 相同设置在命令行复现 Problems 列表，按文件与类别统计并记录为基线，同时验证“5K+ 问题主要来自生成代码目录”的推测。Spring Boot 升级到 4.1.3 补丁版。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] `mvn verify` 输出三类检查报告且构建不因其失败
- [x] Spring Boot 为 4.1.3，后端全量测试通过
- [x] ECJ 复现命令可重复执行，基线统计（按文件、按类别）记录在本工单 `## Comments` 中
- [x] `.vscode/settings.json` 只包含共享配置，VS Code 中方法引用的空值误报不再出现

## Comments

### 2026-11-20 验收

- 在 JDK 25 下执行 `cd server && ./mvnw -B -Dstyle.color=never clean verify`，外层 Maven 返回 `BUILD SUCCESS`，Spring Boot `4.1.3` 实际用于启动测试容器并打包。Surefire 汇总 `Tests run: 11, Failures: 0, Errors: 0, Skipped: 0`。基线 HTTP 快照没有改动。Spring Boot `4.1.3` 的父 POM 可由 Maven Central 解析。
- `verify` 输出了 Spotless 规范差异、p3c 的 333 条违规，以及 108 行带源码位置的 `javac -Xlint:all` 警告。Spotless 本阶段作为子命令运行，格式差异导致的退出码 1 允许继续构建，工单 11 可删除临时执行并直接绑定 `spotless:check`。p3c 覆盖手写主源码和测试，采用官方规则集且未启用 PMD 的 `UnnecessaryModifier`。
- 官方 p3c `2.1.1` 使用 PMD 6 API。PMD `6.55.0` 的 `19-preview` 解析器支持当前 Java 源码的模式匹配，插件内的 ASM `9.8` 可以读取 Java 25 class 文件。未升级 ASM 时出现文件处理错误，未用 `19-preview` 时出现模式匹配解析错误。组合调整后的 `target/pmd.xml` 没有配置或文件处理错误。PMD 仍输出部分数据流路径触及内部迭代上限的 `aktStatus is NULL: maximum Iterations exceeded` 日志。
- Spotless 和 VS Code 共用阿里巴巴 [`P3C-CodeStyle` 原始配置](https://github.com/alibaba/p3c/blob/6c59c8c36ecd8722c712d5685b8c3822c1c8b030/p3c-formatter/eclipse-codestyle.xml)，原配置为 120 列、4 空格。共享配置仅含格式化、JDT 和 Maven 导入排除项。
- 用 VS Code Java 扩展 `redhat.java 1.58.0` 随附的 JDT LS 启动独立 LSP 会话。使用相同的 Java 25 运行时与 `automatic` 配置，最小 Maven 项目中的 `LocalDate::toString` 原先产生 `67109822`，载入共享 `.vscode/java.prefs` 后该诊断消失。空指针诊断 `536871363` 在两次会话中仍出现。JDT 用同一个 `nullUncheckedConversion` 设置控制 65 条方法引用诊断与 5 条其他未检查空值转换诊断，均随该项关闭。潜在空指针诊断继续保留。

### ECJ 基线

在仓库根目录用 JDK 25、Python 3.10+ 和 VS Code Java 扩展运行。工具从 Maven 获取依赖和实际参与编译的源码，并读取共享 JDT 配置。原始 XML 和文本报告写入 `server/target/ecj/`，标准输出列出每个文件和每个诊断类别的计数。工单 11 可在关闭前后对比时使用相同两条命令。

```sh
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
extension="$HOME/.vscode/extensions/redhat.java-1.58.0-darwin-arm64"
python3 server/.mvn/ecj-report.py "$extension" --include-unchecked-nulls
python3 server/.mvn/ecj-report.py "$extension"
```

实测 ECJ 为 `3.46.200.v20261008-1115`。开启 `nullUncheckedConversion` 时共 5,305 条警告，其中生成源码 5,196 条（97.9%）、主源码 94 条、测试 15 条。共享设置下共 5,235 条警告，其中生成源码 5,196 条、主源码 30 条、测试 9 条。两次均无错误。

| 类别 | 生产 | 测试 | 生成 | 基线合计 | 共享配置合计 |
|---|---:|---:|---:|---:|---:|
| `deprecation` | 24 | 9 | 1507 | 1540 | 1540 |
| `nullUncheckedConversion` | 64 | 6 | 0 | 70 | 0 |
| `potentialNullReference` | 4 | 0 | 0 | 4 | 4 |
| `unusedImport` | 0 | 0 | 3689 | 3689 | 3689 |
| `unusedLocal` | 2 | 0 | 0 | 2 | 2 |

<details>
<summary>按文件统计手写主源码与测试（仅列有诊断的文件）</summary>

| 路径（相对 `server/`） | 基线 | 共享配置 |
|---|---:|---:|
| `src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java` | 2 | 1 |
| `src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java` | 1 | 1 |
| `src/main/java/com/planloom/common/exception/Problems.java` | 1 | 1 |
| `src/main/java/com/planloom/config/BusinessClockConfig.java` | 2 | 2 |
| `src/main/java/com/planloom/config/LocalEnvironment.java` | 1 | 1 |
| `src/main/java/com/planloom/config/SecurityConfig.java` | 1 | 1 |
| `src/main/java/com/planloom/dayplan/service/impl/DayPlanItemLookupServiceImpl.java` | 3 | 1 |
| `src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java` | 28 | 11 |
| `src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java` | 15 | 0 |
| `src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java` | 32 | 6 |
| `src/main/java/com/planloom/schedule/service/impl/ScheduleSlots.java` | 2 | 0 |
| `src/main/java/com/planloom/settings/service/impl/BusinessDayServiceImpl.java` | 3 | 2 |
| `src/main/java/com/planloom/settings/service/impl/BusinessDaySettingsServiceImpl.java` | 1 | 1 |
| `src/main/java/com/planloom/setup/service/impl/SetupServiceImpl.java` | 2 | 2 |
| `src/test/java/com/planloom/dayplan/DayPlanContractTest.java` | 2 | 0 |
| `src/test/java/com/planloom/execution/ExecutionContractTest.java` | 2 | 0 |
| `src/test/java/com/planloom/schedule/ScheduleContractTest.java` | 1 | 0 |
| `src/test/java/com/planloom/setup/SetupContractTest.java` | 10 | 9 |

</details>

<details>
<summary>按文件统计 OpenAPI 生成源码（基线与共享配置一致）</summary>

以下文件均位于 `server/target/generated-sources/openapi/src/main/java/com/planloom/generated/model/`。

| 文件 | 警告数 |
|---|---:|
| `ActivityTagAction.java` | 8 |
| `ActivityTagCategory.java` | 8 |
| `ActivityTagListVO.java` | 8 |
| `ActivityTagRefVO.java` | 7 |
| `ActivityTagVO.java` | 10 |
| `AdjudicationOutcome.java` | 8 |
| `AffectedScheduleExceptionVO.java` | 8 |
| `AiRationaleVO.java` | 13 |
| `AiRevisionKind.java` | 8 |
| `AiRevisionSummaryVO.java` | 7 |
| `AppShellVO.java` | 10 |
| `AttributionCorrectionPreviewVO.java` | 8 |
| `AttributionCorrectionScopeDTO.java` | 5 |
| `AttributionCorrectionVO.java` | 6 |
| `AttributionCorrectionValue.java` | 6 |
| `AttributionDeltaVO.java` | 7 |
| `BudgetDeltaVO.java` | 7 |
| `BudgetVO.java` | 7 |
| `BusinessDayChangeBlockReason.java` | 8 |
| `BusinessDayChangeDelayReason.java` | 8 |
| `BusinessDayChangeDelayVO.java` | 18 |
| `BusinessDayChangePreviewVO.java` | 16 |
| `BusinessDayConfigVO.java` | 6 |
| `BusinessDayExceptionIssueKind.java` | 8 |
| `BusinessDayExceptionIssueVO.java` | 16 |
| `BusinessDayFixingKind.java` | 8 |
| `BusinessDayIntervalVO.java` | 6 |
| `BusinessDaySettingsAction.java` | 8 |
| `BusinessDaySettingsBlockReason.java` | 8 |
| `BusinessDaySettingsBlockedActionVO.java` | 9 |
| `BusinessDaySettingsVO.java` | 10 |
| `BusinessDayVO.java` | 11 |
| `CapacityConflictDetailVO.java` | 6 |
| `CapacitySnapshotVO.java` | 7 |
| `CapacityStatus.java` | 8 |
| `ChangeGoalRouteDTO.java` | 16 |
| `ChangeRuleScopeDTO.java` | 18 |
| `CloudSyncProvider.java` | 8 |
| `CloudSyncState.java` | 8 |
| `CloudSyncVO.java` | 13 |
| `ColorKey.java` | 8 |
| `CompletePlanItemWithTaskDTO.java` | 11 |
| `ConditionDTO.java` | 11 |
| `ConditionPairVO.java` | 6 |
| `ConfirmReviewPassDTO.java` | 7 |
| `CorrectTaskAttributionDTO.java` | 17 |
| `CoverageIssueKind.java` | 8 |
| `CoverageIssueVO.java` | 16 |
| `CoverageVO.java` | 8 |
| `CreateActivityTagDTO.java` | 13 |
| `CreateDecisionDTO.java` | 18 |
| `CreateDraftItemDTO.java` | 18 |
| `CreateGoalDTO.java` | 28 |
| `CreateGoalMilestoneDTO.java` | 20 |
| `CreateGoalPhaseDTO.java` | 16 |
| `CreateGoalPhaseDTOExitConditionsInner.java` | 11 |
| `CreateGoalTaskDTO.java` | 39 |
| `CreateGoalTaskDTOAttribution.java` | 16 |
| `CreateGoalTaskDependencyDTO.java` | 19 |
| `CreateIndependentTaskDTO.java` | 28 |
| `CreateMilestoneDTO.java` | 20 |
| `CreatePhaseDTO.java` | 16 |
| `CreatePlanItemDTO.java` | 18 |
| `CreatePlanItemSegmentDTO.java` | 7 |
| `CreateQuickFeedbackDTO.java` | 21 |
| `CreateRuleDTO.java` | 14 |
| `CreateScheduleExceptionDTO.java` | 8 |
| `CreateTaskDTO.java` | 35 |
| `CreateUnplannedActivityDTO.java` | 24 |
| `CreateUnplannedActivitySegmentDTO.java` | 7 |
| `DayAction.java` | 8 |
| `DayBlockReason.java` | 8 |
| `DayBlockedActionVO.java` | 9 |
| `DayBoundaryVO.java` | 7 |
| `DayPlanItemVO.java` | 25 |
| `DayPlanVO.java` | 27 |
| `DayRelation.java` | 8 |
| `DayReviewConfirmationStateVO.java` | 5 |
| `DayReviewConfirmationVO.java` | 6 |
| `DayReviewItemVO.java` | 6 |
| `DayReviewSummaryVO.java` | 5 |
| `DayReviewVO.java` | 27 |
| `DeadlinePreset.java` | 8 |
| `DecisionDependencyVO.java` | 8 |
| `DecisionLinkDTO.java` | 8 |
| `DecisionLinkVO.java` | 8 |
| `DecisionListVO.java` | 9 |
| `DecisionStatus.java` | 8 |
| `DecisionStatusCountsVO.java` | 7 |
| `DecisionVO.java` | 10 |
| `DeletionBlockerKind.java` | 8 |
| `DeletionBlockerVO.java` | 10 |
| `DependencyConflictDetailVO.java` | 7 |
| `DependencyValue.java` | 6 |
| `DiffSource.java` | 8 |
| `DispositionDTO.java` | 9 |
| `DispositionKind.java` | 8 |
| `DispositionVO.java` | 7 |
| `DraftAction.java` | 8 |
| `DraftAdjudicationVO.java` | 9 |
| `DraftBlockReason.java` | 8 |
| `DraftBlockedActionVO.java` | 9 |
| `DraftChangeKind.java` | 8 |
| `DraftChanged.java` | 5 |
| `DraftDiffSummaryVO.java` | 7 |
| `DraftHistoryPageVO.java` | 7 |
| `DraftHistoryVO.java` | 9 |
| `DraftItemAction.java` | 8 |
| `DraftItemChangeVO.java` | 40 |
| `DraftItemField.java` | 8 |
| `DraftItemVO.java` | 31 |
| `DraftRecordVO.java` | 7 |
| `DraftRevisionItemVO.java` | 19 |
| `DraftRevisionKind.java` | 8 |
| `DraftRevisionVO.java` | 16 |
| `DraftStatus.java` | 8 |
| `DraftSummaryVO.java` | 11 |
| `DraftVO.java` | 30 |
| `DueHintKind.java` | 8 |
| `DueHintVO.java` | 8 |
| `DueReviewRoundListVO.java` | 8 |
| `DueReviewRoundVO.java` | 7 |
| `EffectiveScheduleDayVO.java` | 10 |
| `EffectiveScheduleSource.java` | 8 |
| `EffectiveScheduleVO.java` | 8 |
| `EffectiveSlotVO.java` | 7 |
| `EnableRuleDTO.java` | 24 |
| `EnableRuleDraftDTO.java` | 12 |
| `EstimatedProgressVO.java` | 6 |
| `EvidenceInvalidReason.java` | 8 |
| `EvidenceSummaryVO.java` | 7 |
| `EvidenceValue.java` | 6 |
| `ExceptionSlotDTO.java` | 8 |
| `ExecutionFact.java` | 8 |
| `ExecutionNoteVO.java` | 7 |
| `ExecutionSegmentVO.java` | 6 |
| `ExecutionStatus.java` | 8 |
| `ExecutionStatusCountsVO.java` | 7 |
| `ExistingPlanningSpaceVO.java` | 8 |
| `ExitKind.java` | 8 |
| `ExpectedLaunchMode.java` | 8 |
| `FieldError.java` | 7 |
| `FieldValue.java` | 87 |
| `FieldValueType.java` | 8 |
| `FormalPlanSummaryVO.java` | 6 |
| `GoalAction.java` | 8 |
| `GoalBlockReason.java` | 8 |
| `GoalBlockedActionVO.java` | 9 |
| `GoalCompletionPreviewVO.java` | 8 |
| `GoalCreatedVO.java` | 9 |
| `GoalDeletionPreviewVO.java` | 10 |
| `GoalDetailVO.java` | 13 |
| `GoalHeaderVO.java` | 16 |
| `GoalImpactVO.java` | 7 |
| `GoalListItemVO.java` | 14 |
| `GoalListVO.java` | 8 |
| `GoalProgressVO.java` | 8 |
| `GoalSort.java` | 8 |
| `GoalStatus.java` | 8 |
| `GoalStatusFilter.java` | 8 |
| `GoalStatusImpactVO.java` | 10 |
| `GoalUpdateResultVO.java` | 12 |
| `GoalWriteOutcomeVO.java` | 18 |
| `GraphRelation.java` | 8 |
| `GraphViolation.java` | 10 |
| `GraphViolationKind.java` | 8 |
| `HealthStatus.java` | 8 |
| `HealthVO.java` | 6 |
| `HistoryChangeVO.java` | 9 |
| `HistoryContentVersion.java` | 8 |
| `HistoryEntityType.java` | 8 |
| `HistoryEntryVO.java` | 12 |
| `HistoryField.java` | 8 |
| `HistoryOperationType.java` | 8 |
| `HistoryPageVO.java` | 7 |
| `HistoryProposalVO.java` | 8 |
| `HistoryViaPendingChangeVO.java` | 8 |
| `IdMappingType.java` | 8 |
| `IdMappingVO.java` | 8 |
| `InstallIntegrationsDTO.java` | 8 |
| `IntegrationCheckFailureReason.java` | 8 |
| `IntegrationClient.java` | 8 |
| `IntegrationClientStatusVO.java` | 17 |
| `IntegrationCompatibility.java` | 8 |
| `IntegrationConflictVO.java` | 7 |
| `IntegrationFailureCode.java` | 8 |
| `IntegrationInstallFailureVO.java` | 12 |
| `IntegrationInstallItemVO.java` | 20 |
| `IntegrationInstallOutcome.java` | 8 |
| `IntegrationInstallResultVO.java` | 9 |
| `IntegrationItemDTO.java` | 9 |
| `IntegrationKind.java` | 8 |
| `IntegrationState.java` | 8 |
| `IntegrationStatusVO.java` | 8 |
| `InterruptedSetupVO.java` | 10 |
| `LastChange.java` | 7 |
| `LastExitVO.java` | 16 |
| `LaunchMode.java` | 8 |
| `LaunchModeFailure.java` | 14 |
| `LaunchModeFailureReason.java` | 8 |
| `LaunchModeIssueKind.java` | 8 |
| `LaunchModeIssueVO.java` | 9 |
| `LaunchModeTarget.java` | 8 |
| `LinkTargetType.java` | 8 |
| `LocalDateTimeDTO.java` | 8 |
| `LocalPath.java` | 7 |
| `MajorActionDTO.java` | 19 |
| `McpIntegrationStatusVO.java` | 18 |
| `MilestoneAction.java` | 8 |
| `MilestoneBlockReason.java` | 8 |
| `MilestoneBlockedActionVO.java` | 13 |
| `MilestoneCountsVO.java` | 7 |
| `MilestoneDeletionPreviewVO.java` | 9 |
| `MilestonePostponePreviewVO.java` | 6 |
| `MilestoneStatus.java` | 8 |
| `MilestoneStatusImpactVO.java` | 10 |
| `MilestoneVO.java` | 12 |
| `MilestoneWriteOutcomeVO.java` | 18 |
| `MissingBreakConflictDetailVO.java` | 7 |
| `NotSchedulableConflictDetailVO.java` | 7 |
| `NotSchedulableReason.java` | 8 |
| `OccupationConflictDetailVO.java` | 7 |
| `OperationChannel.java` | 8 |
| `OutcomeConditionAction.java` | 8 |
| `OutcomeConditionBlockReason.java` | 8 |
| `OutcomeConditionBlockedActionVO.java` | 9 |
| `OutcomeConditionVO.java` | 10 |
| `OutcomeEvidenceVO.java` | 8 |
| `PendingChangeAction.java` | 8 |
| `PendingChangeBlockReason.java` | 8 |
| `PendingChangeBlockedActionVO.java` | 9 |
| `PendingChangePageVO.java` | 7 |
| `PendingChangeStatus.java` | 8 |
| `PendingChangeTargetType.java` | 8 |
| `PendingChangeTargetVO.java` | 7 |
| `PendingChangeType.java` | 8 |
| `PendingChangeVO.java` | 78 |
| `PendingCheckKind.java` | 8 |
| `PendingCheckVO.java` | 14 |
| `PhaseAction.java` | 8 |
| `PhaseBlockReason.java` | 8 |
| `PhaseBlockedActionVO.java` | 9 |
| `PhaseDeletionPreviewVO.java` | 10 |
| `PhaseDeletionPreviewVORemovedPrecedencesInner.java` | 7 |
| `PhaseRefDTO.java` | 15 |
| `PhaseStatus.java` | 8 |
| `PhaseSwitchConditionVO.java` | 7 |
| `PhaseSwitchItemVO.java` | 9 |
| `PhaseSwitchPreviewVO.java` | 9 |
| `PhaseVO.java` | 12 |
| `PlanItemAction.java` | 8 |
| `PlanItemBlockReason.java` | 8 |
| `PlanItemBlockedActionVO.java` | 15 |
| `PlanItemExecutionVO.java` | 20 |
| `PlanItemHintsVO.java` | 7 |
| `PlanItemKind.java` | 8 |
| `PlanItemTaskCompletionVO.java` | 8 |
| `PlanVersionChangeKind.java` | 8 |
| `PlanVersionChangeVO.java` | 17 |
| `PlanVersionDraftOriginVO.java` | 7 |
| `PlanVersionItemVO.java` | 20 |
| `PlanVersionOrigin.java` | 8 |
| `PlanVersionPageVO.java` | 7 |
| `PlanVersionVO.java` | 17 |
| `PlanningSpaceVO.java` | 8 |
| `PredecessorVO.java` | 14 |
| `PreviewBusinessDayChangeDTO.java` | 7 |
| `PreviewRefVO.java` | 7 |
| `PreviewedActionDTO.java` | 7 |
| `Priority.java` | 8 |
| `Problem.java` | 100 |
| `ProblemActivityTagReferences.java` | 8 |
| `ProblemCode.java` | 8 |
| `ProblemWeekTemplateChanged.java` | 6 |
| `ProcessKind.java` | 8 |
| `ProgramState.java` | 8 |
| `ProgressRatioVO.java` | 7 |
| `ProposedBusinessDayConfigVO.java` | 7 |
| `PublishDraftDTO.java` | 7 |
| `QuickFeedbackKind.java` | 8 |
| `QuickFeedbackReplacementDTO.java` | 7 |
| `QuickFeedbackVO.java` | 7 |
| `RecordEvidenceDTO.java` | 19 |
| `RefTargetType.java` | 8 |
| `RejectDraftDTO.java` | 6 |
| `RejectPendingChangeDTO.java` | 6 |
| `RepetitionSettingsVO.java` | 7 |
| `ReplaceDraftDTO.java` | 8 |
| `ReplaceDraftItemDTO.java` | 21 |
| `ResidualNoticeVO.java` | 8 |
| `ResidualTextMatchVO.java` | 7 |
| `ReviewIntervalDTO.java` | 7 |
| `ReviewPassCarrierDTO.java` | 15 |
| `ReviewPassValue.java` | 7 |
| `ReviewRefDTO.java` | 7 |
| `ReviewRefVO.java` | 6 |
| `ReviewRoundStateVO.java` | 5 |
| `ReviewRoundVO.java` | 7 |
| `ReviewSequenceAction.java` | 8 |
| `ReviewSequenceStatus.java` | 8 |
| `ReviewSequenceVO.java` | 10 |
| `RoundPlanItemVO.java` | 7 |
| `RouteChangePreviewVO.java` | 10 |
| `RouteEditDTO.java` | 43 |
| `RouteEditDTOAddPhase.java` | 12 |
| `RouteEditDTOAddPrecedence.java` | 7 |
| `RouteEditDTOCancelPhase.java` | 7 |
| `RouteEditDTOMoveMilestone.java` | 6 |
| `RouteEditDTORemovePrecedence.java` | 7 |
| `RouteEditDTOReplaceMilestoneConditions.java` | 8 |
| `RouteEditDTOReplacePhaseExitConditions.java` | 9 |
| `RouteEditKind.java` | 8 |
| `RouteEditPreviewVO.java` | 10 |
| `RoutePhaseVO.java` | 10 |
| `RoutePrecedenceValue.java` | 7 |
| `RouteValue.java` | 9 |
| `RuleAction.java` | 8 |
| `RuleBlockReason.java` | 8 |
| `RuleBlockedActionVO.java` | 9 |
| `RuleCreatePreviewVO.java` | 7 |
| `RuleDisabledReason.java` | 8 |
| `RuleDisplayStatus.java` | 8 |
| `RuleGoalVO.java` | 9 |
| `RuleListVO.java` | 10 |
| `RuleScopeDraftDTO.java` | 6 |
| `RuleScopeKind.java` | 8 |
| `RuleScopePreviewVO.java` | 9 |
| `RuleScopeVO.java` | 9 |
| `RuleScopeValue.java` | 7 |
| `RuleStatus.java` | 8 |
| `RuleStatusCountsVO.java` | 7 |
| `RuleStatusPreviewVO.java` | 10 |
| `RuleVO.java` | 15 |
| `RuleWriteOutcomeVO.java` | 18 |
| `RuntimeStatusVO.java` | 10 |
| `SaveWeekTemplateDTO.java` | 7 |
| `SchedulabilityStatus.java` | 8 |
| `SchedulabilityVO.java` | 10 |
| `ScheduleAction.java` | 8 |
| `ScheduleBlockReason.java` | 8 |
| `ScheduleBlockedActionVO.java` | 9 |
| `ScheduleExceptionSummaryVO.java` | 7 |
| `ScheduleExceptionVO.java` | 8 |
| `ScheduleExceptionsVO.java` | 9 |
| `SchedulePageVO.java` | 16 |
| `ScheduleSettingsVO.java` | 7 |
| `ScheduleTrackSegmentVO.java` | 7 |
| `SchedulingConflictType.java` | 8 |
| `SchedulingConflictVO.java` | 34 |
| `SchemaCompatibility.java` | 8 |
| `SchemaUpgradeConfirmationDTO.java` | 7 |
| `SegmentConflict.java` | 9 |
| `SegmentOwnerType.java` | 8 |
| `SegmentState.java` | 8 |
| `SetupDefaultsVO.java` | 6 |
| `SetupFailureCode.java` | 8 |
| `SetupFailureVO.java` | 18 |
| `SetupKind.java` | 8 |
| `SetupLocationCheckVO.java` | 29 |
| `SetupLocationDTO.java` | 7 |
| `SetupLocationInaccessibleReason.java` | 8 |
| `SetupLocationStatus.java` | 8 |
| `SetupStateVO.java` | 38 |
| `SetupStatus.java` | 8 |
| `SetupStep.java` | 8 |
| `SetupStepState.java` | 8 |
| `SetupStepVO.java` | 9 |
| `SkillIntegrationStatusVO.java` | 15 |
| `SlotValue.java` | 7 |
| `SnapshotFailureCode.java` | 8 |
| `SnapshotFailureVO.java` | 12 |
| `SnapshotFileState.java` | 8 |
| `SnapshotGenerationFailure.java` | 18 |
| `SnapshotResidueVO.java` | 9 |
| `SnapshotStaleCause.java` | 8 |
| `SnapshotStatusVO.java` | 30 |
| `StartPlanItemTimerDTO.java` | 15 |
| `StartSetupDTO.java` | 7 |
| `StartUnplannedActivityTimerDTO.java` | 11 |
| `StartedFilter.java` | 8 |
| `StatsBreakdownItemVO.java` | 6 |
| `StatsBreakdownVO.java` | 8 |
| `StatsBucketVO.java` | 5 |
| `StatsCategoryKind.java` | 8 |
| `StatsCategoryVO.java` | 9 |
| `StatsDimension.java` | 8 |
| `StatsFilterKind.java` | 8 |
| `StatsFilterVO.java` | 8 |
| `StatsMeasuresVO.java` | 6 |
| `StatsPeakVO.java` | 6 |
| `StatsPeriod.java` | 8 |
| `StatsRangeVO.java` | 6 |
| `StatsRunningSegmentVO.java` | 6 |
| `StatsTrendPointVO.java` | 5 |
| `StatsTrendVO.java` | 8 |
| `StatsVO.java` | 17 |
| `StatusCountsVO.java` | 7 |
| `StopTimerDTO.java` | 11 |
| `SubtaskVO.java` | 8 |
| `SuccessorImpactVO.java` | 8 |
| `SuccessorVO.java` | 9 |
| `SwitchPhaseDTO.java` | 16 |
| `TagMinutesVO.java` | 7 |
| `TaskAction.java` | 8 |
| `TaskAttributionDTO.java` | 15 |
| `TaskAttributionVO.java` | 10 |
| `TaskAttributionWriteOutcomeVO.java` | 18 |
| `TaskBlockReason.java` | 8 |
| `TaskBlockedActionVO.java` | 9 |
| `TaskCompletionPreviewVO.java` | 8 |
| `TaskCompletionResultVO.java` | 6 |
| `TaskCompletionUndoPreviewVO.java` | 7 |
| `TaskDeletionPreviewVO.java` | 10 |
| `TaskDependencyDTO.java` | 11 |
| `TaskDetailVO.java` | 19 |
| `TaskExecutionDayVO.java` | 7 |
| `TaskExecutionEntryKind.java` | 8 |
| `TaskExecutionEntryVO.java` | 13 |
| `TaskExecutionHistoryPageVO.java` | 7 |
| `TaskField.java` | 8 |
| `TaskInvestmentVO.java` | 10 |
| `TaskListAttributionVO.java` | 6 |
| `TaskListItemVO.java` | 18 |
| `TaskListVO.java` | 8 |
| `TaskRefVO.java` | 8 |
| `TaskReviewVO.java` | 8 |
| `TaskSort.java` | 8 |
| `TaskStartedVO.java` | 5 |
| `TaskStatus.java` | 8 |
| `TaskStatusFilter.java` | 8 |
| `TaskVO.java` | 19 |
| `TimeRange.java` | 6 |
| `TimeRangeDTO.java` | 7 |
| `TimeZoneListVO.java` | 8 |
| `TimeZoneVO.java` | 7 |
| `UnmetReasonVO.java` | 6 |
| `UnplannedActivityAction.java` | 8 |
| `UnplannedActivityBlockReason.java` | 8 |
| `UnplannedActivityBlockedActionVO.java` | 9 |
| `UnplannedActivityDeletionPreviewVO.java` | 9 |
| `UnplannedActivityVO.java` | 30 |
| `UnscheduledTaskDTO.java` | 7 |
| `UnscheduledTaskVO.java` | 7 |
| `UpdateActivityTagDTO.java` | 20 |
| `UpdateBusinessDaySettingsDTO.java` | 7 |
| `UpdateDecisionDTO.java` | 26 |
| `UpdateDispositionDTO.java` | 6 |
| `UpdateDraftItemDTO.java` | 19 |
| `UpdateExecutionSegmentDTO.java` | 7 |
| `UpdateExecutionStatusDTO.java` | 12 |
| `UpdateGoalDTO.java` | 17 |
| `UpdateInfoDTO.java` | 12 |
| `UpdateLaunchModeDTO.java` | 9 |
| `UpdateMilestoneDTO.java` | 24 |
| `UpdatePhaseDTO.java` | 16 |
| `UpdatePlanItemDTO.java` | 7 |
| `UpdatePlanItemExecutionDTO.java` | 8 |
| `UpdateQuickFeedbackDTO.java` | 7 |
| `UpdateRepetitionSettingsDTO.java` | 27 |
| `UpdateReviewIntervalsDTO.java` | 8 |
| `UpdateRuleTextDTO.java` | 7 |
| `UpdateScheduleExceptionDTO.java` | 8 |
| `UpdateScheduleSettingsDTO.java` | 19 |
| `UpdateSnapshotSettingsDTO.java` | 7 |
| `UpdateTaskAttributionsDTO.java` | 8 |
| `UpdateTaskDTO.java` | 34 |
| `UpdateTaskDetailsDTO.java` | 25 |
| `UpdateUnplannedActivityDTO.java` | 17 |
| `UseExistingPlanningSpaceDTO.java` | 11 |
| `VersionConflict.java` | 7 |
| `VersionConflictField.java` | 9 |
| `VersionedActionDTO.java` | 7 |
| `WeekTemplateDraftDTO.java` | 7 |
| `WeekTemplatePreviewVO.java` | 11 |
| `WeekTemplateSlotDTO.java` | 8 |
| `WeekTemplateSlotVO.java` | 6 |
| `WeekTemplateVO.java` | 8 |
| `WeekTemplateVersionPageVO.java` | 7 |
| `WeekTemplateVersionState.java` | 8 |
| `WeekTemplateVersionSummaryVO.java` | 9 |
| `WeekTemplateVersionVO.java` | 8 |
| `WeekdayChangeVO.java` | 8 |
| `WeekdayDateVO.java` | 6 |
| `WriteOutcome.java` | 8 |

</details>
