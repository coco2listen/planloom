package com.planloom.common.exception;

import com.planloom.dayplan.model.vo.SchedulingConflictVO;
import com.planloom.execution.model.enums.ExecutionFact;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.schedule.model.vo.CoverageIssueVO;
import com.planloom.settings.model.enums.BusinessDayChangeBlockReason;
import com.planloom.settings.model.enums.LaunchMode;
import com.planloom.settings.model.vo.BusinessDayConfigVO;
import com.planloom.setup.model.vo.SetupLocationCheckVO;
import com.planloom.snapshot.model.vo.SnapshotGenerationFailureVO;
import java.net.URI;
import java.time.OffsetDateTime;
import java.util.List;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.Setter;

/**
 * RFC 9457 错误响应及当前业务使用的类型化细节。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@RequiredArgsConstructor
public final class Problem {
    private final URI type;
    private final String title;
    private final int status;
    private final String detail;
    private final ProblemCode code;
    private List<FieldError> fieldErrors;
    private GraphViolation graphViolation;
    private VersionConflict versionConflict;
    private List<SegmentConflict> segmentConflicts;
    private DraftChanged draftChanged;
    private List<SchedulingConflictVO> schedulingConflicts;
    private List<ExecutionFact> executionFacts;
    private QuickFeedbackVO conflictingQuickFeedback;
    private List<FieldError> lockedFields;
    private List<FieldError> routeChangeFields;
    private List<PreviewRefVO> missingConditions;
    private List<DeletionBlockerVO> deletionBlockers;
    private OffsetDateTime dayReviewConfirmedAt;
    private String goalStatus;
    private String currentStatus;
    private String existingPendingChangeId;
    private ProblemWeekTemplateChanged weekTemplateChanged;
    private List<CoverageIssueVO> coverageIssues;
    private String existingScheduleExceptionId;
    private ProblemActivityTagReferences activityTagReferences;
    private SetupLocationCheckVO locationCheck;
    private SnapshotGenerationFailureVO snapshotFailure;
    private BusinessDayConfigVO scheduledBusinessDayConfig;
    private List<BusinessDayChangeBlockReason> businessDayChangeBlockingReasons;
    private LaunchMode actualLaunchMode;
    private LaunchModeFailure launchModeFailure;
}
