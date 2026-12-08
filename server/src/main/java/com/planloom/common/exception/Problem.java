package com.planloom.common.exception;

import com.planloom.dayplan.model.vo.DayPlanResponseVO.SchedulingConflictVO;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionFact;
import com.planloom.execution.model.vo.ExecutionResponseVO.QuickFeedbackVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.CoverageIssueVO;
import com.planloom.task.model.vo.DependencyLockVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.PredecessorVO;
import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.Setter;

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
    private List<SegmentConflict> segmentConflicts;
    private List<SchedulingConflictVO> schedulingConflicts;
    private List<ExecutionFact> executionFacts;
    private List<PredecessorVO> executionDependencies;
    private DependencyLockVO dependencyLock;
    private QuickFeedbackVO conflictingQuickFeedback;
    private List<FieldError> lockedFields;
    private List<FieldError> routeChangeFields;
    private List<PreviewRefVO> missingConditions;
    private List<DeletionBlockerVO> deletionBlockers;
    private String goalStatus;
    private String currentStatus;
    private List<CoverageIssueVO> coverageIssues;
    private String existingScheduleExceptionId;
    private ProblemActivityTagReferences activityTagReferences;
    private Long currentVersion;
    private List<LocalDate> affectedDates;
}
