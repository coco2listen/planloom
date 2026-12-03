package com.planloom.execution.model.vo;

import com.planloom.execution.model.enums.ActivityExecutionResult;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.vo.TaskRefVO;
import com.planloom.execution.model.enums.UnplannedActivityAction;
import com.planloom.repetition.model.vo.ReviewRoundVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.task.model.vo.TaskDetailVO.PredecessorVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;

/**
 * 计划外活动的名称、活动标签、执行记录和操作提示。
 *
 * @author silas
 * @since 2026-11-20
 */
public record UnplannedActivityVO(
    @NotNull @Valid ActivityTagRefVO activityTag,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer actualSeconds,
    @NotNull List<UnplannedActivityAction> allowedActions,
    @NotNull List<@Valid UnplannedActivityBlockedActionVO> blockedActions,
    @NotNull @Valid LocalDate businessDate,
    @Valid DispositionVO disposition,
    @Valid LastChange dispositionChange,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) List<@Valid PredecessorVO> executionDependencies,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) @Max(100) Integer estimatedProgress,
    @JsonInclude(JsonInclude.Include.ALWAYS) String executionPosition,
    @JsonInclude(JsonInclude.Include.ALWAYS) String issue,
    @NotNull String name,
    @JsonInclude(JsonInclude.Include.NON_NULL) ActivityExecutionResult executionResult,
    @Valid ExecutionNoteVO note,
    @Valid ReviewRoundVO review,
    @JsonInclude(JsonInclude.Include.NON_NULL) @Valid TimeRange scheduleTimeRange,
    @NotNull List<@Valid ExecutionSegmentVO> segments,
    TaskRefVO task,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String unplannedActivityId,
    @JsonInclude(JsonInclude.Include.NON_NULL) Boolean timerPaused,
    @NotNull @Min(0L) Long version,
    @NotNull Boolean voided) {
}
